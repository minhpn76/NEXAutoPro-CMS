const fmt = new Map<string, Intl.NumberFormat>();

/** An amount in the smallest unit (USD in cents, the others whole) as text: 59.000 ₫, ฿199, $4.99. */
export function formatMoney(amount: number, currency: string) {
  const key = currency;
  if (!fmt.has(key)) fmt.set(key, new Intl.NumberFormat("vi-VN", { style: "currency", currency, maximumFractionDigits: currency === "USD" ? 2 : 0 }));
  return fmt.get(key)!.format(currency === "USD" ? amount / 100 : amount);
}

const dateFmt = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" });
export const formatDate = (d: Date | null | undefined) => (d ? dateFmt.format(d) : "—");
