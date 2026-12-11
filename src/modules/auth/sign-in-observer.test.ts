import { describe, expect, it, vi } from "vitest";

import { InMemoryAccessRecordRepository } from "@/infra/access-records/in-memory-access-record-repository";
import { AccessRecordPersistenceError } from "@/modules/access-records/errors";

import { AccessLogObserver, AccessRecordObserver } from "./sign-in-observer";

const EVENT = { userId: 7, occurredAt: "2026-12-09T12:00:00.000Z" };

describe("recording the access of a sign-in (RF17, Observer)", () => {
  it("stores the user and the time of the event", async () => {
    const accesses = new InMemoryAccessRecordRepository();

    await new AccessRecordObserver(accesses).onSignIn(EVENT);

    expect(await accesses.list()).toEqual([{ id: 1, ...EVENT }]);
  });

  it("lets a storage failure reach the subject", async () => {
    const accesses = new InMemoryAccessRecordRepository();
    const failure = new AccessRecordPersistenceError("Storage unavailable");
    vi.spyOn(accesses, "add").mockRejectedValueOnce(failure);

    await expect(new AccessRecordObserver(accesses).onSignIn(EVENT)).rejects.toBe(failure);
  });
});

describe("logging a sign-in (NF-SEG-04, Observer)", () => {
  it("logs only the user id", async () => {
    const recordSignIn = vi.fn();

    await new AccessLogObserver({ recordSignIn }).onSignIn(EVENT);

    expect(recordSignIn).toHaveBeenCalledExactlyOnceWith(EVENT.userId);
  });

  it("ignores a log failure", async () => {
    const recordSignIn = vi.fn(() => {
      throw new Error("Log destination unavailable");
    });

    await expect(new AccessLogObserver({ recordSignIn }).onSignIn(EVENT)).resolves.toBeUndefined();
    expect(recordSignIn).toHaveBeenCalledOnce();
  });
});
