import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { ApiError } from "../http";
import { requireAdmin } from "./session";

export type ActionResult = { ok: boolean; message: string };

const MESSAGES: Record<string, string> = {
  order_not_pending: "Đơn không còn ở trạng thái chờ.",
  order_not_paid: "Chỉ hoàn tiền được đơn đã thanh toán.",
  device_not_found: "Thiết bị không còn trên tài khoản.",
};

/** Runs a CMS action as the signed-in admin, refreshes [path], and turns errors into a message for a toast. */
export async function adminAction(path: string, done: string, run: (adminId: string) => Promise<unknown>): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    await run(admin.id);
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, message: MESSAGES[e.code] ?? e.code };
    if (e instanceof ZodError) return { ok: false, message: e.issues[0]?.message ?? "Dữ liệu không hợp lệ" };
    throw e;
  }
  revalidatePath(path);
  return { ok: true, message: done };
}
