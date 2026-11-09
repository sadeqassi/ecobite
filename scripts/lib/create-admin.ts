/**
 * Admin bootstrap: the only supported way to get an ADMIN account (signup
 * can only create CONSUMER/VENDOR). Logic lives here, separate from the
 * CLI wrapper in scripts/create-admin.ts, so it can be tested.
 */
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../src/db";
import { users } from "../../src/db/schema";
import { hashPassword } from "../../src/lib/password";
import { emailField, nameField, passwordField } from "../../src/lib/validation";

export class CreateAdminError extends Error {}

export type CreateAdminInput = {
  email?: string;
  password?: string;
  name?: string;
  promote: boolean;
};

export const USAGE = `Usage:
  ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='...' npm run admin:create
  npm run admin:create -- --email you@example.com --password '...' [--name "Jane Admin"]
  npm run admin:create -- --email existing@example.com --promote

Flags override ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME.
Prefer the env form: it keeps the password out of your shell history.
--promote turns an existing CONSUMER account into an ADMIN and leaves its
password unchanged (if no account exists, one is created as normal).`;

/** Merge CLI flags over ADMIN_* env vars. */
export function resolveAdminInput(
  argv: string[],
  env: Record<string, string | undefined> = process.env,
): CreateAdminInput {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        email: { type: "string" },
        password: { type: "string" },
        name: { type: "string" },
        promote: { type: "boolean", default: false },
      },
      strict: true,
    }));
  } catch (err) {
    throw new CreateAdminError(
      `${err instanceof Error ? err.message : String(err)}\n\n${USAGE}`,
    );
  }
  return {
    email: values.email ?? env.ADMIN_EMAIL,
    password: values.password ?? env.ADMIN_PASSWORD,
    name: values.name ?? env.ADMIN_NAME,
    promote: values.promote ?? false,
  };
}

function firstIssue(error: z.ZodError) {
  return error.issues[0]?.message ?? "Invalid input";
}

export type CreateAdminResult =
  | { outcome: "created"; userId: string; email: string }
  | { outcome: "promoted"; userId: string; email: string }
  | { outcome: "unchanged"; userId: string; email: string };

export async function createAdmin(
  input: CreateAdminInput,
): Promise<CreateAdminResult> {
  if (!input.email) {
    throw new CreateAdminError(`An email is required.\n\n${USAGE}`);
  }
  const emailResult = emailField.safeParse(input.email.trim());
  if (!emailResult.success) {
    throw new CreateAdminError(firstIssue(emailResult.error));
  }
  const email = emailResult.data.toLowerCase();

  const existing = await db.query.users.findFirst({
    where: eq(users.email, email),
  });

  if (existing) {
    if (existing.role === "ADMIN") {
      return { outcome: "unchanged", userId: existing.id, email };
    }
    if (!input.promote) {
      throw new CreateAdminError(
        `An account with ${email} already exists (role ${existing.role}). ` +
          "Re-run with --promote to make it an admin.",
      );
    }
    if (existing.role === "VENDOR") {
      // A user has exactly one role, so promoting a vendor would cut them
      // off from their own vendor dashboard and listings.
      throw new CreateAdminError(
        `${email} is a VENDOR account; promoting it would lock it out of its ` +
          "vendor dashboard. Use a separate email for the admin account.",
      );
    }
    await db
      .update(users)
      .set({ role: "ADMIN" })
      .where(eq(users.id, existing.id));
    return { outcome: "promoted", userId: existing.id, email };
  }

  const passwordResult = passwordField.safeParse(input.password ?? "");
  if (!passwordResult.success) {
    throw new CreateAdminError(
      input.password
        ? firstIssue(passwordResult.error)
        : `A password is required to create a new admin.\n\n${USAGE}`,
    );
  }
  const nameResult = nameField.safeParse(input.name ?? "Admin");
  if (!nameResult.success) {
    throw new CreateAdminError(firstIssue(nameResult.error));
  }

  const [user] = await db
    .insert(users)
    .values({
      email,
      passwordHash: await hashPassword(passwordResult.data),
      name: nameResult.data,
      role: "ADMIN",
    })
    .returning();

  return { outcome: "created", userId: user.id, email };
}
