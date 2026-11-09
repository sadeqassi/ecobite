# EcoBite — Launch Plan

Target market: **United Kingdom**. Goal: build the full platform properly, then deploy it on our own domain and server.

> The current Vercel deployment (ecobite-lime.vercel.app) is a **demo for showing the idea only**. It is not the production target. Don't spend effort protecting or migrating its data. Keep the code **host-portable**: avoid Vercel-only services (Vercel Blob, Vercel Cron, Edge-only APIs) unless there's a drop-in alternative for a normal Node server.

## How to work (rules for Claude Code)

- Read this file at the start of every session. Work on **one phase at a time**, and tick tasks when done.
- **One phase = one branch = one PR.** Never mix phases.
- Plan first, show the plan, wait for approval, then code.
- Every phase ends with: `npm run lint`, typecheck and `npm run build` pass, tests for what the phase changed pass, README/AGENTS.md updated if behaviour changed.
- **Bugs get a failing test first, then the fix**, in separate commits.
- Schema changes always go through `drizzle-kit generate` → new migration file. Never edit old migrations.
- Never touch the demo Vercel database from local scripts.
- This Next.js version has breaking changes: read `node_modules/next/dist/docs/` before writing code that depends on framework APIs.

---

## Phase 0 — Foundation (small, do first)

- [x] Pin Node: `.nvmrc` + `"engines"` in package.json (Node 24 LTS unless there's a reason for 26). Install the same version locally.
- [x] CI: `.github/workflows/ci.yml` on push + PR: `npm ci`, lint, `typecheck` (`tsc --noEmit`, new script), build. Dummy secrets only.
- [x] Test harness: Vitest + PGlite fast tier (fresh DB per file, real migrations, `@/db` mocked); real-Postgres concurrency tier that runs in CI (Postgres service container) and locally only when `TEST_DATABASE_URL` is set. Add `npm test`.
- [x] Seed is local/test only: remove it from the build script; seed refuses to run when `NODE_ENV=production`.
- [x] Admin bootstrap: `scripts/create-admin.ts` (email + password from CLI args/env). Today there's no way to create an ADMIN except raw SQL.
- [x] Cron route requires `CRON_SECRET` (remove the spoofable user-agent fallback). Route stays a plain authenticated HTTP endpoint so any scheduler can call it (Vercel Cron now, system cron / scheduler on our server later).
- [x] Rewrite README: it still says verification/reviews/disputes aren't built, and `migrate.mjs` mentions `dev.db` (SQLite leftover).

**Done when:** CI is green on main, `npm test` runs, builds never seed, an admin can be created with one command.

## Phase 1 — Critical bugs & verification gating

Vendor verification flow (decided): vendor uploads certificates → admin reviews in the admin panel → approves or rejects with a note. The upload + review UI exists; **enforcement does not**.

- [ ] **Unverified vendors can prepare listings but cannot sell.** Listings from non-`VERIFIED` vendors never appear in browse/detail and can't be bought (`getNearbyListings`, listing page, `startCheckoutAction`). Vendor UI shows a clear "Get verified to go live" state.
- [ ] **Expired listings:** browse/detail/checkout exclude listings whose `pickupEnd` has passed. Creation rejects `pickupEnd` in the past.
- [ ] **Timezone bug:** `datetime-local` values are parsed on the server in UTC and `format.ts` formats without a time zone, so in British Summer Time every pickup window is off by an hour. Interpret input and format output in `Europe/London`; store UTC.
- [ ] **Vendor dashboard revenue bug:** revenue and "items rescued" count only `PAID`, so they drop when an order is marked picked up. Count `PAID` + `FULFILLED`.
- [ ] **Checkout quantity:** `Number(...)` can be `NaN`, and `"1.5"` gets silently rounded by Postgres. Validate with zod (integer, 1…available).
- [ ] **Duplicate open disputes:** check-then-insert race. Add a partial unique index (one `OPEN` dispute per order) + handle the conflict.
- [ ] **Abandoned checkouts lock stock for 24h** (Stripe default). Set `expires_at` to 30 minutes; make sure `checkout.session.expired` is handled.
- [ ] `/vendor/listings/new` gets a page-level vendor guard.
- [ ] Basic login/signup rate limiting (per IP + per email), storage that works without Vercel-specific services.
- [ ] Tests for every item above, plus: inventory (fast + concurrency tier), Stripe webhook signature/idempotency/expiry, signed document URLs, role-guard matrix.

**Done when:** an unverified vendor can't sell anything, times are correct in UK time, dashboard numbers never go down, and the money/stock logic is covered by tests.

## Phase 2 — UK localisation & food compliance

- [ ] Currency **GBP**: Stripe `currency: "gbp"`, `formatCents` → `en-GB`, `£`. All dates `en-GB`, `Europe/London`.
- [ ] **Postcode search** on browse and vendor signup via postcodes.io (free, no key) instead of raw lat/lng inputs. Keep "use my location".
- [ ] **Allergens** (legal requirement for food sold online; must be shown before purchase): required checklist of the 14 UK allergens + "may contain / mixed bag, ask vendor". Shown on listing card, detail page and confirmation email.
- [ ] **Date type:** listing requires `use_by` or `best_before` + date. Block anything past its use-by date.
- [ ] **UK vendor verification documents** (replace "business license"):
  - Food business registration (local council): reference number + proof
  - Food Hygiene Rating (FHRS): store the establishment ID, fetch the rating from the FSA public API for the admin, show the badge publicly
  - Level 2 Food Hygiene certificate (or equivalent) with **expiry date**
- [ ] Admin review page: checklist per document, approve/reject with note, FHRS rating inline. Cert expiry → vendor back to "needs re-verification" (daily job), email warning 14 days before.
- [ ] Legal pages: Terms (perishable goods are exempt from the 14-day cancellation right), Privacy Policy (UK GDPR), Cookie policy + consent banner, Vendor Agreement. Decide a retention period for verification files and enforce it with a cleanup job.

**Done when:** a UK consumer sees £, local times, allergens and date type before paying; an admin can verify a real UK food business.

## Phase 3 — Accounts done properly

- [ ] Email verification on signup (Resend already wired).
- [ ] Forgot / reset password.
- [ ] Account settings: name, email, password; vendor edits business profile (re-verification if address changes).
- [ ] Delete account (GDPR): anonymise orders rather than hard-delete.

## Phase 4 — Design system & redesign

Follow the approved **EcoBite UI Mockups** (landing, mobile browse, listing detail, order confirmation, vendor dashboard, admin verification review) and "Design direction" below. Build in this order:

- [ ] Design tokens (colours, type, spacing, radius) in `globals.css` / Tailwind theme; fonts via `next/font`.
- [ ] Shared components: Button, Input, Card, Badge, PriceTag, AllergenChips, PickupCountdown, EmptyState, Toast.
- [ ] **Listing photos:** vendors upload 1–3 images, resized. Use S3-compatible storage (works on any host) behind a small storage module, not a Vercel-only API.
- [ ] Pages: Landing, Browse (list + map toggle), Listing detail, Checkout success, Orders, Vendor dashboard, New listing, Verification, Admin.
- [ ] Motion: staggered fade-ins on scroll, card hover lift, pulsing urgency indicator on near-closing pickups, flip-digit pickup code. All respect `prefers-reduced-motion`.
- [ ] Mobile-first; test at 375px. Accessible contrast, focus states, form labels.
- [ ] Vendor quality-of-life: one-tap "Repost yesterday's listing".

## Phase 5 — Product polish

- [ ] Order detail page with pickup code/QR the vendor checks at handover.
- [ ] Vendor can cancel an order (automatic refund comes in Phase 7).
- [ ] Impact counter (meals rescued) on landing + vendor dashboard.
- [ ] SEO: metadata, Open Graph images, sitemap, robots.
- [ ] Error pages (404/500), loading states, empty states everywhere.

## Phase 6 — End-to-end tests & hardening

(Unit/integration tests are added in every phase from Phase 0 on. This phase closes the gaps.)

- [ ] Playwright e2e against `next build && next start` + local Postgres, test seed with an admin. Payment simulated by posting a signed webhook. Flows: consumer buys → vendor confirms pickup → review; vendor uploads docs → admin approves → doc link opens; role redirects.
- [ ] CI: Chromium only, HTML report uploaded on failure.
- [ ] Coverage review: anything touching money, stock, auth or verification without a test gets one.

## Phase 7 — Real payments

- [ ] Stripe Connect **Express** onboarding for vendors (UK).
- [ ] Destination charges with `application_fee_amount`; commission rate configurable (env/DB), not the hard-coded 0.15.
- [ ] Refunds table tied to Stripe refund + payout adjustment; admin refunds from the dispute screen.
- [ ] Apple Pay / Google Pay in Checkout.
- [ ] Live keys only after the pilot proves pickups happen.

## Phase 8 — Launch on our own domain & server

- [ ] Choose hosting (VPS/container with Node + Postgres, or managed Postgres). Dockerfile + documented deploy steps; migrations run on deploy, never the seed.
- [ ] Scheduler for the cron routes (system cron or similar) calling them with `CRON_SECRET`.
- [ ] Custom domain, HTTPS, transactional email domain (SPF/DKIM) for Resend.
- [ ] Error monitoring (Sentry), uptime check, privacy-friendly analytics.
- [ ] Database backups + a tested restore.
- [ ] Fresh production secrets (`AUTH_SECRET`, Stripe, Resend, `CRON_SECRET`), never reused from the demo.
- [ ] Admin runbook: verifying a vendor, handling a dispute, refunding.
- [ ] Pilot: pick one area, hand-sign first vendors.

---

## Design direction

Current UI is the default create-next-app look: white page, system font, grey text, one green button, no images, no brand. It reads as a prototype.

- **Palette:** forest green `#1f6d45`, warm paper `#f6f3ec`, ink `#1c2620`, plus a warm amber/orange accent for discounts. Warm and food-friendly, not clinical.
- **Type:** Fraunces (headings) + Figtree (body).
- **Listing card:** photo, vendor name + FHRS badge, distance, "Pickup today 18:00–19:00" with countdown, `£2.50` with struck-through `£7.00` and `-64%`, "3 left", allergen chips.
- **Trust everywhere:** verified badge, hygiene rating, reviews, clear pickup instructions.
- **Mobile-first:** most consumers will open it on their phone near closing time.
