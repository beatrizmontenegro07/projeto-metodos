import type { AccessRecordRepository } from "@/modules/access-records/access-record-repository";

import type { AccessLogger } from "./access-logger";

/** Accepted credentials: who signed in and when (UTC). Carries no credentials or personal data. */
export type SignInEvent = { userId: number; occurredAt: string };

/**
 * Observer (ADR-0014): reacts to accepted credentials. `AuthenticationController` (subject)
 * notifies in subscription order and waits for each one; a rejection refuses the sign-in, so an
 * observer whose work is optional must handle its own failures.
 */
export interface SignInObserver {
  onSignIn(event: SignInEvent): Promise<void>;
}

/** RF17: the access must be stored, so a storage failure refuses the sign-in. */
export class AccessRecordObserver implements SignInObserver {
  constructor(private readonly accesses: AccessRecordRepository) {}

  onSignIn({ userId, occurredAt }: SignInEvent): Promise<void> {
    return this.accesses.add({ userId, occurredAt });
  }
}

/** NF-SEG-04: operational logging is best effort; a log failure must not deny valid credentials. */
export class AccessLogObserver implements SignInObserver {
  constructor(private readonly logger: AccessLogger) {}

  async onSignIn({ userId }: SignInEvent): Promise<void> {
    try {
      this.logger.recordSignIn(userId);
    } catch {
      // Nothing to recover: the access itself is already stored by `AccessRecordObserver`.
    }
  }
}
