import { beforeEach, describe, expect, it, vi } from "vitest";

import { InMemoryAccessRecordRepository } from "@/infra/access-records/in-memory-access-record-repository";
import { AccessRecordPersistenceError } from "@/modules/access-records/errors";
import { InMemoryUserRepository } from "@/infra/users/in-memory-user-repository";
import { UserController } from "@/modules/users/user-controller";

import { AuthenticationController } from "./authentication-controller";
import { IncorrectCredentialsError, InvalidSignInIdentifierError, InvalidSignInPasswordError } from "./errors";
import { AccessLogObserver, AccessRecordObserver } from "./sign-in-observer";

const ANA = { id: 1, name: "Ana Silva", email: "ana@clinicore.com", login: "ana", role: "RECEPTIONIST" } as const;

describe("signing in (RF06)", () => {
  let authentication: AuthenticationController;
  let accesses: InMemoryAccessRecordRepository;
  const occurredAt = "2026-11-11T12:00:00.000Z";
  const recordSignIn = vi.fn<(userId: number) => void>();

  beforeEach(async () => {
    const repository = new InMemoryUserRepository();
    await new UserController(repository).add({ ...ANA, password: "Secret@123" });
    recordSignIn.mockReset();
    accesses = new InMemoryAccessRecordRepository();
    authentication = new AuthenticationController(repository, () => new Date(occurredAt));
    authentication.subscribe(new AccessRecordObserver(accesses));
    authentication.subscribe(new AccessLogObserver({ recordSignIn }));
  });

  it("signs in with the login and the password", async () => {
    expect(await authentication.signIn({ identifier: "ana", password: "Secret@123" })).toEqual(ANA);
    expect(recordSignIn).toHaveBeenCalledExactlyOnceWith(ANA.id);
    expect(await accesses.list()).toEqual([{ id: 1, userId: ANA.id, occurredAt }]);
  });

  it("signs in with the e-mail in any letter case", async () => {
    expect(await authentication.signIn({ identifier: " ANA@clinicore.com ", password: "Secret@123" })).toEqual(ANA);
    expect(recordSignIn).toHaveBeenCalledExactlyOnceWith(ANA.id);
    expect(await accesses.list()).toEqual([{ id: 1, userId: ANA.id, occurredAt }]);
  });

  it("keeps valid authentication available when logging fails", async () => {
    recordSignIn.mockImplementation(() => {
      throw new Error("Log destination unavailable");
    });

    expect(await authentication.signIn({ identifier: "ana", password: "Secret@123" })).toEqual(ANA);
    expect(recordSignIn).toHaveBeenCalledExactlyOnceWith(ANA.id);
    expect(await accesses.list()).toEqual([{ id: 1, userId: ANA.id, occurredAt }]);
  });

  it("does not complete sign-in or emit success when access persistence fails", async () => {
    const error = new AccessRecordPersistenceError("Storage unavailable");
    vi.spyOn(accesses, "add").mockRejectedValueOnce(error);
    await expect(authentication.signIn({ identifier: "ana", password: "Secret@123" })).rejects.toBe(error);
    expect(recordSignIn).not.toHaveBeenCalled();
    expect(await accesses.list()).toEqual([]);
  });

  it("waits for each observer before notifying the next, in subscription order", async () => {
    const notified: string[] = [];
    authentication.subscribe({
      onSignIn: async (event) => {
        await new Promise((resolve) => setTimeout(resolve));
        expect(event).toEqual({ userId: ANA.id, occurredAt });
        notified.push("slow");
      },
    });
    authentication.subscribe({ onSignIn: async () => void notified.push("fast") });

    await authentication.signIn({ identifier: "ana", password: "Secret@123" });

    expect(notified).toEqual(["slow", "fast"]);
  });

  it("should reject a wrong password", async () => {
    await expect(authentication.signIn({ identifier: "ana", password: "Wrong@123" })).rejects.toBeInstanceOf(
      IncorrectCredentialsError,
    );
    expect(recordSignIn).not.toHaveBeenCalled();
    expect(await accesses.list()).toEqual([]);
  });

  it("should reject an unknown login with the same error as a wrong password", async () => {
    await expect(authentication.signIn({ identifier: "bia", password: "Secret@123" })).rejects.toMatchObject({
      constructor: IncorrectCredentialsError,
      code: "CREDENTIALS_INCORRECT",
    });
    expect(recordSignIn).not.toHaveBeenCalled();
    expect(await accesses.list()).toEqual([]);
  });

  it("should reject an empty identifier", async () => {
    await expect(authentication.signIn({ identifier: "  ", password: "Secret@123" })).rejects.toMatchObject({
      constructor: InvalidSignInIdentifierError,
      code: "SIGN_IN_IDENTIFIER_EMPTY",
    });
    expect(recordSignIn).not.toHaveBeenCalled();
    expect(await accesses.list()).toEqual([]);
  });

  it("should reject an empty password", async () => {
    await expect(authentication.signIn({ identifier: "ana", password: "" })).rejects.toMatchObject({
      constructor: InvalidSignInPasswordError,
      code: "SIGN_IN_PASSWORD_EMPTY",
    });
    expect(recordSignIn).not.toHaveBeenCalled();
    expect(await accesses.list()).toEqual([]);
  });
});
