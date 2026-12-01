# NEXAuto CMS

Backend and admin site for the NEXAuto Pro app: accounts (e-mail + OTP, Google), licences, plans, mock payments,
activation codes, referrals, and a CMS with stats. Next.js 16 (App Router), Prisma 7 + PostgreSQL 16, shadcn/ui.

- Design: `docs/superpowers/specs/2026-12-01-cms-backend-design.md`
- API contract (paths, bodies, error codes): `NEXAuto-Pro-V2/docs/BACKEND_PLAN.md` §4, with the changes in the design doc §6.

## Run it

```sh
docker compose up -d                      # Postgres on localhost:5433 (+ the nexauto_test database)
cp .env.example .env                      # then fill in:
npm run gen:license-key                   #   paste the two LICENSE_* lines into .env
openssl rand -base64 48                   #   twice: JWT_SECRET, ADMIN_SESSION_SECRET
npm install                               # also generates the Prisma client
npx prisma migrate deploy
npm run db:seed                           # plans + the admin from ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev                               # http://localhost:3000/admin
```

With `MAIL_DRIVER=console` the OTP mails are printed in the `npm run dev` terminal.

## Tests

`npm test` (Vitest, against the `nexauto_test` database; migrations are applied before the run).

## Schema changes

`scripts/migrate.sh <name>` writes a migration from the schema diff and applies it (`prisma migrate dev` refuses to run
without a terminal).

## Layout

| Path | What |
|---|---|
| `src/app/api/v1/` | The app's API (route handlers, thin) |
| `src/app/admin/` | The CMS (login, then the `(panel)` pages) |
| `src/lib/` | All the logic: `auth/` (accounts, OTP, tokens, Google), `license`, `devices`, `billing`, `codes`, `referral`, `stats`, `admin/` |
| `src/proxy.ts` | Keeps `/admin/*` behind the admin cookie |
| `prisma/` | Schema, migrations, seed |
| `tests/` | API and logic tests |
