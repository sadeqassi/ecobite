import { describe, expect, it } from "vitest";
import { db } from "@/db";
import {
  DEMO_CONSUMER_EMAIL,
  DEMO_VENDOR_EMAIL,
  SeedRefusedError,
  seedDemoData,
} from "./seed-demo";

const quiet = () => {};

describe("demo seed", () => {
  it("refuses to run when NODE_ENV=production and writes nothing", async () => {
    await expect(
      seedDemoData(quiet, { NODE_ENV: "production" }),
    ).rejects.toBeInstanceOf(SeedRefusedError);

    const anyUser = await db.query.users.findFirst();
    expect(anyUser).toBeUndefined();
  });

  it("seeds the demo accounts outside production, and is idempotent", async () => {
    await seedDemoData(quiet, { NODE_ENV: "development" });
    await seedDemoData(quiet, { NODE_ENV: "development" });

    const allUsers = await db.query.users.findMany();
    expect(allUsers.map((u) => u.email).sort()).toEqual(
      [DEMO_CONSUMER_EMAIL, DEMO_VENDOR_EMAIL].sort(),
    );
    expect(await db.query.listings.findMany()).toHaveLength(1);
  });
});
