import type { AccessRecord, AccessRecordRepository, NewAccessRecord } from "@/modules/access-records/access-record-repository";

import { type Collection, createCollection } from "../process-state";

export class InMemoryAccessRecordRepository implements AccessRecordRepository {
  constructor(private readonly records: Collection<AccessRecord> = createCollection()) {}

  async add(record: NewAccessRecord): Promise<void> {
    this.records.rows.push({ id: this.records.nextId++, userId: record.userId, occurredAt: record.occurredAt });
  }

  async list(): Promise<AccessRecord[]> {
    return this.records.rows.map((record) => ({ ...record }));
  }
}
