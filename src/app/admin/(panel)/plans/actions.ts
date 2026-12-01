"use server";

import { adminAction } from "@/lib/admin/action";
import { savePlan, type PlanInput } from "@/lib/admin/plans";

export const savePlanAction = async (input: PlanInput) =>
  adminAction("/admin/plans", "Đã lưu gói", (admin) => savePlan(admin, input));
