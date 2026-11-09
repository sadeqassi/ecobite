# EcoBite

A marketplace for surplus food in the UK. Local food businesses list
end-of-day surplus at a discount, consumers nearby buy it and collect it
in a pickup window.

**Where things stand:** the platform is being built out, phase by phase,
per [LAUNCH_PLAN.md](LAUNCH_PLAN.md) (the source of truth for scope and
order). It will launch on our own domain and server. The Vercel
deployment (ecobite-lime.vercel.app) is a **demo of the idea only**, not
production. Code stays host-portable: no Vercel-only services.

## What's built

- **Accounts:** email + password signup/login for consumers and vendors
  (NextAuth v5, credentials, JWT sessions). Admins are created with
  `npm run admin:create` (see below), never through signup.
- **Listings:** vendors post surplus with price, quantity and a pickup
  window; consumers browse by distance from their location.
- **Checkout:** Stripe Checkout. Stock is reserved atomically when
  checkout starts and released if the session expires
  (`checkout.session.completed` / `checkout.session.expired` webhooks,
  every event recorded in `payment_events`). The platform is merchant of
  record for now; vendor payouts via Stripe Connect come in Phase 7.
- **Pickup:** vendors mark orders picked up; a daily job emails pickup
  reminders (Resend, optional).
- **Vendor verification:** vendors upload documents (stored privately in
  Postgres, served only via short-lived signed URLs); admins approve or
  reject with a note at `/admin/verifications`. *Enforcement (unverified
  vendors can't sell) lands in Phase 1.*
- **Trust:** consumers review orders once pickup is confirmed, and can
  open a dispute on a paid or picked-up order; admins resolve disputes at
  `/admin/disputes`.

## Stack

- **Next.js 16** (App Router, TypeScript). This version has breaking
  changes from older Next.js; read `node_modules/next/dist/docs/` before
  touching framework APIs. Route protection lives in `proxy.ts` (Next
  16's replacement for `middleware.ts`).
- **Postgres** via **Drizzle ORM** (`pg` driver) in every environment.
- **Stripe** Checkout, **Resend** (plain `fetch`, no SDK) for email,
  **Tailwind CSS v4**.
- **Node 26 LTS**, pinned in `.nvmrc` and `package.json` `engines`.

## Local setup

Needs Node 26 (`nvm use` picks it up from `.nvmrc`) and a Postgres
database. The zero-install option is the embedded dev database
([PGlite](https://pglite.dev)), a real Postgres running as a Node process
on `localhost:5432`, with no Docker or admin rights needed:

```bash
npm install
cp .env.example .env      # then fill in AUTH_SECRET (see below)
npm run db:local          # leave running in its own terminal
```

In another terminal:

```bash
npm run db:migrate        # apply the schema
npm run db:seed           # optional demo vendor, listing and consumer
npm run dev               # http://localhost:3000
```

`run-local.sh` does all of the above in one go and logs to
`run-local.log`.

Any other Postgres works too: point `DATABASE_URL` at it, e.g.
`docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:17`.

> The scripts (`db:migrate`, `db:seed`, `admin:create`) do **not** read
> `.env`; they use whatever `DATABASE_URL` is in your shell. Never point
> them at the demo deployment's database.

### Demo data (local and test only)

`npm run db:seed` creates `vendor@demo.ecobite` and
`consumer@demo.ecobite`, both with password `password123`, plus one
listing. It is never run by a build or deploy, and it **refuses to run
when `NODE_ENV=production`**. The demo listing sits at San Francisco's
Ferry Building (37.7955, -122.3937); use those coordinates when testing
browse.

### Creating an admin

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-password' npm run admin:create
# or: npm run admin:create -- --email you@example.com --password '...' --name "Your Name"
```

The env form keeps the password out of shell history. The same email and
password rules as signup apply. If the email already belongs to a
consumer account, add `--promote` to make it an admin (its password is
left unchanged). Vendor accounts are never promoted, so use a separate
email. The script prints which database it wrote to.

### Environment variables

| Variable | Needed for | Notes |
|---|---|---|
| `DATABASE_URL` | everything | `postgresql://` connection string. |
| `AUTH_SECRET` | everything | Session signing and signed document URLs. `openssl rand -base64 32`. |
| `NEXT_PUBLIC_APP_URL` | checkout | Base for Stripe success/cancel URLs. |
| `STRIPE_SECRET_KEY` | checkout | Test keys from the [Stripe dashboard](https://dashboard.stripe.com/test/apikeys). Browsing works without it. |
| `STRIPE_WEBHOOK_SECRET` | checkout | From `stripe listen` locally, or the endpoint's settings when deployed. |
| `CRON_SECRET` | scheduled jobs | Required by `/api/cron/*`; without it every cron call gets 401. See below. |
| `RESEND_API_KEY` | email | Optional. Without it emails are skipped and logged in `notification_log`. |
| `NOTIFICATIONS_FROM_EMAIL` | email | Optional sender, default `EcoBite <onboarding@resend.dev>`. |
| `PICKUP_REMINDER_LOOKAHEAD_HOURS` | reminders | Optional, default 30. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | — | Not used yet (Checkout redirects server-side). |

### Testing a purchase with Stripe locally

1. Set `STRIPE_SECRET_KEY` to a test-mode key.
2. Run `stripe listen --forward-to localhost:3000/api/stripe/webhook`
   with the [Stripe CLI](https://docs.stripe.com/stripe-cli) and set the
   printed `whsec_...` as `STRIPE_WEBHOOK_SECRET`.
3. Restart `npm run dev`, log in as a consumer, buy a listing with test
   card `4242 4242 4242 4242`. The webhook marks the order `PAID`.

## Tests

```bash
npm test          # fast tier, plus the Postgres tier if TEST_DATABASE_URL is set
npm run test:fast # fast tier only
npm run test:pg   # real-Postgres tier only (needs TEST_DATABASE_URL)
npm run test:watch
```

Two tiers (Vitest, config in `vitest.config.mts`):

- **Fast** (`*.test.ts`): `@/db` is replaced by an in-memory PGlite
  database, fresh for each test file, built by running the real
  `drizzle/` migrations. Needs nothing beyond `npm install`.
- **Real Postgres** (`*.pg.test.ts`): for behaviour PGlite can't show,
  chiefly concurrency (PGlite is single-connection). Each test file gets
  its own throwaway database on the server at `TEST_DATABASE_URL`, which
  must be a user allowed to `CREATE DATABASE`, e.g.
  `postgresql://postgres:postgres@127.0.0.1:5432/postgres`. Skipped with
  a warning when the variable isn't set. CI always runs it.

Test data builders are in `test/helpers/factories.ts`.

## CI

`.github/workflows/ci.yml` runs on every push to `main` and every PR:
lint, `npm run typecheck` (`next typegen && tsc --noEmit`), build and the
fast tests in one job, the real-Postgres tests against a Postgres 17
service container in another. All secrets in CI are dummies.

## Database and migrations

- Schema lives in `src/db/schema.ts`. To change it, edit the schema then
  run `npm run db:generate` to create a new migration in `drizzle/`.
  Never edit an existing migration.
- `npm run db:migrate` applies pending migrations. Drizzle tracks them in
  a separate `drizzle` schema (`drizzle.__drizzle_migrations`); if you
  reset a dev database by dropping `public`, drop `drizzle` too.
- `npm run db:local` (PGlite) is for development only: one process, no
  backups.

## Scheduled jobs

`/api/cron/*` routes are plain HTTP endpoints, so any scheduler can call
them. Each call must send `Authorization: Bearer $CRON_SECRET`, and
requests are refused if `CRON_SECRET` isn't set.

- `GET /api/cron/pickup-reminders`: emails consumers whose pickup starts
  within the lookahead window. Each order is attempted once.

On the demo, Vercel Cron calls it daily (`vercel.json`) and sends the
header automatically once `CRON_SECRET` is set in the project's
environment variables. On our own server this will be system cron (or
similar) running something like
`curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/pickup-reminders`.

## The Vercel demo

- `vercel-build` runs `db:migrate` then `next build`. It never seeds.
- Its environment needs `DATABASE_URL`, `AUTH_SECRET`, the Stripe keys
  and `CRON_SECRET`.
- It is not the production target; don't spend effort protecting or
  migrating its data.

Production deployment (Docker, our own domain, backups, monitoring) is
Phase 8 of the launch plan.

## Project structure

```
src/
  app/                    # routes (App Router)
    browse/, listings/[id]/, orders/, dashboard/
    vendor/               # vendor dashboard, new listing, verification
    admin/                # verification review, disputes
    login/, signup/
    api/auth/, api/stripe/webhook/, api/vendor-documents/[id]/, api/cron/
  components/             # shared UI
  db/                     # schema.ts (Drizzle schema), index.ts (client)
  lib/
    actions/              # Server Actions (each re-checks session and role)
    inventory.ts          # atomic stock reservation and release
    cron-auth.ts          # CRON_SECRET check for /api/cron/*
    password.ts, validation.ts, auth.ts, email.ts, document-signing.ts, ...
proxy.ts                  # route-level auth redirects
scripts/
  migrate.mjs             # apply drizzle/ migrations to DATABASE_URL
  seed.ts                 # demo data (refuses in production)
  create-admin.ts         # admin bootstrap
  local-db.mjs            # embedded dev Postgres
  lib/                    # testable logic behind the scripts
test/                     # Vitest setup files and helpers
drizzle/                  # generated SQL migrations (committed)
```
