import type { License } from "@/generated/prisma/client";

type Variant = "default" | "secondary" | "destructive" | "outline";

/** A user's state as one badge: blocked wins, then lifetime, VIP, trial, expired. */
export function userBadge(license: License | null, blockedAt: Date | null, now = Date.now()): { label: string; variant: Variant } {
  if (blockedAt) return { label: "Bị khóa", variant: "destructive" };
  if (!license) return { label: "Chưa xác minh", variant: "outline" };
  if (license.lifetime) return { label: "Vĩnh viễn", variant: "default" };
  const active = (license.expiresAt?.getTime() ?? 0) > now;
  if (!active) return { label: "Hết hạn", variant: "outline" };
  return license.vip ? { label: "VIP", variant: "default" } : { label: "Dùng thử", variant: "secondary" };
}

export const ORDER_STATUS: Record<string, { label: string; variant: Variant }> = {
  PENDING: { label: "Chờ thanh toán", variant: "secondary" },
  PAID: { label: "Đã thanh toán", variant: "default" },
  EXPIRED: { label: "Hết hạn", variant: "outline" },
  CANCELLED: { label: "Đã hủy", variant: "outline" },
  REFUNDED: { label: "Đã hoàn tiền", variant: "destructive" },
};

export const planName = (name: unknown) => (name as Record<string, string>).vi ?? (name as Record<string, string>).en ?? "";
export const daysLabel = (days: number) => (days === -1 ? "Vĩnh viễn" : `${days} ngày`);

/** The flag emoji of an ISO country code (VN → 🇻🇳). */
export const flag = (code: string | null | undefined) =>
  code && /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((ch) => 0x1f1a5 + ch.charCodeAt(0))) : "🏳️";
