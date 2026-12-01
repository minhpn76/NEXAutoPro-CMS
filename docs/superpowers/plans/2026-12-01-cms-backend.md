# NEXAuto CMS + API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Next.js app that serves the NEXAuto Pro V2 app's account/licence/plan API and a shadcn CMS with stats, then the V2 app switched from its mocks to that API.

**Architecture:** One Next.js App Router project. API = Route Handlers under `src/app/api/v1`, all business logic in `src/lib/*` (plain async functions over Prisma, tested with Vitest against a real Postgres). CMS = server components + Server Actions under `src/app/admin`, calling the same `src/lib` functions. The app gets `Http*Repository` classes behind its existing interfaces.

**Tech Stack:** Next.js (latest, TS, Tailwind), shadcn/ui + shadcn Charts, Prisma + PostgreSQL 16 (docker compose), zod, jose, @node-rs/argon2, google-auth-library, resend, Vitest. App: Kotlin, HttpURLConnection, org.json, BouncyCastle Ed25519, androidx.credentials + googleid.

**Spec:** `docs/superpowers/specs/2026-12-01-cms-backend-design.md` (this repo), which builds on `~/Desktop/NEXAuto-Pro-V2/docs/BACKEND_PLAN.md` §4–§8. Read both.

## Global Constraints

- CMS repo `~/Desktop/NEXAuto-CMS` is private, no remote; commit per task. **V2 repo is public: never commit there** (the user commits on request); never put secrets, URLs or keys in V2 sources — only `local.properties` / Gradle properties → `BuildConfig`.
- API prefix `/api/v1`; errors `{"error":"<code>"}` with HTTP 4xx; codes exactly those of BACKEND_PLAN §4 plus `device_limit`, `account_blocked`, `google_not_configured`, `plan_unavailable`.
- `account` JSON = `{email, displayName, expiresAt (ms, null = lifetime), vip, referralCode, referredBy}`.
- Access JWT HS256 15 min; refresh token 256-bit random, 60 days, rotated on each use, only its SHA-256 stored.
- Licence token: EdDSA (Ed25519) JWS `{sub, deviceId, exp: min(expiresAt, now+7d), vip, lifetime}`; app grace 3 days after `exp`.
- OTP: 6 digits, 10 min life, max 5 wrong attempts, resend ≥ 60 s apart, ≤ 5 per hour per email. Trial 30 days from email verification. Max 2 active devices per account.
- Referral: once, only when not VIP, not own code, not a code of an account seen on the same device; referrer gets `floor(days × 0.3)` (lifetime counts as 365).
- Currencies VND, THB, LAK, USD; amounts integer in smallest unit (USD in cents). App picks currency by app language: vi→VND, th→THB, lo→LAK, en→USD.
- Payments are mock: `POST /orders/{id}/mock-pay` exists only when `PAYMENTS_MOCK=true`; CMS "mark paid" uses the same function always.
- Mail: `MAIL_DRIVER=console` (prints only when `NODE_ENV=development`), `memory` (tests), `resend`. Never log passwords, tokens or OTPs otherwise.
- Request headers from the app: `X-Device-Id`, `X-App-Version`, `Accept-Language` (vi|en|th|lo, default en).
- CMS UI Vietnamese only; components from shadcn/ui only. App UI strings in 4 languages (values, -vi, -th, -lo), English code/comments.
- Dependencies MIT/Apache/BSD only.

## Review Focus

1. Double "mark paid"/"mock-pay" (two clicks, two admins) → the plan's days are granted once (conditional update `status = pending`). Test in Task 5.
2. Email with capitals/spaces (`" Minh@X.com "`) registers, logs in and resets as `minh@x.com`. Test in Task 2.
3. A refresh token used a second time after rotation → `signed_out`, and that session is revoked. Test in Task 2.
4. OTP expired or attempts exhausted → `otp_expired` / `too_many_attempts`; a resend after 60 s issues a working code. Test in Task 2.
5. App offline: licence token past `exp` by < 3 days → still active; by > 3 days → locked; lifetime (`expiresAt: null`) maps to `Long.MAX_VALUE`. Test in Task 10.

---

## Part 1 — CMS repo (`~/Desktop/NEXAuto-CMS`)

### Task 1: Project, database, test harness

**Files:**
- Create: Next.js app at repo root (`create-next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm`), shadcn init (`npx shadcn@latest init`, neutral base).
- Create: `docker-compose.yml` (postgres:16, port `5433:5432`, db `nexauto`, plus `nexauto_test` via init script), `.env.example`, `.gitignore` additions (`.env*` except example).
- Create: `prisma/schema.prisma`, `prisma/seed.ts`, `src/lib/db.ts`, `vitest.config.ts`, `tests/setup.ts`, `tests/db.test.ts`.

**Interfaces:**
- Produces: `prisma` (`src/lib/db.ts`); `resetDb()` in `tests/setup.ts` (truncate all tables, re-run seed of plans); Prisma models below.

Models (spec §5 + BACKEND_PLAN §3): `User{id, email unique, passwordHash?, emailVerifiedAt?, displayName, googleSub? unique, referralCode unique, referredById?, role USER|ADMIN, locale, blockedAt?, createdAt, deletedAt?}`, `EmailOtp{id, email, purpose REGISTER|RESET, codeHash, expiresAt, attempts, consumedAt?, createdAt}`, `Session{id, userId, deviceId, refreshHash unique, createdAt, lastUsedAt, revokedAt?}`, `Device{id, userId, androidIdHash, model?, appVersion?, firstSeen, lastSeen, revokedAt?, @@unique(userId, androidIdHash)}`, `License{userId pk, expiresAt?, lifetime, vip, trialStartedAt?, updatedAt}`, `Plan{id, code unique, name Json, days, active, sort}`, `PlanPrice{planId, currency VND|THB|LAK|USD, amount BigInt, @@id(planId,currency)}`, `Order{id, userId, planId, currency, amount BigInt, provider default "mock", status PENDING|PAID|EXPIRED|CANCELLED|REFUNDED, createdAt, paidAt?, expiresAt, markedByAdminId?}`, `ActivationCode{code pk, days, createdById, usedByUserId?, usedDeviceId?, usedAt?, revokedAt?, createdAt}`, `ReferralReward{id, referrerId, refereeId, source ORDER|CODE, sourceId, daysAwarded, createdAt}`, `AuditLog{id, actorId?, action, target, data Json, createdAt}`.

Seed: plans `month` 30 / `year` 365 / `lifetime` −1, names `{vi:"1 tháng",en:"1 month",th:"1 เดือน",lo:"1 ເດືອນ"}` (and year/lifetime alike), VND prices 59000 / 399000 / 799000; admin user from `ADMIN_EMAIL`/`ADMIN_PASSWORD` if set.

- [ ] **Step 1:** Scaffold Next.js + shadcn, add deps (`prisma @prisma/client zod jose @node-rs/argon2 google-auth-library resend`, dev `vitest tsx`), write compose + `.env.example` (`DATABASE_URL`, `DATABASE_URL_TEST`, `JWT_SECRET`, `ADMIN_SESSION_SECRET`, `LICENSE_PRIVATE_KEY` (PKCS8 PEM), `LICENSE_PUBLIC_KEY`, `GOOGLE_WEB_CLIENT_ID`, `MAIL_DRIVER`, `RESEND_API_KEY`, `MAIL_FROM`, `PAYMENTS_MOCK`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`). Add `scripts/gen-license-key.ts` printing a fresh Ed25519 PEM pair (jose `generateKeyPair('EdDSA')`). Start Docker Desktop (`open -a Docker`) and `docker compose up -d`.
- [ ] **Step 2: Write the failing test** `tests/db.test.ts`: after `resetDb()`, `prisma.plan.findMany({orderBy:{sort:'asc'}})` codes equal `['month','year','lifetime']` and month's VND price is `59000n`.
- [ ] **Step 3:** Run `npx vitest run tests/db.test.ts` — Expected: FAIL (no schema/tables).
- [ ] **Step 4:** Write schema + seed, `npx prisma migrate dev --name init`, test setup applies migrations to the test DB (`prisma migrate deploy` with `DATABASE_URL_TEST`) and runs files serially (`fileParallelism: false`).
- [ ] **Step 5:** Run `npx vitest run` — Expected: PASS. `npm run build` — Expected: succeeds.
- [ ] **Step 6: Commit** `git add -A` is allowed here (new private repo, check `git status` shows no `.env`): `chore: Next.js + shadcn + Prisma schema, seed, test harness`.

### Task 2: Email accounts (register, OTP, login, refresh, password, delete)

**Files:**
- Create: `src/lib/http.ts`, `src/lib/auth/password.ts`, `src/lib/auth/tokens.ts`, `src/lib/auth/otp.ts`, `src/lib/auth/accounts.ts`, `src/lib/auth/request.ts`, `src/lib/mail.ts`, `src/lib/ratelimit.ts`, `src/lib/account-dto.ts`
- Create routes: `src/app/api/v1/auth/{register,verify-otp,resend-otp,login,refresh,logout}/route.ts`, `src/app/api/v1/password/{forgot,reset,change}/route.ts`, `src/app/api/v1/account/route.ts` (DELETE)
- Test: `tests/auth.test.ts`, `tests/helpers.ts`

**Interfaces:**
- Produces:
  - `class ApiError(code: string, status = 400)`; `route(handler: (req: Request, ctx) => Promise<Response | object>)` wraps errors into `{error}` JSON and zod failures into the field's code.
  - `normalizeEmail(s: string): string` (trim + lowercase).
  - `hashPassword/verifyPassword` (argon2id).
  - `issueSession(userId: string, deviceId: string): Promise<{accessToken, refreshToken}>`, `rotateRefresh(token: string): Promise<{accessToken, refreshToken, userId}>`, `verifyAccess(token: string): Promise<{userId, deviceId}>`.
  - `requireUser(req: Request): Promise<{user: User, deviceId: string}>` (Bearer access; blocked → `account_blocked`; deleted → `signed_out`).
  - `deviceFrom(req): {androidIdHash, appVersion, locale}`; missing `X-Device-Id` → `device_missing`.
  - `sendOtp(email, purpose, locale)`, `checkOtp(email, purpose, code)`.
  - `mailer.send({to, subject, text})`; `mailer.outbox` (memory driver) for tests.
  - `rateLimit(key: string, limit: number, windowMs: number)` throws `rate_limited`.
  - `toAccountDto(user, license): AccountDto`, `authResponse(user, deviceId)` → `{accessToken, refreshToken, account, licenseToken}` (licenseToken comes in Task 4; until then omit the field).
  - `tests/helpers.ts`: `call(handler, {method, body?, token?, deviceId?='dev-1', locale?})` → `{status, json}`; `registerVerified(email, password)` → auth response.
- Device creation and the 2-device limit are added in Task 4; here `issueSession` records the raw `deviceId` string.

- [ ] **Step 1: Write the failing tests** in `tests/auth.test.ts`:
  - register `" Minh@X.com "`/`secret1`/acceptedTerms → 202 `{status:"needs_otp"}`; `mailer.outbox` has one mail to `minh@x.com` with a 6-digit code.
  - register errors: bad email → `email_invalid`; 5-char password → `password_short`; terms false → `accept_terms`; verified email again → `email_taken`.
  - verify-otp with the mailed code → 200, `account.email == "minh@x.com"`, `expiresAt` ≈ now + 30 days (±1 min), `vip false`, `referralCode` matches `/^[A-HJ-NP-Z2-9]{7}$/`.
  - verify-otp `12ab56` → `otp_format`; wrong code → `otp_wrong`; 5 wrong then right → `too_many_attempts`; code after 10 min (fake timers / backdate `expiresAt`) → `otp_expired`; resend within 60 s → `rate_limited`, after 61 s (backdate `createdAt`) → new code works.
  - login `"MINH@x.com "` → 200; wrong password → `wrong_credentials`; unknown → `no_account`; unverified account → 202 `needs_otp`.
  - refresh: new pair returned; reusing the old refresh token → 401 `signed_out` and the rotated token is also dead (session revoked).
  - logout → 204, then refresh → `signed_out`.
  - password forgot → 202 always (unknown email too), reset with mailed code → 204 and login with new password works; change with wrong current → `wrong_password`.
  - DELETE account → 204; login afterwards → `no_account`; `deletedAt` set and sessions revoked.
- [ ] **Step 2:** `npx vitest run tests/auth.test.ts` — Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement the lib functions and routes with the signatures above. OTP codes stored as SHA-256; limits from Global Constraints; login and forgot rate-limited 10/min per IP+email. Email text in vi/en/th/lo by `Accept-Language`.
- [ ] **Step 4:** `npx vitest run` — Expected: all PASS.
- [ ] **Step 5: Commit** `feat(api): email accounts with OTP, sessions and passwords`.

### Task 3: Google sign-in

**Files:** Create `src/lib/auth/google.ts`, `src/app/api/v1/auth/google/route.ts`; Test `tests/google.test.ts`.

**Interfaces:**
- Consumes: `issueSession`, `authResponse`, `normalizeEmail` (Task 2).
- Produces: `verifyGoogleIdToken(idToken: string): Promise<{sub: string, email: string, emailVerified: boolean, name?: string}>` (google-auth-library `verifyIdToken` with `audience = GOOGLE_WEB_CLIENT_ID`; unset → `google_not_configured` 503; invalid → `google_rejected` 401).

- [ ] **Step 1: Write the failing tests** (`vi.mock('@/lib/auth/google')` for the verifier only):
  - new Google user → 200, user created with `googleSub`, `emailVerifiedAt` set, `passwordHash null`, trial 30 days.
  - same `sub` again → same user id.
  - Google email equal to an existing email/password account → merged: that user gets `googleSub`, no second user.
  - `emailVerified false` → `google_rejected`.
  - verifier throwing `google_not_configured` → 503 `{error:"google_not_configured"}`.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): Google sign-in, merged with e-mail accounts`.

### Task 4: Licence, licence token, devices, blocking

**Files:** Create `src/lib/license.ts`, `src/lib/devices.ts`, routes `src/app/api/v1/license/route.ts` (GET), `src/app/api/v1/devices/route.ts` (GET), `src/app/api/v1/devices/[id]/route.ts` (DELETE); Modify `src/lib/auth/accounts.ts` (session creation goes through `attachDevice`), `src/lib/account-dto.ts` (`licenseToken`); Test `tests/license.test.ts`.

**Interfaces:**
- Produces:
  - `grantDays(tx, userId: string, days: number): Promise<License>` — `days === -1` → lifetime; else `expiresAt = max(now, expiresAt) + days`; sets `vip = true`. Used by Tasks 5 and 7.
  - `startTrial(tx, userId)` (called on email verification / first Google sign-in; 30 days, `vip false`).
  - `signLicenseToken(user, license, deviceId): Promise<string>` (EdDSA, payload per Global Constraints, `exp` seconds).
  - `attachDevice(userId, {androidIdHash, model?, appVersion?}): Promise<Device>` — existing (not revoked) device → touch `lastSeen`; new one when 2 active exist → `device_limit` 409.
  - `revokeDevice(userId, deviceId)` also revokes that device's sessions.
- [ ] **Step 1: Write the failing tests:**
  - auth response now has `licenseToken`; verify with `LICENSE_PUBLIC_KEY` (jose `jwtVerify`): `sub`, `deviceId`, `exp` ≤ now + 7 d, `vip false`, `lifetime false`.
  - `grantDays(…, 30)` on an expired licence → now + 30 d; on one ending in 10 d → +40 d; `-1` → `lifetime true`, `expiresAt null`, DTO `expiresAt null`.
  - log in on `dev-1`, `dev-2` → OK; `dev-3` → 409 `device_limit`; `DELETE /devices/{dev-1 id}` from dev-2 → 204; `dev-3` now OK; dev-1's refresh → `signed_out`.
  - set `blockedAt` → `GET /license` → 403 `account_blocked`; login → `account_blocked`.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): licence with signed offline token, device limit, blocking`.

### Task 5: Plans, mock orders, activation codes, referrals

**Files:** Create `src/lib/billing.ts`, `src/lib/codes.ts`, `src/lib/referral.ts`, routes `plans`, `orders`, `orders/[id]`, `orders/[id]/mock-pay`, `license/activate`, `referral` (GET), `referral/apply`; Test `tests/billing.test.ts`.

**Interfaces:**
- Consumes: `grantDays`, `requireUser`, `toAccountDto`.
- Produces:
  - `listPlans(currency, locale): Promise<{id, name, days, price:{amount:number, currency}}[]>` (active plans having that currency; name from JSON by locale, fallback en).
  - `createOrder(userId, planId, currency)` (no price → `plan_unavailable`; `expiresAt` = now + 24 h).
  - `markPaid(orderId, adminId?: string): Promise<Order>` — one transaction: `updateMany where {id, status:PENDING}`; count 0 → returns the order unchanged (idempotent); else `grantDays`, `rewardReferrer(tx, userId, days, 'ORDER', orderId)`, audit `order.paid`.
  - `cancelOrder(orderId, adminId)`, `refundOrder(orderId, adminId)` (PAID → REFUNDED; subtracts the plan's days, lifetime → `lifetime false`; `vip` stays true only if another PAID order exists; `ponytail:` referral reward not clawed back).
  - `redeemCode(userId, deviceId, code)` (unknown → `code_invalid`, used → `code_used`, revoked → `code_revoked`; grants, rewards referrer `'CODE'`).
  - `createCodes(adminId, {days, count, prefix='NEX'}): Promise<string[]>` (`PREFIX-XXXX-XXXX`, alphabet without 0/O/1/I).
  - `applyReferral(userId, deviceIdHash, code)` (errors `referral_vip`, `referral_used`, `referral_own`, `referral_invalid`, `referral_same_device`); `rewardReferrer(tx, refereeId, days, source, sourceId)` (`floor(days*0.3)`, `-1` → 109).
  - `GET /orders/{id}` → `{status}` lowercase; owner only, else 404 `order_not_found`. `mock-pay` → 404 when `PAYMENTS_MOCK !== 'true'`.
- [ ] **Step 1: Write the failing tests:**
  - `GET /plans?currency=VND` (locale vi) → 3 plans, first `{name:"1 tháng", days:30, price:{amount:59000,currency:"VND"}}`; `currency=THB` → `[]` until a THB price is added.
  - create order + mock-pay → `GET /orders/{id}` `paid`, licence +30 d, `vip true`; `Promise.all([markPaid(id), markPaid(id)])` → licence only +30 d (Review Focus 1).
  - `PAYMENTS_MOCK=false` → mock-pay 404.
  - refund → licence back to before, `vip false`.
  - codes: `createCodes({days:365,count:3})` → 3 unique matching `/^NEX-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/`; redeem → +365; again → `code_used`; revoked → `code_revoked`.
  - referral: B applies A's code → `referredBy` = A's code; B pays month → A gets +9 days; B applies again → `referral_used`; own → `referral_own`; VIP user → `referral_vip`; C on a device A used → `referral_same_device`.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx vitest run` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): plans, mock payments, activation codes and referrals`.

### Task 6: CMS shell — admin sign-in, layout, Overview

**Files:** Create `src/lib/admin/session.ts`, `src/middleware.ts`, `src/lib/stats.ts`, `src/lib/audit.ts`, `src/app/admin/login/page.tsx` (+ action), `src/app/admin/(panel)/layout.tsx` (shadcn `sidebar`), `src/app/admin/(panel)/page.tsx` (Overview); shadcn components `button card input label table badge dialog form tabs sonner sidebar chart select dropdown-menu`. Test `tests/stats.test.ts`, `tests/admin-session.test.ts`.

**Interfaces:**
- Produces:
  - `adminSignIn(email, password): Promise<string>` (cookie value; non-admin/wrong → `wrong_credentials`; rate-limited), `requireAdmin(): Promise<User>` (reads cookie `nex_admin`, HS256 `ADMIN_SESSION_SECRET`, 12 h). Middleware redirects `/admin/*` (except `/admin/login`) without a valid cookie to `/admin/login`.
  - `audit(actorId, action, target, data)`.
  - `overview(now = new Date()): Promise<{totalUsers, newToday, new7d, new30d, trial, vipActive, lifetime, expired, activeDevices7d, paidOrders, revenue: {currency, amount}[], signupsByDay: {day, count}[] (30 d), paidByDay: {day, count}[] (30 d), byMethod: {email, google}, topReferrers: {email, count}[] (5)}>` — deleted users excluded; trial = not vip and `expiresAt > now`; expired = `expiresAt <= now` and not lifetime.
- [ ] **Step 1: Write the failing tests:** fixture of 5 users (2 trial, 1 vip active, 1 lifetime, 1 expired, one via Google, one deleted extra) + 2 paid orders VND → `overview()` counts equal exactly those, `revenue == [{currency:"VND", amount:458000}]`, `byMethod {email:4, google:1}`. Admin session: `adminSignIn` with a USER-role account → `wrong_credentials`; with ADMIN → cookie that `verifyAdminCookie` accepts.
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement lib + pages. Overview: stat cards grid, two shadcn area charts (signups, paid orders), method split, top referrers table.
- [ ] **Step 4:** `npx vitest run` PASS; `npm run build` succeeds; `npm run dev`, then `curl -s -o /dev/null -w "%{http_code}" localhost:3000/admin` → `307`; sign in through the form in a browser (or `curl` the action) and see the Overview.
- [ ] **Step 5: Commit** `feat(cms): admin sign-in, sidebar layout, overview stats`.

### Task 7: CMS — Users and Audit log

**Files:** Create `src/lib/admin/users.ts`, `src/app/admin/(panel)/users/page.tsx`, `users/[id]/page.tsx`, `users/actions.ts`, `src/app/admin/(panel)/audit/page.tsx`; Test `tests/admin-users.test.ts`.

**Interfaces:**
- Consumes: `grantDays`, `revokeDevice`, `audit`, `requireAdmin`.
- Produces: `listUsers({q?, status?: 'trial'|'vip'|'lifetime'|'expired'|'blocked', page, pageSize=25})` → `{rows, total}`; `userDetail(id)` → user + license + devices + orders + referral rewards; actions `addDays(adminId, userId, days)`, `grantLifetime(adminId, userId)`, `setBlocked(adminId, userId, blocked)` (blocking revokes sessions), `adminRevokeDevice(adminId, userId, deviceId)` — each writes `audit`.
- [ ] **Step 1: Write the failing tests:** `listUsers({q:"minh"})` finds by email substring case-insensitive; `status:'expired'` returns only expired; `addDays(+30)` extends and writes an `AuditLog{action:"user.add_days"}`; `setBlocked(true)` → that user's refresh → `account_blocked`.
- [ ] **Step 2:** Run — FAIL. **Step 3:** Implement lib + pages (shadcn Table with search input and status Select, detail page with Tabs: Bản quyền / Thiết bị / Đơn hàng / Giới thiệu, Dialog for "Cộng ngày"; Sonner toasts). Audit page: table newest first, 50 per page.
- [ ] **Step 4:** `npx vitest run` PASS, `npm run build` OK, check pages in the browser.
- [ ] **Step 5: Commit** `feat(cms): users and audit log`.

### Task 8: CMS — Plans, Orders, Activation codes

**Files:** Create `src/lib/admin/plans.ts`, pages + actions under `src/app/admin/(panel)/{plans,orders,codes}/`, `src/app/admin/(panel)/codes/export/route.ts` (CSV); Test `tests/admin-catalog.test.ts`.

**Interfaces:**
- Consumes: `markPaid`, `cancelOrder`, `refundOrder`, `createCodes`, `audit`, `requireAdmin`.
- Produces: `savePlan(adminId, {id?, code, name:{vi,en,th,lo}, days, active, sort, prices: {currency, amount}[]})` (zod: all 4 names non-empty, days > 0 or −1, amounts ≥ 0 integers; replaces prices); `listOrders({status?, page})`; `revokeCode(adminId, code)`; CSV columns `code,days,created_at,used_by,used_at,revoked_at`.
- [ ] **Step 1: Write the failing tests:** `savePlan` with a THB price → `listPlans('THB','th')` includes it with the Thai name; missing Lao name → zod error; `revokeCode` then `redeemCode` → `code_revoked`; CSV route (admin cookie) returns `text/csv` with header line exactly as above.
- [ ] **Step 2:** Run — FAIL. **Step 3:** Implement lib + pages (plans: table + Dialog form with 4 name inputs and a price row per currency; orders: filter Tabs by status, row buttons "Đánh dấu đã thanh toán" / "Hủy" / "Hoàn tiền" with confirm Dialog; codes: create form (days, count, prefix) showing the new codes, list with used/revoked Badge, export button).
- [ ] **Step 4:** `npx vitest run` PASS, `npm run build` OK, browser check: add a THB price, create codes, mark an order paid.
- [ ] **Step 5:** Write `README.md` (run: compose up, `.env` from example, `npm run gen:license-key`, migrate, seed, dev; test command). **Commit** `feat(cms): plans, orders and activation codes`.

## Part 2 — App (`~/Desktop/NEXAuto-Pro-V2`, do not commit)

Tests: `./gradlew :app:testFullDebugUnitTest :app:testWebDebugUnitTest` (JAVA_HOME as in earlier sessions). Build: `./gradlew :app:assembleFullDebug :app:assembleWebDebug`.

### Task 9: Plans in several currencies, mock pay through the repository

**Files:** Modify `account/Payments.kt`, `account/MockAccountRepository.kt` (only if needed), `phone/AccountTab.kt`, `App.kt` (fields typed `AccountRepository` / `PaymentRepository`), `res/values*/strings.xml`; Test `test/.../account/MockPaymentRepositoryTest.kt`.

**Interfaces:**
- Produces (used by Task 10):
  - `data class Plan(val id: String, val name: String, val days: Int, val amount: Long, val currency: String)`
  - `data class PaymentOrder(val id: String, val plan: Plan, val amount: Long, val currency: String)` (bank/QR fields removed)
  - `interface PaymentRepository { suspend fun plans(currency: String): List<Plan>; suspend fun createOrder(plan: Plan): PaymentOrder; suspend fun status(orderId: String): OrderStatus; suspend fun pay(orderId: String): OrderStatus }`
  - `fun currencyFor(language: String): String` (vi→VND, th→THB, lo→LAK, else USD) and `fun formatPrice(amount: Long, currency: String, locale: Locale): String` (USD from cents, others whole units) in `Payments.kt`.
  - New strings ×4: `err_device_limit`, `err_account_blocked`, `err_google_not_configured`, `err_plan_unavailable`, `err_network`, `err_generic`, `pay_test` ("Pay (test)"), `no_plans`.
- [ ] **Step 1: Write the failing tests:** mock `plans("VND")` returns 3 plans with 59000/399000/799000; `plans("THB")` amounts non-empty (mock carries a price table for all 4 currencies); `createOrder` → `pay(id)` → `PAID` and the account's `expiresAt` grows by 30 days; `currencyFor("lo") == "LAK"`, `formatPrice(499, "USD", Locale.US) == "$4.99"`.
- [ ] **Step 2:** Run tests — FAIL. **Step 3:** Implement; AccountTab loads plans in `LaunchedEffect(language)`, replaces `MockQr` + bank lines with an order summary and the `pay_test` button (calls `pay`), shows `no_plans` when empty; delete `MockQr` and unused strings (`vnd` helper replaced by `formatPrice`).
- [ ] **Step 4:** Tests PASS, both flavours build.

### Task 10: HTTP repositories, token store, offline licence

**Files:** Create `account/ApiClient.kt`, `account/HttpAccountRepository.kt`, `account/HttpPaymentRepository.kt`, `account/TokenStore.kt`, `account/LicenseToken.kt`; Modify `app/build.gradle.kts` (bcprov moves from `fullImplementation` to `implementation`; `testImplementation("org.json:json:20250517")`; `buildConfigField` `API_BASE_URL`, `GOOGLE_WEB_CLIENT_ID`, `LICENSE_PUBLIC_KEY` read from `local.properties`/Gradle properties, default `""`), `gradle/libs.versions.toml`, `App.kt` (HTTP when `API_BASE_URL` not blank, else mocks), `car/NexCarService.kt` and `phone/MainActivity.kt` (call `accounts.refresh()` on start/resume); Test `test/.../account/HttpAccountRepositoryTest.kt`, `test/.../account/LicenseTokenTest.kt`.

**Interfaces:**
- Consumes: `AccountRepository` (unchanged), `PaymentRepository` (Task 9), API of Tasks 2–5.
- Produces:
  - `class ApiClient(baseUrl: String, deviceId: String, appVersion: String, language: () -> String, tokens: TokenStore)` with `suspend fun call(method: String, path: String, body: JSONObject? = null, auth: Boolean = true): JSONObject` — on 401 with a refresh token: one `/auth/refresh` then retry; errors thrown as `ApiException(code: String)`; IO → `ApiException("network")`.
  - `interface TokenStore { var access: String?; var refresh: String?; var licenseToken: String?; var account: String? }`; Android impl encrypts values with an AES-GCM key in `AndroidKeyStore` over the existing `KeyValueStore` prefs; `MemoryTokenStore` for tests.
  - `object LicenseToken { fun verify(token: String, publicKeyPem: String): Claims?; fun effectiveExpiry(accountExpiresAt: Long, claims: Claims?, now: Long): Long }` — `Claims(sub, deviceId, exp ms, vip, lifetime)`; BouncyCastle `Ed25519Signer`; `effectiveExpiry` = `Long.MAX_VALUE` when lifetime; else `min(accountExpiresAt, claims.exp + 3 days)`; claims null → 0.
  - Error mapping `errorRes(code: String): Int` (`"otp_wrong"` → `R.string.err_otp_wrong`, … unknown → `err_generic`), lifetime `expiresAt: null` → `Long.MAX_VALUE`; device id = SHA-256 of `Settings.Secure.ANDROID_ID` + package name, hex.
- [ ] **Step 1: Write the failing tests** (JDK `com.sun.net.httpserver.HttpServer` as fake API on a free port):
  - `register` 202 → `NeedsOtp`; `verifyOtp` 200 → `Ok(account)` and tokens stored; error body `{"error":"email_taken"}` → `Error(R.string.err_email_taken)`; unknown code → `err_generic`; server down → `err_network`.
  - expired access → 401 → refresh called once → original request retried and succeeds; refresh 401 → account cleared (signed out).
  - `{"expiresAt":null}` → `Long.MAX_VALUE`.
  - `LicenseTokenTest`: token signed in-test with a BC-generated Ed25519 key: valid → claims; tampered → null; `effectiveExpiry` with exp = now − 2 d → > now (grace); exp = now − 4 d → < now (Review Focus 5).
- [ ] **Step 2:** Run tests — FAIL. **Step 3:** Implement; `account` StateFlow is built from the cached account JSON with `expiresAt = effectiveExpiry(...)` so `CarLauncher`'s `isActive()` locks the car screen offline after grace. `ponytail:` refresh happens on app/car start instead of a daily WorkManager job; add WorkManager if users stay offline for weeks.
- [ ] **Step 4:** Tests PASS, both flavours build.

### Task 11: Google sign-in with Credential Manager

**Files:** Modify `gradle/libs.versions.toml`, `app/build.gradle.kts` (`androidx.credentials:credentials`, `credentials-play-services-auth`, `com.google.android.libraries.identity.googleid:googleid`), `account/AccountRepository` signature `suspend fun signInWithGoogle(context: Context): AuthResult` (mock ignores context), `HttpAccountRepository.kt`, `phone/AuthScreen.kt`.

**Interfaces:**
- Produces: `HttpAccountRepository.signInWithGoogle(context)` — blank `GOOGLE_WEB_CLIENT_ID` → `Error(err_google_not_configured)`; else `GetGoogleIdOption(serverClientId = GOOGLE_WEB_CLIENT_ID, filterByAuthorizedAccounts = false)` via `CredentialManager.getCredential`, `GoogleIdTokenCredential.idToken` → `POST /auth/google {idToken}`; user cancel → no error shown (`AuthResult.Error(0)` treated as silent by AuthScreen).
- [ ] **Step 1: Write the failing test:** `HttpAccountRepositoryTest` — with blank client id `signInWithGoogle` → `err_google_not_configured`; fake server: posting an id token through the internal `exchangeGoogleToken(idToken)` → `Ok`.
- [ ] **Step 2:** Run — FAIL. **Step 3:** Implement. **Step 4:** Tests PASS, both flavours build.

### Task 12: End-to-end on the emulator, docs

**Files:** Modify `~/Desktop/NEXAuto-Pro-V2/docs/BACKEND_PLAN.md` (top note: backend lives in the private NEXAuto-CMS repo, Next.js; payments mock), `CHANGELOG.md` (Unreleased line), `local.properties` (not committed: `API_BASE_URL=http://10.0.2.2:3000/api/v1`, `LICENSE_PUBLIC_KEY=…`); CMS `README.md` (app wiring section). Add `android:usesCleartextTraffic` only via a debug `network_security_config` allowing `10.0.2.2`.

- [ ] **Step 1:** CMS: `docker compose up -d`, `npm run dev` with `PAYMENTS_MOCK=true MAIL_DRIVER=console`.
- [ ] **Step 2:** Install full debug on `Pixel8_API35`; register a new e-mail → OTP from the dev terminal → trial 30 days shown; Account tab lists VND plans; buy month with "Pay (test)" → expiry +30 d; CMS Overview shows the user, the order and VND revenue; CMS "Cộng ngày" → app "sync" shows it; block the user in CMS → app signs out with `err_account_blocked`.
- [ ] **Step 3:** Switch app language to Thai → plans hidden until a THB price is set in CMS, then shown in THB.
- [ ] **Step 4:** Airplane mode on emulator → car preview still unlocked (within token life).
- [ ] **Step 5:** CMS commit `docs: app wiring`; report V2 changes uncommitted for the user.
