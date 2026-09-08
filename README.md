# EcoBite

Phase 1 core marketplace loop, per the BRD (v2.1): vendor and consumer
accounts, surplus listings, geolocation-based browsing, and Stripe
checkout. Vendor verification, ratings & reviews, and the dispute
workflow (FR-05/06/07 in the BRD) are **not built yet** — this is the
"core marketplace loop first" pass; those are the next slice of work.

## Stack

- **Next.js 16** (App Router, TypeScript, Turbopack) — chosen so one repo
  deploys to Vercel with no separate backend to host.
- **Drizzle ORM** + **Postgres** (via `pg`/`node-postgres`) for both local
  dev and production — one driver, one dialect, no local/prod schema drift.
  Prisma was tried first but its CLI needs to download engine binaries
  from `binaries.prisma.sh` at install/migrate time — blocked in this
  sandbox's network, and a real risk anywhere with a locked-down
  outbound allowlist (corporate networks, some CI runners). Drizzle is
  pure TypeScript, so it has no equivalent failure mode.
- **NextAuth v5** (Credentials provider, JWT sessions) for auth.
- **Stripe Checkout** for payment — the platform is merchant of record
  for now; see "Vendor payouts" below for what changes when that's not
  good enough anymore.
- **Tailwind CSS v4** for styling.

## Local setup

Needs a Postgres database to connect to. Easiest zero-install option —
a real embedded Postgres ([PGlite](https://pglite.dev)) that runs as a
plain Node process on `localhost:5432`, no Docker/Homebrew/admin rights
needed:

```bash
npm install
cp .env.example .env    # if you don't already have .env — see below
npm run db:local         # leave running in its own terminal tab
```

Then in another terminal tab:

```bash
npm run db:migrate      # applies the schema
npm run db:seed         # optional: one demo vendor + listing + consumer
npm run dev
```

(A free [Neon](https://neon.tech) project or a real local Postgres —
`docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:16`
— work too; just point `DATABASE_URL` at either instead of running
`db:local`.)

Open http://localhost:3000. The seed script (if you ran it) creates:

- Vendor: `vendor@demo.ecobite` / `password123` (a listing already posted)
- Consumer: `consumer@demo.ecobite` / `password123`

Demo listing coordinates are San Francisco's Ferry Building
(37.7955, -122.3937) — use those coordinates (or a location near them)
when testing "Use my current location" on `/browse` if you're not
actually there.

### Environment variables

`.env` (already present with working local defaults except Stripe):

| Variable | Required for | Notes |
|---|---|---|
| `DATABASE_URL` | everything | A `postgresql://` connection string, same shape locally and in production. |
| `AUTH_SECRET` | everything | Generate a real one for anything beyond local dev: `openssl rand -base64 32`. |
| `STRIPE_SECRET_KEY` | checkout | From the [Stripe test dashboard](https://dashboard.stripe.com/test/apikeys). |
| `STRIPE_WEBHOOK_SECRET` | checkout | From `stripe listen` (below) locally, or your webhook endpoint's settings in production. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | — | Not currently used (Checkout redirects server-side) but included for a future embedded/Elements flow. |
| `NEXT_PUBLIC_APP_URL` | checkout | Used to build Stripe's success/cancel redirect URLs. |

### Testing the Stripe checkout flow locally

Browsing and vendor listing management work with no Stripe keys at all.
To exercise an actual purchase:

1. Get test-mode keys from the [Stripe dashboard](https://dashboard.stripe.com/test/apikeys), set `STRIPE_SECRET_KEY`.
2. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli), then:
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```
   This prints a `whsec_...` value — set it as `STRIPE_WEBHOOK_SECRET`.
3. Restart `npm run dev`, log in as a consumer, buy a listing, pay with
   Stripe's [test card](https://docs.stripe.com/testing) `4242 4242 4242 4242`.
4. The webhook marks the order `PAID` and decrements the listing's
   available quantity — confirm in the vendor dashboard.

## What's deliberately not built yet

Per the BRD's "core marketplace loop first" scoping:

- **Vendor payouts.** Stripe Checkout currently charges the consumer with
  the platform as merchant of record; the vendor's cut is tracked in
  `orders.amountCents - orders.commissionCents` but not actually paid
  out. Real payouts need [Stripe Connect](https://docs.stripe.com/connect)
  (Standard or Express accounts) — vendors onboard a Connect account at
  signup, and Checkout Sessions get `payment_intent_data.transfer_data`
  pointing at it. This is a real scope of work, not a config flag — plan
  a follow-up pass for it before taking real vendor payments.
- **FR-05 Vendor verification** (business license / food-handler cert
  upload + review) — the `vendor_profiles.verified` column exists and
  defaults to `false` so nothing needs a migration when this is built,
  but there's no UI or review flow yet.
- **FR-06 Ratings & reviews** and **FR-07 Dispute resolution** — no
  tables or UI yet.
- **Phase 2** (pantry tracker, recipe engine, EcoBite+, affiliate links)
  — out of scope per the BRD's Phase 1/Phase 2 split.

## Database notes

`npm run db:local` (PGlite) is dev-only — it's a single-process embedded
database with no replication or backups, meant for working on this repo
on one machine, not for anything real. Provision Postgres for production
with Neon, Supabase, or Railway (all
work well alongside Vercel — Neon has a one-click integration from
Vercel's Storage tab), then set `DATABASE_URL` in Vercel's project
settings (the Neon integration does this for you automatically).

Migrations run automatically on every Vercel deploy: `package.json`'s
`vercel-build` script (Vercel uses this instead of `build` when it's
present) runs `db:migrate` then the idempotent `db:seed` before `next
build`, so a fresh production database gets its schema — and the demo
account — the first time you deploy, with no manual migration step.
Run `npm run db:migrate` by hand only for a database Vercel isn't
building against (e.g. testing migrations locally before pushing).

Drizzle's Postgres migrator tracks which migrations have run in a
separate `drizzle` schema (a `drizzle.__drizzle_migrations` table), not
in `public` alongside the app's tables. If you ever reset a dev database
by dropping the `public` schema, drop the `drizzle` schema too, or
`db:migrate` will see the old tracking row and silently skip re-creating
your tables.

## Deploying

- **App**: push to GitHub, import into [Vercel](https://vercel.com/new)
  — zero config needed beyond environment variables.
- **Database**: provision Postgres (Neon/Supabase/Railway) and set
  `DATABASE_URL` in Vercel's project settings — see "Database notes"
  above.
- **Stripe webhook**: in the Stripe dashboard, add a production webhook
  endpoint pointing at `https://<your-domain>/api/stripe/webhook` for
  the `checkout.session.completed` event, and set the resulting signing
  secret as `STRIPE_WEBHOOK_SECRET` in Vercel.
- **`AUTH_SECRET`**: generate a fresh one for production
  (`openssl rand -base64 32`) — don't reuse the local-dev value in `.env`.

## Project structure

```
src/
  app/                  # routes (App Router)
    browse/             # consumer geolocation feed
    listings/[id]/      # listing detail + buy form
    vendor/             # vendor dashboard + new-listing form
    login/, signup/     # auth pages
    api/auth/, api/stripe/webhook/
  components/           # shared UI (Nav)
  db/
    schema.ts           # Drizzle schema + relations
    index.ts            # DB client
  lib/
    actions/            # Server Actions (auth, listings, checkout)
    auth.ts              # NextAuth config
    queries.ts            # geolocation listing search
    geo.ts, format.ts, validation.ts, stripe.ts
proxy.ts                # route protection (Next 16's replacement for middleware.ts)
scripts/
  migrate.mjs           # applies drizzle/ migrations to dev.db
  seed.ts               # demo data
drizzle/                # generated SQL migrations
```
