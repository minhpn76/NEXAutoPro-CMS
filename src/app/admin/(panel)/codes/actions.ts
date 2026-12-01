"use server";

import { z } from "zod";
import { requireAdmin } from "@/lib/admin/session";
import { adminAction, type ActionResult } from "@/lib/admin/action";
import { createCodes, revokeCode } from "@/lib/codes";
import { revalidatePath } from "next/cache";

const schema = z.object({
  days: z.number().int().refine((d) => d === -1 || d > 0, { error: "Số ngày phải lớn hơn 0" }),
  count: z.number().int().min(1, { error: "Ít nhất 1 mã" }).max(500, { error: "Tối đa 500 mã một lần" }),
  prefix: z.string().trim().regex(/^[A-Za-z0-9]{2,8}$/, { error: "Tiền tố: 2–8 chữ hoặc số" }),
});

export async function createCodesAction(input: z.input<typeof schema>): Promise<ActionResult & { codes?: string[] }> {
  const admin = await requireAdmin();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const codes = await createCodes(admin.id, parsed.data);
  revalidatePath("/admin/codes");
  return { ok: true, message: `Đã tạo ${codes.length} mã`, codes };
}

export const revokeCodeAction = async (code: string) => adminAction("/admin/codes", "Đã thu hồi mã", (admin) => revokeCode(admin, code));
