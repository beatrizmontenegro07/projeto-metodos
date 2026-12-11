import { getDatabase } from "@/db";
import type { AccessRecordRepository } from "@/modules/access-records/access-record-repository";
import type { Repositories } from "@/modules/facade/repositories";
import type { PatientRepository } from "@/modules/patients/patient-repository";
import type { UserRepository } from "@/modules/users/user-repository";

import { InMemoryRepositoryFactory } from "./in-memory-repository-factory";
import { getProcessState } from "./process-state";
import { SqliteRepositoryFactory } from "./sqlite-repository-factory";
import { readStorageMechanism, type StorageMechanism } from "./storage-mechanism";

/** Abstract Factory: creates one compatible family of persistence implementations. */
export interface RepositoryFactory {
  createAccessRecordRepository(): AccessRecordRepository;
  createUserRepository(): UserRepository;
  createPatientRepository(): PatientRepository;
}

export async function createRepositoryFactory(mechanism: StorageMechanism): Promise<RepositoryFactory> {
  if (mechanism === "memory") return new InMemoryRepositoryFactory(getProcessState().collections);
  return new SqliteRepositoryFactory(await getDatabase());
}

async function createRepositories(): Promise<Repositories> {
  const factory = await createRepositoryFactory(readStorageMechanism(process.env.STORAGE));
  return { users: factory.createUserRepository(), patients: factory.createPatientRepository(), accesses: factory.createAccessRecordRepository() };
}

let repositories: Promise<Repositories> | undefined;

/** Selects the mechanism once; the data itself is shared by the whole process (ADR-0017). */
export function getRepositories(): Promise<Repositories> {
  repositories ??= createRepositories();
  return repositories;
}
