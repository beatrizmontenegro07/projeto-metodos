import { describe, expect, it, vi } from "vitest";

import { AccessDeniedError } from "@/modules/auth/errors";
import type { Role } from "@/modules/users/role";
import type { User } from "@/modules/users/user";

import { AuthorizedCommand } from "./authorized-command";

function userWithRole(role: Role): User {
  return { id: 1, name: "Ana Silva", email: "ana@clinicore.com", login: "ana", role };
}

describe("the authorization proxy of a command (NF-SEG-02, Proxy)", () => {
  it("runs the real command when the role has the permission", async () => {
    const command = { execute: vi.fn(async () => "result") };

    expect(await new AuthorizedCommand(command, userWithRole("RECEPTIONIST"), "MANAGE_PATIENTS").execute()).toBe("result");
    expect(command.execute).toHaveBeenCalledOnce();
  });

  it("denies the role without the permission and never runs the real command", async () => {
    const command = { execute: vi.fn(async () => "result") };
    const denied = new AuthorizedCommand(command, userWithRole("DOCTOR"), "MANAGE_PATIENTS").execute();

    await expect(denied).rejects.toBeInstanceOf(AccessDeniedError);
    await expect(denied).rejects.toHaveProperty("permission", "MANAGE_PATIENTS");
    expect(command.execute).not.toHaveBeenCalled();
  });

  it("lets the real command's error reach the caller", async () => {
    const failure = new Error("receiver failed");
    const command = { execute: () => Promise.reject(failure) };

    await expect(new AuthorizedCommand(command, userWithRole("ADMIN"), "MANAGE_USERS").execute()).rejects.toBe(failure);
  });
});
