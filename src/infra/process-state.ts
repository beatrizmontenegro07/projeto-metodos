import type { AccessRecord } from "@/modules/access-records/access-record-repository";
import type { Patient } from "@/modules/patients/patient";
import { PatientUpdateHistory } from "@/modules/patients/patient-memento";

import type { StoredUser } from "./users/in-memory-user-repository";

/** Rows of one entity in RAM and the id of the next one. */
export type Collection<Row> = { rows: Row[]; nextId: number };

export function createCollection<Row>(): Collection<Row> {
  return { rows: [], nextId: 1 };
}

export type Collections = {
  users: Collection<StoredUser>;
  patients: Collection<Patient>;
  accessRecords: Collection<AccessRecord>;
};

export function createCollections(): Collections {
  return { users: createCollection(), patients: createCollection(), accessRecords: createCollection() };
}

type ProcessState = { collections: Collections; patientUpdates: PatientUpdateHistory };

const globalScope = globalThis as typeof globalThis & { processState?: ProcessState };

/**
 * Data that must be one per process (ADR-0017). Next.js bundles pages and API routes separately,
 * so each side runs its own copy of every module, including the facade and the repositories; only
 * globalThis is common to both. Keep just data here: an object that throws domain errors would
 * throw the classes of the copy that created it, and `instanceof` would fail in the other one.
 */
export function getProcessState(): ProcessState {
  globalScope.processState ??= { collections: createCollections(), patientUpdates: new PatientUpdateHistory() };
  return globalScope.processState;
}
