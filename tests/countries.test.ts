import { beforeEach, expect, test, vi } from "vitest";
import { prisma } from "@/lib/db";
import { call, registerVerified } from "./helpers";
import { GET as countries } from "@/app/api/v1/countries/route";
import { GET as plans } from "@/app/api/v1/plans/route";
import { POST as createOrder } from "@/app/api/v1/orders/route";
import { POST as google } from "@/app/api/v1/auth/google/route";
import { verifyGoogleIdToken } from "@/lib/auth/google";

vi.mock("@/lib/auth/google", () => ({ verifyGoogleIdToken: vi.fn() }));

const monthId = async () => (await prisma.plan.findUniqueOrThrow({ where: { code: "month" } })).id;

/** Gives "month" a price in Thailand (the seed prices only Vietnam). */
beforeEach(async () => {
  await prisma.planPrice.create({ data: { planId: await monthId(), countryCode: "TH", amount: 99n } });
});

test("the active countries, Vietnam first and default", async () => {
  const res = await call(countries, { method: "GET" });
  expect(res.json).toEqual([
    { code: "VN", name: "Việt Nam", currency: "VND", isDefault: true },
    { code: "TH", name: "ประเทศไทย", currency: "THB", isDefault: false },
    { code: "LA", name: "ລາວ", currency: "LAK", isDefault: false },
  ]);
});

test("each country has its own plans and currency", async () => {
  const vn = (await call(plans, { method: "GET", query: "?country=VN", locale: "vi" })).json;
  expect(vn.map((p: { price: { amount: number } }) => p.price.amount)).toEqual([59000, 399000, 799000]);
  const th = (await call(plans, { method: "GET", query: "?country=th", locale: "th" })).json;
  expect(th).toEqual([{ id: await monthId(), name: "1 เดือน", days: 30, price: { amount: 99, currency: "THB" } }]);
  expect((await call(plans, { method: "GET", query: "?country=LA" })).json).toEqual([]);
});

test("an unknown or switched-off country gets the default country's plans", async () => {
  expect((await call(plans, { method: "GET", query: "?country=XX" })).json).toHaveLength(3);
  await prisma.country.update({ where: { code: "TH" }, data: { active: false } });
  expect((await call(plans, { method: "GET", query: "?country=TH" })).json).toHaveLength(3);
});

test("an order is priced in the chosen country and remembers it", async () => {
  const auth = await registerVerified("a@b.co");
  const res = await call(createOrder, { token: auth.accessToken, body: { planId: await monthId(), country: "TH" } });
  expect(res.json).toMatchObject({ amount: 99, currency: "THB", country: "TH", status: "pending" });
  await prisma.country.update({ where: { code: "TH" }, data: { active: false } });
  const off = await call(createOrder, { token: auth.accessToken, body: { planId: await monthId(), country: "TH" } });
  expect(off.json).toEqual({ error: "plan_unavailable" });
});

test("a new account takes the country the app guessed, else the default", async () => {
  const { POST: register } = await import("@/app/api/v1/auth/register/route");
  const { POST: verify } = await import("@/app/api/v1/auth/verify-otp/route");
  const { lastCode } = await import("./helpers");
  for (const [email, header, expected] of [["t@b.co", "th", "TH"], ["x@b.co", "XX", "VN"], ["n@b.co", "", "VN"]]) {
    await call(register, { body: { email, password: "secret1", acceptedTerms: true }, country: header });
    const res = await call(verify, { body: { email, code: lastCode(email) }, country: header });
    expect(res.json.account.country).toBe(expected);
  }
});

test("a new Google account takes the guessed country", async () => {
  vi.mocked(verifyGoogleIdToken).mockResolvedValue({ sub: "g-1", email: "g@gmail.com", emailVerified: true });
  const res = await call(google, { body: { idToken: "t" }, country: "LA" });
  expect(res.json.account.country).toBe("LA");
});
