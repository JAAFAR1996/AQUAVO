import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { createHash } from "node:crypto";
import { inspect } from "node:util";
import express from "express";
import request from "supertest";
import type { UserStorage } from "../storage/user-storage.js";

const state = vi.hoisted(() => ({
  db: null as unknown,
  storage: null as unknown as UserStorage,
  email: vi.fn(async (_email: string, _token: string, _base: string) => true),
  lookup: vi.fn(async (email: string) => email === "synthetic@example.test"
    ? { id: "synthetic-user", email }
    : undefined),
  reset: vi.fn<(tokenHash: string, passwordHash: string) => Promise<boolean>>(),
}));

vi.mock("../db.js", () => ({ getDb: () => state.db }));
vi.mock("../storage/index.js", () => ({
  storage: {
    getUserByEmail: state.lookup,
    createPasswordResetToken: (...args: Parameters<UserStorage["createPasswordResetToken"]>) => state.storage.createPasswordResetToken(...args),
    processPasswordReset: state.reset,
  },
}));
vi.mock("../storage/security-storage.js", () => ({ SecurityStorage: class {} }));
vi.mock("../utils/email.js", () => ({ sendPasswordResetEmail: state.email }));
vi.mock("../middleware/rate-limit.js", () => ({
  authLimiter: (_req: unknown, _res: unknown, next: () => void) => next(),
  passwordResetLimiter: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import { UserStorage as RealUserStorage } from "../storage/user-storage.js";
import { createUserRouter } from "../routes/users.js";
import { errorHandler } from "../middleware/error-handler.js";
import { verifyPassword } from "../utils/auth.js";

let pg: PGlite;
let app: express.Express;
const forwardedErrors: Error[] = [];
const rawToken = "synthetic-private-reset-token";
const rawPassword = "Synthetic private password 2026";
const tokenHash = createHash("sha256").update(rawToken).digest("hex");

beforeAll(async () => {
  pg = new PGlite();
  await pg.waitReady;
  await pg.exec("SET TIME ZONE 'GMT'");
  state.db = drizzle(pg);
  state.storage = new RealUserStorage();
  await pg.exec(`
    CREATE TABLE users(id text PRIMARY KEY,password_hash text,updated_at timestamptz);
    CREATE TABLE password_reset_tokens(
      id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      user_id text REFERENCES users(id),
      token text UNIQUE NOT NULL,
      expires_at timestamp NOT NULL,
      created_at timestamp DEFAULT now()
    );
  `);
  app = express();
  app.use(express.json());
  app.use("/api", createUserRouter());
  app.use((error: Error, _req: express.Request, _res: express.Response, next: express.NextFunction) => {
    forwardedErrors.push(error);
    next(error);
  });
  app.use(errorHandler);
});

beforeEach(async () => {
  vi.stubEnv("NODE_ENV", "production");
  state.email.mockReset().mockResolvedValue(true);
  state.lookup.mockReset().mockImplementation(async (email: string) => email === "synthetic@example.test"
    ? { id: "synthetic-user", email }
    : undefined);
  state.reset.mockReset().mockImplementation((...args) => state.storage.processPasswordReset(...args));
  forwardedErrors.length = 0;
  await pg.exec(`
    ALTER TABLE users DROP CONSTRAINT IF EXISTS synthetic_reject_password_write;
    TRUNCATE password_reset_tokens,users;
    INSERT INTO users(id,password_hash) VALUES('synthetic-user','initial');
  `);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

afterAll(async () => { await pg?.close(); });

function sensitiveError() {
  return Object.assign(new Error(`Failed operation ${rawToken} ${rawPassword} synthetic@example.test`), {
    cause: new Error(rawToken),
    params: [rawToken, rawPassword],
    html: `<a href="https://example.test/reset-password?token=${rawToken}">Reset</a>`,
  });
}

describe("password recovery error privacy", () => {
  it("keeps a valid token retryable after a real rejected Drizzle statement without logging credentials", async () => {
    await state.storage.createPasswordResetToken("synthetic-user", tokenHash, new Date(Date.now() + 3_600_000));
    await pg.exec("ALTER TABLE users ADD CONSTRAINT synthetic_reject_password_write CHECK(password_hash='initial')");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await request(app).post("/api/auth/reset-password")
      .send({ token: rawToken, newPassword: rawPassword }).expect(500);
    const passwordHash = state.reset.mock.calls[0][1];

    expect(consoleError).toHaveBeenCalledOnce();
    const output = inspect({ logs: consoleError.mock.calls, errors: forwardedErrors, response: response.body }, { depth: 10 });
    expect(output).not.toContain(tokenHash);
    expect(output).not.toContain(passwordHash);
    expect(output).not.toContain(rawToken);
    expect(output).not.toContain(rawPassword);
    expect(output).not.toContain("params:");
    expect((await pg.query("SELECT token FROM password_reset_tokens")).rows).toHaveLength(1);
    expect((await pg.query<{ password_hash: string }>("SELECT password_hash FROM users")).rows[0].password_hash).toBe("initial");

    await pg.exec("ALTER TABLE users DROP CONSTRAINT synthetic_reject_password_write");
    await request(app).post("/api/auth/reset-password")
      .send({ token: rawToken, newPassword: rawPassword }).expect(200);
    const updated = (await pg.query<{ password_hash: string }>("SELECT password_hash FROM users")).rows[0];
    expect(verifyPassword(rawPassword, updated.password_hash)).toBe(true);
    expect((await pg.query("SELECT token FROM password_reset_tokens")).rows).toHaveLength(0);
  });

  it("still returns an invalid-token response for missing or expired database tokens", async () => {
    for (const expiresAt of [null, new Date(Date.now() - 1_000)]) {
      if (expiresAt) await state.storage.createPasswordResetToken("synthetic-user", tokenHash, expiresAt);
      const response = await request(app).post("/api/auth/reset-password")
        .send({ token: rawToken, newPassword: rawPassword }).expect(400);
      expect(response.body).toEqual({ message: "Invalid or expired token" });
    }
    expect(forwardedErrors).toHaveLength(0);
    expect((await pg.query<{ password_hash: string }>("SELECT password_hash FROM users")).rows[0].password_hash).toBe("initial");
  });

  it.each(["forgot", "reset"] as const)("sanitizes %s errors before shared middleware can log them", async (flow) => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    if (flow === "forgot") state.lookup.mockRejectedValueOnce(sensitiveError());
    else state.reset.mockRejectedValueOnce(sensitiveError());

    const response = await request(app).post(`/api/auth/${flow}-password`)
      .send(flow === "forgot" ? { email: "synthetic@example.test" } : { token: rawToken, newPassword: rawPassword })
      .expect(500);

    expect(forwardedErrors).toHaveLength(1);
    const output = inspect({ errors: forwardedErrors, logs: consoleError.mock.calls, response: response.body }, { depth: 10 });
    for (const secret of [rawToken, rawPassword, "synthetic@example.test", "<a href="]) {
      expect(output).not.toContain(secret);
    }
    expect(forwardedErrors[0].cause).toBeUndefined();
    expect(Object.keys(forwardedErrors[0])).not.toContain("params");
  });

  it("keeps the existing Neon cold-start status and retry header without forwarding its context", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    state.lookup.mockRejectedValueOnce(new Error(`Database starting up ${rawToken}`));

    const response = await request(app).post("/api/auth/forgot-password")
      .send({ email: "synthetic@example.test" }).expect(503);

    expect(response.headers["retry-after"]).toBe("5");
    expect(inspect(forwardedErrors, { depth: 10 })).not.toContain(rawToken);
  });

  it("preserves an operational status without its original error message or cause", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    state.lookup.mockRejectedValueOnce(Object.assign(sensitiveError(), { statusCode: 503 }));

    await request(app).post("/api/auth/forgot-password")
      .send({ email: "synthetic@example.test" }).expect(503);

    expect(inspect(forwardedErrors, { depth: 10 })).not.toContain(rawToken);
    expect(forwardedErrors[0].cause).toBeUndefined();
  });

  it("keeps the generic existing-account, unknown-account and unavailable-email responses identical", async () => {
    const existing = await request(app).post("/api/auth/forgot-password").send({ email: "synthetic@example.test" }).expect(200);
    const unknown = await request(app).post("/api/auth/forgot-password").send({ email: "missing@example.test" }).expect(200);
    state.email.mockResolvedValueOnce(false);
    const unavailable = await request(app).post("/api/auth/forgot-password").send({ email: "synthetic@example.test" }).expect(200);

    expect(unknown.body).toEqual(existing.body);
    expect(unavailable.body).toEqual(existing.body);
    expect(forwardedErrors).toHaveLength(0);
  });
});
