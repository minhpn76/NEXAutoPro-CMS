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

Markets: Thailand (default) and Laos; Vietnam is not sold in. **Quốc gia** in the CMS lists the countries (code, name, currency, on/off, one default). A plan is sold in a
country when it has a price there. The app sends its SIM country as `X-Country`; a new account is filed under it (an
unknown or switched-off country means the default one), and the buyer can pick another country when buying.

**Doanh thu** sums the money collected per currency (paid orders; refunds apart): all time, today, 7 days, this month,
per country and plan, and the last 12 months. Currencies are never added together (no exchange rates).

After a schema change, restart `npm run dev`: it keeps the old Prisma client in memory.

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

## The app (NEXAuto Pro V2)

The app talks to this API when its `local.properties` (never committed) has:

```properties
API_BASE_URL=http://10.0.2.2:3000/api/v1        # the emulator's name for this computer; a real host in production
LICENSE_PUBLIC_KEY=-----BEGIN PUBLIC KEY-----\n…  # LICENSE_PUBLIC_KEY from .env, as is
GOOGLE_WEB_CLIENT_ID=…                           # same as here; empty = Google sign-in says it is not available
```

Debug builds allow plain HTTP to `10.0.2.2` and `localhost` only. Without `API_BASE_URL` the app keeps its built-in mock.
Google sign-in also needs an Android OAuth client in Google Cloud for the package (`com.nexautopro.v2`, `.web`) and
the signing key's SHA-1.
