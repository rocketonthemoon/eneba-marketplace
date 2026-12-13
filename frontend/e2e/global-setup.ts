// Global setup for the end-to-end test (specification/ci.md §3).
//
// It starts everything the journey needs and returns the teardown:
//   1. a throwaway Postgres 18 from Testcontainers (same image as dbtest and CI),
//   2. the API and the seed, built from ../backend,
//   3. `api migrate`, the seed, then the API itself on :8080 (the port the Vite
//      dev server proxies /api to),
//   4. a buyer with a signed-in session (see signInBuyer below).
// Playwright's webServer builds the app and serves it with vite preview on :5173.
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';

const run = promisify(execFile);

const BACKEND = path.resolve(import.meta.dirname, '../../backend');
const MIGRATIONS = path.resolve(import.meta.dirname, '../../db/migrations');
const BIN = path.resolve(import.meta.dirname, '.tmp');
const API_PORT = 8080;
const PG = { user: 'eneba', password: 'eneba', db: 'eneba' };

/** The buyer the journey signs in as. */
export const BUYER = {
  id: 'e2e00000-0000-4000-8000-000000000001',
  email: 'e2e-buyer@example.invalid',
  username: 'e2e_buyer',
};

// The public fake values from .env.example: never real secrets.
function apiEnv(databaseUrl: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    APP_ENV: 'test',
    DATABASE_URL: databaseUrl,
    PORT: String(API_PORT),
    FRONTEND_ORIGIN: 'http://localhost:5173',
    TRUSTED_PROXY_HOPS: '0',
    // One browser makes every call from 127.0.0.1; keep the limiter out of the way.
    RATE_LIMIT_PER_MINUTE: '1000',
    KEY_ENCRYPTION_SECRET: 'AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=',
    KEY_ENCRYPTION_VERSION: '1',
    KEY_HASH_SECRET: 'AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI=',
    GOOGLE_CLIENT_ID: 'e2e-client-id',
    GOOGLE_CLIENT_SECRET: 'e2e-client-secret',
    OAUTH_STATE_SECRET: 'AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM=',
    OAUTH_CALLBACK_URL: 'http://localhost:5173/api/auth/google/callback',
    PAYMENT_PROVIDER: 'mock',
    PAYMENT_WEBHOOK_SECRET: 'e2e-only-mock-webhook-secret',
    R2_PUBLIC_BASE_URL: 'https://covers.example.invalid',
  };
}

async function waitForReady(url: string, api: ChildProcess, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (api.exitCode !== null) throw new Error(`the API exited with code ${api.exitCode} before it was ready`);
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`${url} did not return 200 within ${timeoutMs} ms`);
}

/**
 * Google's half of sign-in runs between the API and Google, so a test can't
 * complete it. The journey checks the redirect to Google, then uses this
 * session: the same row and cookie the callback creates (a random value in
 * the cookie, its SHA-256 in sessions.id).
 */
async function signInBuyer(pg: StartedTestContainer): Promise<string> {
  const value = randomBytes(32).toString('base64url');
  const id = createHash('sha256').update(value).digest('hex');
  const sql = `
    INSERT INTO users (id, email, username, full_name, language)
      VALUES ('${BUYER.id}', '${BUYER.email}', '${BUYER.username}', 'E2E Buyer', 'en');
    INSERT INTO sessions (id, user_id, session_version, expires_at)
      SELECT '${id}', id, session_version, now() + interval '1 day' FROM users WHERE id = '${BUYER.id}';`;
  const res = await pg.exec(['psql', '-v', 'ON_ERROR_STOP=1', '-U', PG.user, '-d', PG.db, '-qc', sql]);
  if (res.exitCode !== 0) throw new Error(`creating the buyer's session failed: ${res.output}`);
  return value;
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  mkdirSync(BIN, { recursive: true });
  const [pg] = await Promise.all([
    new GenericContainer('postgres:18')
      .withEnvironment({ POSTGRES_USER: PG.user, POSTGRES_PASSWORD: PG.password, POSTGRES_DB: PG.db })
      .withExposedPorts(5432)
      .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/, 2))
      .start(),
    run('go', ['build', '-o', BIN, './cmd/api', './cmd/seed'], { cwd: BACKEND }),
  ]);
  const databaseUrl = `postgres://${PG.user}:${PG.password}@${pg.getHost()}:${pg.getMappedPort(5432)}/${PG.db}?sslmode=disable`;
  const env = apiEnv(databaseUrl);

  await run(path.join(BIN, 'api'), ['migrate', '-dir', MIGRATIONS], { env });
  await run(path.join(BIN, 'seed'), [], { env, cwd: BACKEND });
  process.env.E2E_SESSION = await signInBuyer(pg);

  const api = spawn(path.join(BIN, 'api'), ['-dir', MIGRATIONS], { env, stdio: ['ignore', 'ignore', 'inherit'] });
  await waitForReady(`http://localhost:${API_PORT}/readyz`, api);

  return async () => {
    api.kill('SIGTERM');
    await pg.stop();
  };
}
