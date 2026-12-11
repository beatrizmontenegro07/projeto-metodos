import { AccessDeniedError } from "@/modules/auth/errors";
import { hasPermission, type Permission } from "@/modules/auth/permissions";
import type { User } from "@/modules/users/user";

import type { Command } from "./command";

/**
 * Protection Proxy (ADR-0015): stands in for a command run on behalf of a signed-in user and
 * reaches the real one only when the user's role grants the permission (NF-SEG-02). Unrelated to
 * `src/proxy.ts`, which is the Next.js request interceptor.
 */
export class AuthorizedCommand<Result> implements Command<Result> {
  constructor(
    private readonly command: Command<Result>,
    private readonly actor: User,
    private readonly permission: Permission,
  ) {}

  async execute(): Promise<Result> {
    if (!hasPermission(this.actor.role, this.permission)) throw new AccessDeniedError(this.permission);
    return this.command.execute();
  }
}
