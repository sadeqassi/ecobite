import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createUser } from "../../test/helpers/factories";
import {
  CreateAdminError,
  createAdmin,
  resolveAdminInput,
} from "./create-admin";

async function findByEmail(email: string) {
  return db.query.users.findFirst({ where: eq(users.email, email) });
}

describe("createAdmin", () => {
  it("creates an ADMIN with a bcrypt-hashed password and lowercased email", async () => {
    const result = await createAdmin({
      email: "  Boss@Example.COM ",
      password: "correct-horse",
      name: "Boss",
      promote: false,
    });
    expect(result.outcome).toBe("created");

    const user = await findByEmail("boss@example.com");
    expect(user?.role).toBe("ADMIN");
    expect(user?.name).toBe("Boss");
    expect(user?.passwordHash).not.toBe("correct-horse");
    expect(await bcrypt.compare("correct-horse", user!.passwordHash)).toBe(true);
  });

  it("defaults the name to Admin", async () => {
    await createAdmin({
      email: "noname@example.com",
      password: "long-enough",
      promote: false,
    });
    expect((await findByEmail("noname@example.com"))?.name).toBe("Admin");
  });

  it("applies signup's rules: rejects bad emails and short passwords", async () => {
    await expect(
      createAdmin({ email: "not-an-email", password: "long-enough", promote: false }),
    ).rejects.toThrow(/valid email/);
    await expect(
      createAdmin({ email: "short@example.com", password: "short", promote: false }),
    ).rejects.toThrow(/at least 8/);
    await expect(
      createAdmin({ email: "nopass@example.com", promote: false }),
    ).rejects.toThrow(/password is required/);
    await expect(
      createAdmin({ password: "long-enough", promote: false }),
    ).rejects.toThrow(/email is required/);
    expect(await findByEmail("short@example.com")).toBeUndefined();
  });

  it("refuses an existing non-admin email unless --promote", async () => {
    await createUser({ email: "shopper@example.com", role: "CONSUMER" });
    await expect(
      createAdmin({ email: "shopper@example.com", password: "long-enough", promote: false }),
    ).rejects.toThrow(/--promote/);
    expect((await findByEmail("shopper@example.com"))?.role).toBe("CONSUMER");
  });

  it("--promote makes a consumer an ADMIN and leaves the password alone", async () => {
    const before = await createUser({
      email: "promote-me@example.com",
      role: "CONSUMER",
      passwordHash: "existing-hash",
    });
    const result = await createAdmin({
      email: "promote-me@example.com",
      password: "ignored-new-password",
      promote: true,
    });
    expect(result).toMatchObject({ outcome: "promoted", userId: before.id });

    const after = await findByEmail("promote-me@example.com");
    expect(after?.role).toBe("ADMIN");
    expect(after?.passwordHash).toBe("existing-hash");
  });

  it("--promote refuses VENDOR accounts", async () => {
    await createUser({ email: "baker@example.com", role: "VENDOR" });
    await expect(
      createAdmin({ email: "baker@example.com", promote: true }),
    ).rejects.toBeInstanceOf(CreateAdminError);
    expect((await findByEmail("baker@example.com"))?.role).toBe("VENDOR");
  });

  it("is a no-op for an existing admin", async () => {
    await createUser({ email: "already@example.com", role: "ADMIN" });
    const result = await createAdmin({ email: "already@example.com", promote: false });
    expect(result.outcome).toBe("unchanged");
  });
});

describe("resolveAdminInput", () => {
  const env = {
    ADMIN_EMAIL: "env@example.com",
    ADMIN_PASSWORD: "env-password",
    ADMIN_NAME: "Env Name",
  };

  it("reads ADMIN_* env vars", () => {
    expect(resolveAdminInput([], env)).toEqual({
      email: "env@example.com",
      password: "env-password",
      name: "Env Name",
      promote: false,
    });
  });

  it("lets flags override env", () => {
    expect(
      resolveAdminInput(["--email", "flag@example.com", "--promote"], env),
    ).toMatchObject({
      email: "flag@example.com",
      password: "env-password",
      promote: true,
    });
  });

  it("rejects unknown flags with usage help", () => {
    expect(() => resolveAdminInput(["--emial", "x"], {})).toThrow(/Usage/);
  });
});
