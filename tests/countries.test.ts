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

/** Laos sells only "month" in these tests (the seed prices all three plans in both countries). */
beforeEach(async () => {
  await prisma.planPrice.deleteMany({ where: { countryCode: "LA", planId: { not: await monthId() } } });
});

test("the active countries, Thailand first and default", async () => {
  const res = await call(countries, { method: "GET" });
  expect(res.json).toEqual([
    { code: "TH", name: "ประเทศไทย", currency: "THB", isDefault: true },
    { code: "LA", name: "ລາວ", currency: "LAK", isDefault: false },
  ]);
});

test("each country has its own plans and currency", async () => {
  const th = (await call(plans, { method: "GET", query: "?country=th", locale: "th" })).json;
  expect(th.map((p: { price: { amount: number } }) => p.price.amount)).toEqual([99, 690, 1390]);
  const la = (await call(plans, { method: "GET", query: "?country=LA", locale: "lo" })).json;
  expect(la).toEqual([{ id: await monthId(), name: "1 ເດືອນ", days: 30, price: { amount: 39000, currency: "LAK" } }]);
  expect((await call(plans, { method: "GET", query: "?country=VN" })).json).toHaveLength(3);
});

test("an unknown or switched-off country gets the default country's plans", async () => {
  expect((await call(plans, { method: "GET", query: "?country=XX" })).json).toHaveLength(3);
  await prisma.country.update({ where: { code: "LA" }, data: { active: false } });
  expect((await call(plans, { method: "GET", query: "?country=LA" })).json).toHaveLength(3);
});

test("an order is priced in the chosen country and remembers it", async () => {
  const auth = await registerVerified("a@b.co");
  const res = await call(createOrder, { token: auth.accessToken, body: { planId: await monthId(), country: "LA" } });
  expect(res.json).toMatchObject({ amount: 39000, currency: "LAK", country: "LA", status: "pending" });
  await prisma.country.update({ where: { code: "LA" }, data: { active: false } });
  const off = await call(createOrder, { token: auth.accessToken, body: { planId: await monthId(), country: "LA" } });
  expect(off.json).toEqual({ error: "plan_unavailable" });
});

test("a new account takes the country the app guessed, else the default", async () => {
  const { POST: register } = await import("@/app/api/v1/auth/register/route");
  const { POST: verify } = await import("@/app/api/v1/auth/verify-otp/route");
  const { lastCode } = await import("./helpers");
  for (const [email, header, expected] of [["l@b.co", "la", "LA"], ["x@b.co", "VN", "TH"], ["n@b.co", "", "TH"]]) {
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
