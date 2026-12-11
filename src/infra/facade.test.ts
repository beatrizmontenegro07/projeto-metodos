import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PatientInput } from "@/modules/patients/patient";

const JOANA: PatientInput = {
  name: "Joana Souza Lima",
  cpf: "123.456.789-09",
  birthDate: "1985-03-12",
  gender: "FEMALE",
  phone: "(83) 98765-4321",
  legalBasis: "HEALTH_PROTECTION",
};
const CARLA = { name: "Carla Souza", email: "carla@clinicore.com", login: "carla", password: "Secret@123" };

/** Next.js bundles pages and API routes separately, so one process runs a copy of every module for each. */
async function loadModuleCopy() {
  vi.resetModules();
  const { getFacade } = await import("./facade");
  const { DuplicatePatientError } = await import("@/modules/patients/errors");
  return { facade: await getFacade(), DuplicatePatientError };
}

describe("pages and API routes in the same process", () => {
  beforeEach(() => {
    vi.stubEnv("STORAGE", "memory");
    delete (globalThis as { processState?: unknown }).processState;
  });

  afterEach(() => vi.unstubAllEnvs());

  it("undoes through one the update made through the other, newest first (RF19)", async () => {
    const pages = await loadModuleCopy();
    const api = await loadModuleCopy();
    const admin = await pages.facade.createFirstAdministrator(CARLA);
    const joana = await pages.facade.addPatient(admin, JOANA);

    await pages.facade.updatePatient(admin, joana.id, { ...JOANA, name: "Joana Lima" });
    await api.facade.updatePatient(admin, joana.id, { ...JOANA, name: "Joana S. Lima" });

    expect((await pages.facade.undoPatientUpdate(admin, joana.id)).name).toBe("Joana Lima");
    expect((await api.facade.undoPatientUpdate(admin, joana.id)).name).toBe("Joana Souza Lima");
    expect(await pages.facade.canUndoPatientUpdate(admin, joana.id)).toBe(false);
  });

  it("rejects a CPF stored by the other with its own error class (RF01)", async () => {
    const pages = await loadModuleCopy();
    const api = await loadModuleCopy();
    const admin = await pages.facade.createFirstAdministrator(CARLA);
    await pages.facade.addPatient(admin, JOANA);

    await expect(api.facade.addPatient(admin, JOANA)).rejects.toBeInstanceOf(api.DuplicatePatientError);
    await expect(pages.facade.addPatient(admin, JOANA)).rejects.toBeInstanceOf(pages.DuplicatePatientError);
  });
});
