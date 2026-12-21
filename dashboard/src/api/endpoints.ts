import { api } from "./client";
import { deviceId } from "./tokens";
import type { Merchant, MerchantPage, MerchantStatus, Session, SupportMessage, SupportThread, User } from "./types";

export const auth = {
  requestOtp: (mobile: string) => api<{ sent: boolean }>("/auth/otp/request", { method: "POST", body: { mobile }, auth: false }),
  verifyOtp: (mobile: string, code: string) =>
    api<Session>("/auth/otp/verify", {
      method: "POST",
      auth: false,
      body: { mobile, code, device: { deviceId: deviceId(), platform: "web", label: "Dashboard" } },
    }),
  me: () => api<{ user: User }>("/auth/me"),
  logout: (refreshToken: string | null) => api("/auth/logout", { method: "POST", body: refreshToken ? { refreshToken } : {} }),
};

export const merchants = {
  list: (q: { status: MerchantStatus | "all"; page: number; limit: number }) => api<MerchantPage>("/admin/merchants", { query: q }),
  get: (id: string) => api<{ merchant: Merchant }>(`/admin/merchants/${id}`),
  approve: (id: string) => api<{ merchant: Merchant; alreadyApproved: boolean }>(`/admin/merchants/${id}/approve`, { method: "POST" }),
  reject: (id: string, reason: string) => api<{ merchant: Merchant }>(`/admin/merchants/${id}/reject`, { method: "POST", body: { reason } }),
  suspend: (id: string, reason: string) => api<{ merchant: Merchant }>(`/admin/merchants/${id}/suspend`, { method: "POST", body: { reason } }),
  reinstate: (id: string) => api<{ merchant: Merchant }>(`/admin/merchants/${id}/reinstate`, { method: "POST" }),
};

export const support = {
  threads: () => api<{ count: number; threads: SupportThread[] }>("/admin/support"),
  thread: (userId: string) => api<{ count: number; messages: SupportMessage[] }>(`/admin/support/${userId}`),
  reply: (userId: string, body: string) => api<{ message: SupportMessage }>(`/admin/support/${userId}/reply`, { method: "POST", body: { body } }),
};
