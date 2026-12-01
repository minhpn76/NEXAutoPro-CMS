# Plans per Country Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Plans, prices and currency configured per country; the account's country guessed from the SIM; the buyer can pick the country when buying.

**Architecture:** A `Country` table replaces "price per currency": `PlanPrice` is keyed by (plan, country), the currency comes from the country. Users and orders carry a country code. The app sends `X-Country` (SIM guess) on every call; the server stores it when it creates an account. Renew screen lists countries, plans per chosen country.

**Spec:** `docs/superpowers/specs/2026-12-01-cms-backend-design.md` §12 (and the rest of that file).

## Global Constraints

- Country code: ISO 3166-1 alpha-2, upper case on the server (`VN`, `TH`, `LA`), sent upper case by the app.
- Seed/migrate: VN (VND, default, "Việt Nam"), TH (THB, "ประเทศไทย"), LA (LAK, "ລາວ"); old VND prices → VN, THB → TH, LAK → LA, USD dropped; existing users → VN; orders → country by currency.
- Unknown or inactive country anywhere → the default country.
- V2 stays uncommitted; CMS commits per task. Strings ×4 languages in V2.

## Review Focus

1. A country switched off in the CMS while users still have it → plans fall back to the default country, ordering in it → `plan_unavailable`. Test in Task 1.
2. `X-Country` lower case or garbage (`vn`, `XX`, empty) → stored as `VN`/default. Test in Task 1.
3. Two countries marked default → saving one as default clears the other. Test in Task 2.
4. Phone with no SIM (emulator) → language guess, else no header (server default). Test in Task 3.
5. Changing the country on the Renew screen after an order was made → the old order is dropped from the screen, the new one priced in the new country. Checked in Task 4.

---

### Task 1: Countries in the database and the API

**Files:** `prisma/schema.prisma`, new migration (hand-edited SQL for the data move), `src/lib/seed.ts`, `src/lib/countries.ts` (new), `src/lib/billing.ts`, `src/lib/account-dto.ts`, `src/lib/auth/accounts.ts`, `src/lib/auth/request.ts`, routes `countries` (new), `plans`, `orders`; tests `tests/countries.test.ts` (new), update `tests/billing.test.ts`, `tests/admin-catalog.test.ts`, `tests/db.test.ts`.

**Interfaces (produces):**
- Model `Country { code String @id, name String, currency Currency, active Boolean, isDefault Boolean, sort Int }`; `PlanPrice { planId, countryCode, amount BigInt, @@id([planId, countryCode]) }`; `User.country String?`; `Order.country String`.
- `resolveCountry(code?: string | null): Promise<Country>` (active match, else default); `listCountries(): Promise<{code,name,currency,isDefault}[]>` (active, by sort).
- `listPlans(countryCode: string, locale)` → `{id, name, days, price:{amount, currency}}[]` for the resolved country.
- `createOrder(userId, planId, countryCode)`; order DTO adds `country`.
- `GET /countries`; `GET /plans?country=`; `POST /orders {planId, country}`; account DTO adds `country`.
- `deviceFrom(req).country` from `X-Country` (upper-cased or undefined); register and Google sign-in store `(await resolveCountry(country)).code` on new users.

- [ ] Write failing tests: `GET /countries` → VN, TH, LA in order with VN default; `GET /plans?country=VN` → 3 VND plans; `?country=th` → TH plans only (month at THB set in test); `?country=XX` → VN's; country switched off → default's; order with `country:"TH"` priced in THB with `country:"TH"`; register with `X-Country: th` → account `country:"TH"`, with `X-Country: XX` → `"VN"`; Google new user stores the header country.
- [ ] Run — FAIL. Implement (schema, migration with data move, seed countries + VN prices). Run full suite — PASS. Commit `feat(api): plans and prices per country`.

### Task 2: CMS — Countries page, prices per country, users and stats by country

**Files:** `src/lib/admin/countries.ts` (new), `src/lib/admin/plans.ts`, `src/lib/admin/users.ts`, `src/lib/stats.ts`, pages `countries` (new, + nav), `plans` (form), `users` (column, filter), `users/[id]` (change country), overview card; test `tests/admin-countries.test.ts`.

**Interfaces:** `saveCountry(adminId, {code, name, currency, active, isDefault, sort})` (code `/^[A-Z]{2}$/`; default ⇒ others not default, default must stay active); `savePlan` prices become `{country, amount}[]`; `setUserCountry(adminId, userId, code)`; `listUsers({country?})`; `overview()` adds `byCountry: {country, users, revenue: {currency, amount}}[]`.

- [ ] Failing tests: saving TH as default clears VN's flag; deactivating the default refused; `savePlan` with `{country:"LA", amount: 39000}` → `listPlans("LA")` has it in LAK; `setUserCountry` writes audit `user.country`; `listUsers({country:"TH"})`; `overview().byCountry` counts users and revenue per country.
- [ ] Implement lib + pages; build; Chrome run through countries/plans/user country. Commit `feat(cms): countries`.

### Task 3: App — SIM country, plans per country, country picker on Renew

**Files (V2):** `account/Country.kt` (new: `pickCountry`, `detectCountry(context)`), `account/Payments.kt`, `account/HttpPaymentRepository.kt`, `account/ApiClient.kt` (`X-Country`), `account/HttpAccountRepository.kt` (account `country`), `account/Account.kt`, `phone/AccountTab.kt`, `App.kt`, strings ×4; tests `CountryTest`, update `MockPaymentRepositoryTest`, `HttpAccountRepositoryTest`.

**Interfaces:** `data class Country(val code: String, val name: String, val currency: String, val isDefault: Boolean)`; `fun pickCountry(sim: String?, network: String?, language: String): String?` (first non-blank of sim, network upper-cased; else vi→VN, th→TH, lo→LA; else null); `PaymentRepository.countries(): List<Country>`, `plans(country: String)`; `Plan` gains `country`; `Account.country: String? = null`; `ApiClient(..., country: () -> String?)`.

- [ ] Failing tests: `pickCountry("vn", null, "en") == "VN"`, `(null, "th", "vi") == "TH"`, `(null, null, "lo") == "LA"`, `("", "", "en") == null`; mock `countries()` VN/TH/LA, `plans("TH")` in THB; HTTP: `X-Country` header sent, `account.country` read, `/plans?country=TH` parsed.
- [ ] Implement; Renew shows country chips (native names), default = account country ?: SIM guess ?: default; switching clears the order. Run tests + build both editions.

### Task 4: End to end

- [ ] Emulator against the dev CMS: new account → CMS shows its country; Renew: VN plans, switch to ไทย → THB plans, buy → CMS order shows TH/THB; CMS turns LA off → chip gone. Docs: CHANGELOG line (V2), README note (CMS). Commit CMS.
