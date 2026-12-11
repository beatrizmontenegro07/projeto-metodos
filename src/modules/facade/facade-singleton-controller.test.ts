import { beforeEach, describe, expect, it, vi } from "vitest";

import { InMemoryAccessRecordRepository } from "@/infra/access-records/in-memory-access-record-repository";
import { InMemoryPatientRepository } from "@/infra/patients/in-memory-patient-repository";
import { InMemoryUserRepository } from "@/infra/users/in-memory-user-repository";
import type { PatientInput } from "@/modules/patients/patient";
import type { Role } from "@/modules/users/role";
import type { NewUser, User } from "@/modules/users/user";

import type { FacadeSingletonController } from "./facade-singleton-controller";
import type { Repositories } from "./repositories";

const JOANA: PatientInput = {
  name: "Joana Souza Lima",
  cpf: "123.456.789-09",
  birthDate: "1985-03-12",
  gender: "FEMALE",
  phone: "(83) 98765-4321",
  legalBasis: "HEALTH_PROTECTION",
};

function newUser(login: string, role: Role): NewUser {
  return { name: login, email: `${login}@clinicore.com`, login, password: "Secret@123", role };
}

// The singleton lives in a static field, so each test imports a fresh copy of the class. The
// fresh copy also brings fresh error classes, so denials are matched by their code.
const ACCESS_DENIED = { code: "ACCESS_DENIED" };

async function loadFacadeClass() {
  vi.resetModules();
  return (await import("./facade-singleton-controller")).FacadeSingletonController;
}

function memoryRepositories(): Repositories {
  return { users: new InMemoryUserRepository(), patients: new InMemoryPatientRepository(), accesses: new InMemoryAccessRecordRepository() };
}

describe("a single facade instance (Singleton)", () => {
  it("returns the same instance on every call and loads the repositories once", async () => {
    const Facade = await loadFacadeClass();
    const loadRepositories = vi.fn(async () => memoryRepositories());

    const [first, second] = await Promise.all([
      Facade.getInstance(loadRepositories, { recordSignIn: vi.fn() }),
      Facade.getInstance(loadRepositories, { recordSignIn: vi.fn() }),
    ]);

    expect(first).toBe(second);
    expect(loadRepositories).toHaveBeenCalledTimes(1);
  });
});

describe("operations through the facade", () => {
  let facade: FacadeSingletonController;
  let repositories: Repositories;
  const recordSignIn = vi.fn();
  let admin: User;
  let receptionist: User;
  let doctor: User;

  beforeEach(async () => {
    const Facade = await loadFacadeClass();
    recordSignIn.mockClear();
    repositories = memoryRepositories();
    facade = await Facade.getInstance(async () => repositories, { recordSignIn });
    admin = await facade.createFirstAdministrator({
      name: "Carla Souza",
      email: "carla@clinicore.com",
      login: "carla",
      password: "Secret@123",
    });
    receptionist = await facade.addUser(admin, newUser("ana", "RECEPTIONIST"));
    doctor = await facade.addUser(admin, newUser("bruno", "DOCTOR"));
  });

  it("signs in through the authentication controller", async () => {
    expect(await facade.signIn({ identifier: "ana", password: "Secret@123" })).toEqual(receptionist);
    expect(recordSignIn).toHaveBeenCalledExactlyOnceWith(receptionist.id);
    expect(await repositories.accesses.list()).toEqual([{ id: 1, userId: receptionist.id, occurredAt: expect.any(String) }]);
  });

  it("refuses the sign-in without logging it when the access cannot be stored (RF17)", async () => {
    const failure = new Error("Storage unavailable");
    vi.spyOn(repositories.accesses, "add").mockRejectedValueOnce(failure);

    await expect(facade.signIn({ identifier: "ana", password: "Secret@123" })).rejects.toBe(failure);
    expect(recordSignIn).not.toHaveBeenCalled();
  });

  it("allows only administrators to generate reports without reading records for denied roles", async () => {
    const list = vi.spyOn(repositories.accesses, "list");
    const input = { start: "2026-11-01", end: "2026-11-02", format: "html" };
    const labels = { title: "Report", period: "Period", userId: "User", count: "Count", lastAccess: "Last", total: "Total" };
    for (const actor of [receptionist, doctor, { ...admin, role: "PATIENT" as const }]) {
      await expect(facade.generateAccessReport(actor, input, labels)).rejects.toMatchObject(ACCESS_DENIED);
    }
    expect(list).not.toHaveBeenCalled();
    expect((await facade.generateAccessReport(admin, input, labels)).extension).toBe("html");
    expect(list).toHaveBeenCalledOnce();
  });

  it("registers a patient linked to the signed-in user", async () => {
    const patient = await facade.addPatient(receptionist, JOANA);

    expect(patient.createdBy).toBe(receptionist.id);
    expect(await facade.getPatient(admin, patient.id)).toEqual(patient);
  });

  it("denies user management to a receptionist", async () => {
    await expect(facade.listUsers(receptionist)).rejects.toMatchObject(ACCESS_DENIED);
    await expect(facade.addUser(receptionist, newUser("bia", "ADMIN"))).rejects.toMatchObject(ACCESS_DENIED);
  });

  it("denies patient management to a doctor without storing anything", async () => {
    await expect(facade.addPatient(doctor, JOANA)).rejects.toMatchObject(ACCESS_DENIED);
    await expect(facade.searchPatients(doctor, { text: "", status: "all" })).rejects.toMatchObject(ACCESS_DENIED);
    expect(await facade.countRegisteredEntities(admin)).toEqual({ users: 3, patients: 0 });
  });

  describe("undoing the last patient update (RF19, Memento)", () => {
    it("restores the data from before the last update", async () => {
      const joana = await facade.addPatient(receptionist, JOANA);
      await facade.updatePatient(receptionist, joana.id, { ...JOANA, name: "Joana Lima" });
      expect(await facade.canUndoPatientUpdate(admin, joana.id)).toBe(true);

      expect(await facade.undoPatientUpdate(admin, joana.id)).toEqual(joana);
      expect(await facade.canUndoPatientUpdate(admin, joana.id)).toBe(false);
      await expect(facade.undoPatientUpdate(admin, joana.id)).rejects.toMatchObject({ code: "NO_UPDATE_TO_UNDO" });
    });

    it("denies the undo to a doctor without restoring anything", async () => {
      const joana = await facade.addPatient(receptionist, JOANA);
      const updated = await facade.updatePatient(receptionist, joana.id, { ...JOANA, name: "Joana Lima" });

      await expect(facade.undoPatientUpdate(doctor, joana.id)).rejects.toMatchObject(ACCESS_DENIED);
      await expect(facade.canUndoPatientUpdate(doctor, joana.id)).rejects.toMatchObject(ACCESS_DENIED);
      expect(await facade.getPatient(admin, joana.id)).toEqual(updated);
    });
  });

  describe("counting registered entities (RF15)", () => {
    beforeEach(async () => {
      const joana = await facade.addPatient(receptionist, JOANA);
      await facade.deactivatePatient(receptionist, joana.id);
      await facade.addPatient(receptionist, { ...JOANA, name: "Bruno Lima", cpf: "529.982.247-25" });
    });

    it("gives the administrator the users and the active and inactive patients", async () => {
      expect(await facade.countRegisteredEntities(admin)).toEqual({ users: 3, patients: 2 });
    });

    it("gives the receptionist only the patients", async () => {
      expect(await facade.countRegisteredEntities(receptionist)).toEqual({ patients: 2 });
    });

    it("gives the doctor no totals", async () => {
      expect(await facade.countRegisteredEntities(doctor)).toEqual({});
    });
  });
});

describe("every operation goes through the invoker (Command)", () => {
  it("wraps each facade call in a command run by the invoker", async () => {
    const Facade = await loadFacadeClass();
    const { CommandInvoker } = await import("./commands/command-invoker");
    const { AuthorizedCommand } = await import("./commands/authorized-command");
    const { CreateFirstAdministratorCommand } = await import("./commands/user-commands");
    const commands = await import("./commands/patient-commands");
    const execute = vi.spyOn(CommandInvoker.prototype, "execute");
    const realCommands = [commands.AddPatientCommand, commands.UpdatePatientCommand, commands.UndoPatientUpdateCommand].map(
      (command) => vi.spyOn(command.prototype, "execute"),
    );
    const facade = await Facade.getInstance(async () => memoryRepositories(), { recordSignIn: vi.fn() });

    const admin = await facade.createFirstAdministrator({ name: "Carla", email: "carla@clinicore.com", login: "carla", password: "Secret@123" });
    const joana = await facade.addPatient(admin, JOANA);
    await facade.updatePatient(admin, joana.id, { ...JOANA, name: "Joana Lima" });
    await facade.undoPatientUpdate(admin, joana.id);

    const executed = execute.mock.calls.map(([command]) => command.constructor);
    // Operations on behalf of a user reach the invoker behind the authorization proxy.
    expect(executed).toEqual([CreateFirstAdministratorCommand, AuthorizedCommand, AuthorizedCommand, AuthorizedCommand]);
    for (const realCommand of realCommands) expect(realCommand).toHaveBeenCalledOnce();
  });
});
