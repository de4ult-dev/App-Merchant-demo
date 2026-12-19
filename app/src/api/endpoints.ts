import { Platform } from "react-native";

import { api } from "./client";
import type {
  AuthTokens, ChangesPage, Compare, Following, MarketForModel, MarketPage, Me, MyMerchant,
  ApplyMerchant, NotificationsPage, PhoneModel, PhoneModelsPage, PriceSummary,
} from "./types";

export const auth = {
  requestOtp: (mobile: string) => api<{ sent: boolean; mobile: string; expiresInSeconds: number; resendAfterSeconds: number }>("/auth/otp/request", { method: "POST", body: { mobile }, auth: false }),
  verifyOtp: (mobile: string, code: string, deviceId: string) =>
    api<AuthTokens>("/auth/otp/verify", {
      method: "POST",
      auth: false,
      body: { mobile, code, device: { deviceId, platform: Platform.OS === "web" ? "web" : Platform.OS } },
    }),
  me: () => api<Me>("/auth/me"),
  logout: (refreshToken?: string | null) => api("/auth/logout", { method: "POST", body: { refreshToken } }),
};

export interface PickedImage {
  uri: string;
  name: string;
  type: string;
}
function imageForm(img: PickedImage) {
  const form = new FormData();
  if (Platform.OS === "web") {
    // On web the picker gives a blob URL; fetch it into a Blob first.
    return fetch(img.uri)
      .then((r) => r.blob())
      .then((blob) => {
        form.append("file", blob, img.name);
        return form;
      });
  }
  form.append("file", { uri: img.uri, name: img.name, type: img.type } as any);
  return Promise.resolve(form);
}

export const merchants = {
  me: () => api<MyMerchant>("/merchants/me"),
  apply: (body: ApplyMerchant) => api<{ merchant: MyMerchant["merchant"] }>("/merchants/apply", { method: "POST", body }),
  update: (body: Partial<ApplyMerchant>) => api<{ merchant: MyMerchant["merchant"]; sentBackToReview: boolean }>("/merchants/me", { method: "PATCH", body }),
  upload: async (kind: "registry-photo" | "national-id" | "logo", img: PickedImage) =>
    api<{ merchant: MyMerchant["merchant"] }>(`/merchants/me/${kind}`, { method: "POST", form: await imageForm(img) }),
};

export const prices = {
  list: (q: { q?: string; brand?: string; page?: number; limit?: number }) => api<MarketPage>("/market-prices", { query: q }),
  summary: () => api<PriceSummary>("/market-prices/summary"),
  changes: (q: { direction?: "all" | "up" | "down"; page?: number; limit?: number }) => api<ChangesPage>("/market-prices/changes/today", { query: q }),
  forModel: (id: string) => api<MarketForModel>(`/market-prices/${id}`),
};

export const phoneModels = {
  search: (q: { q?: string; brand?: string; page?: number; limit?: number }) => api<PhoneModelsPage>("/phone-models", { query: q }),
  get: (id: string) => api<{ phoneModel: PhoneModel }>(`/phone-models/${id}`),
  compare: (ids: string[]) => api<Compare>("/phone-models/compare", { query: { ids: ids.join(",") } }),
};

export const following = {
  list: () => api<Following>("/following"),
  followModel: (id: string) => api(`/following/models/${id}`, { method: "PUT", body: {} }),
  unfollowModel: (id: string) => api(`/following/models/${id}`, { method: "DELETE" }),
};

export const notifications = {
  list: (q: { category?: string; page?: number; limit?: number }) => api<NotificationsPage>("/notifications", { query: q }),
  counts: () => api<NotificationsPage["unread"]>("/notifications/counts"),
  read: (id: string) => api(`/notifications/${id}/read`, { method: "POST" }),
  readAll: () => api("/notifications/read-all", { method: "POST" }),
};
