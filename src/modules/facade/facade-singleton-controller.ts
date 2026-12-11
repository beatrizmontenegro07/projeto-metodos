import type { ReportFile, ReportInput, ReportLabels } from "@/modules/access-reports/access-report";
import type { AccessLogger } from "@/modules/auth/access-logger";
import { AuthenticationController, type SignInCredentials } from "@/modules/auth/authentication-controller";
import type { Permission } from "@/modules/auth/permissions";
import { AccessLogObserver, AccessRecordObserver } from "@/modules/auth/sign-in-observer";
import type { Patient, PatientInput, PatientSearch } from "@/modules/patients/patient";
import { PatientController } from "@/modules/patients/patient-controller";
import { PatientUpdateHistory } from "@/modules/patients/patient-memento";
import type { NewUser, User } from "@/modules/users/user";
import { UserController } from "@/modules/users/user-controller";

import { SignInCommand } from "./commands/auth-commands";
import { AuthorizedCommand } from "./commands/authorized-command";
import type { Command } from "./commands/command";
import { CommandInvoker } from "./commands/command-invoker";
import {
  AddPatientCommand,
  CanUndoPatientUpdateCommand,
  DeactivatePatientCommand,
  GetPatientCommand,
  ReactivatePatientCommand,
  SearchPatientsCommand,
  UndoPatientUpdateCommand,
  UpdatePatientCommand,
} from "./commands/patient-commands";
import { CountRegisteredEntitiesCommand, GenerateAccessReportCommand, type RegisteredEntityCounts } from "./commands/report-commands";
import {
  AddUserCommand,
  CreateFirstAdministratorCommand,
  FindUserCommand,
  HasUsersCommand,
  ListUsersCommand,
} from "./commands/user-commands";
import type { Repositories } from "./repositories";

export type { RegisteredEntityCounts } from "./commands/report-commands";

/**
 * The single entry point of the business layer (Facade + Singleton, ADR-0007). Screens and API
 * routes call only this class: it hides the controllers, and every operation on behalf of a
 * signed-in user runs behind `AuthorizedCommand` (Proxy, ADR-0015), which checks that user's
 * role (NF-SEG-02).
 *
 * Since Sprint 5 the facade is the client of the Command pattern (ADR-0012): each method builds
 * a concrete command bound to its receiver (a controller) and runs it through the
 * `CommandInvoker`. It also holds the caretaker of the patient mementos (ADR-0013), so the last
 * update of a patient can be undone.
 */
export class FacadeSingletonController {
  private static instance?: Promise<FacadeSingletonController>;

  private readonly users: UserController;
  private readonly authentication: AuthenticationController;
  private readonly patients: PatientController;
  private readonly accessRecords: Repositories["accesses"];
  private readonly invoker = new CommandInvoker();

  private constructor(
    repositories: Repositories,
    logger: AccessLogger,
    private readonly patientUpdates: PatientUpdateHistory,
  ) {
    this.users = new UserController(repositories.users);
    this.authentication = new AuthenticationController(repositories.users);
    // The order matters (RF17): the access is stored first, and only a stored access is logged.
    this.authentication.subscribe(new AccessRecordObserver(repositories.accesses));
    this.authentication.subscribe(new AccessLogObserver(logger));
    this.patients = new PatientController(repositories.patients);
    this.accessRecords = repositories.accesses;
  }

  /**
   * Returns the only instance, creating it on the first call. The business layer cannot import
   * storage or logging implementations, so the caller supplies them, along with the undo history;
   * later calls reuse all three.
   */
  static getInstance(
    loadRepositories: () => Promise<Repositories>,
    logger: AccessLogger,
    patientUpdates = new PatientUpdateHistory(),
  ): Promise<FacadeSingletonController> {
    FacadeSingletonController.instance ??= loadRepositories().then(
      (repositories) => new FacadeSingletonController(repositories, logger, patientUpdates),
    );
    return FacadeSingletonController.instance;
  }

  signIn(credentials: SignInCredentials): Promise<User> {
    return this.invoker.execute(new SignInCommand(this.authentication, credentials));
  }

  generateAccessReport(actor: User, input: ReportInput, labels: ReportLabels): Promise<ReportFile> {
    return this.executeAs(actor, "GENERATE_ACCESS_REPORTS", new GenerateAccessReportCommand(this.accessRecords, input, labels));
  }

  /** Looks up the user of a session; no permission applies. */
  findUser(id: number): Promise<User | undefined> {
    return this.invoker.execute(new FindUserCommand(this.users, id));
  }

  hasUsers(): Promise<boolean> {
    return this.invoker.execute(new HasUsersCommand(this.users));
  }

  createFirstAdministrator(newUser: Omit<NewUser, "role">): Promise<User> {
    return this.invoker.execute(new CreateFirstAdministratorCommand(this.users, newUser));
  }

  addUser(actor: User, newUser: NewUser): Promise<User> {
    return this.executeAs(actor, "MANAGE_USERS", new AddUserCommand(this.users, newUser));
  }

  listUsers(actor: User): Promise<User[]> {
    return this.executeAs(actor, "MANAGE_USERS", new ListUsersCommand(this.users));
  }

  addPatient(actor: User, input: PatientInput): Promise<Patient> {
    return this.executeAs(actor, "MANAGE_PATIENTS", new AddPatientCommand(this.patients, input, actor.id));
  }

  /** RF12; the replaced data is kept so that RF19 can undo this update. */
  updatePatient(actor: User, id: number, input: PatientInput): Promise<Patient> {
    return this.executeAs(actor, "MANAGE_PATIENTS", new UpdatePatientCommand(this.patients, this.patientUpdates, id, input));
  }

  /** RF19: puts back the patient's data from before their last update. */
  undoPatientUpdate(actor: User, id: number): Promise<Patient> {
    return this.executeAs(actor, "MANAGE_PATIENTS", new UndoPatientUpdateCommand(this.patients, this.patientUpdates, id));
  }

  canUndoPatientUpdate(actor: User, id: number): Promise<boolean> {
    return this.executeAs(actor, "MANAGE_PATIENTS", new CanUndoPatientUpdateCommand(this.patientUpdates, id));
  }

  deactivatePatient(actor: User, id: number): Promise<Patient> {
    return this.executeAs(actor, "MANAGE_PATIENTS", new DeactivatePatientCommand(this.patients, id));
  }

  reactivatePatient(actor: User, id: number): Promise<Patient> {
    return this.executeAs(actor, "MANAGE_PATIENTS", new ReactivatePatientCommand(this.patients, id));
  }

  getPatient(actor: User, id: number): Promise<Patient> {
    return this.executeAs(actor, "MANAGE_PATIENTS", new GetPatientCommand(this.patients, id));
  }

  searchPatients(actor: User, search: PatientSearch): Promise<Patient[]> {
    return this.executeAs(actor, "MANAGE_PATIENTS", new SearchPatientsCommand(this.patients, search));
  }

  /** How many entities are registered, limited to the areas the actor can access. */
  countRegisteredEntities(actor: User): Promise<RegisteredEntityCounts> {
    return this.invoker.execute(new CountRegisteredEntitiesCommand(this.users, this.patients, actor.role));
  }

  private executeAs<Result>(actor: User, permission: Permission, command: Command<Result>): Promise<Result> {
    return this.invoker.execute(new AuthorizedCommand(command, actor, permission));
  }
}
