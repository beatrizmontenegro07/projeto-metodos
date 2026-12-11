import { InMemoryAccessRecordRepository } from "./access-records/in-memory-access-record-repository";
import { InMemoryPatientRepository } from "./patients/in-memory-patient-repository";
import { type Collections, createCollections } from "./process-state";
import type { RepositoryFactory } from "./repository-factory";
import { InMemoryUserRepository } from "./users/in-memory-user-repository";

/** Concrete factory for a family backed by RAM collections. */
export class InMemoryRepositoryFactory implements RepositoryFactory {
  constructor(private readonly collections: Collections = createCollections()) {}

  createAccessRecordRepository(): InMemoryAccessRecordRepository {
    return new InMemoryAccessRecordRepository(this.collections.accessRecords);
  }

  createUserRepository(): InMemoryUserRepository {
    return new InMemoryUserRepository(this.collections.users);
  }

  createPatientRepository(): InMemoryPatientRepository {
    return new InMemoryPatientRepository(this.collections.patients);
  }
}
