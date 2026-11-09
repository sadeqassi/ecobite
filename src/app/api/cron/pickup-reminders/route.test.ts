import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const URL = "http://localhost/api/cron/pickup-reminders";

function call(headers: Record<string, string> = {}) {
  return GET(new Request(URL, { headers }));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/cron/pickup-reminders auth", () => {
  describe("when CRON_SECRET is not configured", () => {
    it("rejects a spoofed Vercel cron user-agent", async () => {
      vi.stubEnv("CRON_SECRET", "");
      const res = await call({ "user-agent": "vercel-cron/1.0" });
      expect(res.status).toBe(401);
    });

    it("rejects a request with no credentials", async () => {
      vi.stubEnv("CRON_SECRET", "");
      expect((await call()).status).toBe(401);
    });
  });

  describe("when CRON_SECRET is configured", () => {
    it("rejects a missing Authorization header, even with the cron user-agent", async () => {
      vi.stubEnv("CRON_SECRET", "s3cret-value");
      const res = await call({ "user-agent": "vercel-cron/1.0" });
      expect(res.status).toBe(401);
    });

    it("rejects a wrong bearer token", async () => {
      vi.stubEnv("CRON_SECRET", "s3cret-value");
      const res = await call({ authorization: "Bearer s3cret-valuX" });
      expect(res.status).toBe(401);
    });

    it("rejects the secret without the Bearer scheme", async () => {
      vi.stubEnv("CRON_SECRET", "s3cret-value");
      const res = await call({ authorization: "s3cret-value" });
      expect(res.status).toBe(401);
    });

    it("runs the job with the correct bearer token", async () => {
      vi.stubEnv("CRON_SECRET", "s3cret-value");
      const res = await call({ authorization: "Bearer s3cret-value" });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ sent: 0 });
    });
  });
});
