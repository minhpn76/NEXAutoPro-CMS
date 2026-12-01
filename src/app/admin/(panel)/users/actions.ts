"use server";

import { adminAction } from "@/lib/admin/action";
import { addDays, adminRevokeDevice, grantLifetime, setBlocked, setUserCountry } from "@/lib/admin/users";

const path = (id: string) => `/admin/users/${id}`;

export const addDaysAction = async (userId: string, days: number) =>
  adminAction(path(userId), `Đã cộng ${days} ngày`, (admin) => addDays(admin, userId, days));
export const lifetimeAction = async (userId: string) =>
  adminAction(path(userId), "Đã cấp vĩnh viễn", (admin) => grantLifetime(admin, userId));
export const blockAction = async (userId: string, blocked: boolean) =>
  adminAction(path(userId), blocked ? "Đã khóa tài khoản" : "Đã mở khóa", (admin) => setBlocked(admin, userId, blocked));
export const revokeDeviceAction = async (userId: string, deviceId: string) =>
  adminAction(path(userId), "Đã gỡ thiết bị", (admin) => adminRevokeDevice(admin, userId, deviceId));
export const countryAction = async (userId: string, code: string) =>
  adminAction(path(userId), "Đã đổi quốc gia", (admin) => setUserCountry(admin, userId, code));
