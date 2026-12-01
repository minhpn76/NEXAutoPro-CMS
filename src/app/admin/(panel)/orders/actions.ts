"use server";

import { adminAction } from "@/lib/admin/action";
import { cancelOrder, markPaid, refundOrder } from "@/lib/billing";

export const markPaidAction = async (id: string) => adminAction("/admin/orders", "Đã ghi nhận thanh toán, hạn dùng đã cộng", (admin) => markPaid(id, admin));
export const cancelAction = async (id: string) => adminAction("/admin/orders", "Đã hủy đơn", (admin) => cancelOrder(id, admin));
export const refundAction = async (id: string) => adminAction("/admin/orders", "Đã hoàn tiền, hạn dùng đã trừ", (admin) => refundOrder(id, admin));
