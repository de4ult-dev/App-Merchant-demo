import { Platform } from "react-native";

import { preparePhoto } from "../lib/media";
import { api } from "./client";
import type {
  ApplyMerchant, Attachment, AuthTokens, ChangesPage, Chat, ChatHistory, ChatsList, ClosePost, Compare, Following,
  Counters, GroupHistory, GroupInfo, MarketForModel, MarketPage, MarketPost, Me, MyMerchant, MyPostsPage, NewPost,
  NewsCategory, NewsItem, NewsPage, NotificationSettings, NotificationsPage, PhoneModel, PhoneModelsPage, PostsPage,
  PriceHistory, PriceSummary, SavedPage, SupportMessage,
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
  /** Gives the backend this phone's push token, so it can send notifications when the app is closed. */
  setPushToken: (deviceId: string, pushToken: string) => api<{ push?: boolean }>(`/auth/devices/${encodeURIComponent(deviceId)}`, { method: "PATCH", body: { pushToken } }),
  logout: (refreshToken?: string | null) => api("/auth/logout", { method: "POST", body: { refreshToken } }),
};

export interface PickedImage {
  uri: string;
  name: string;
  type: string;
  /** The bytes as base64, when the picker gave them. See uploadChatFile. */
  base64?: string | null;
  /** The picked photo's pixels, so it can be shrunk to a sane size before it is sent. */
  width?: number;
  height?: number;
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
  /**
   * The registry, ID and logo photos go the same way as chat photos: shrunk, then sent as base64
   * JSON. Multipart from a phone dies as a "network error" for some picked files (see uploadChatFile).
   */
  upload: async (kind: "registry-photo" | "national-id" | "logo", picked: PickedImage) => {
    const img = await preparePhoto(picked);
    return img.base64
      ? api<{ merchant: MyMerchant["merchant"] }>(`/merchants/me/${kind}`, {
          method: "POST",
          body: { data: img.base64, mimeType: img.type, name: img.name },
        })
      : api<{ merchant: MyMerchant["merchant"] }>(`/merchants/me/${kind}`, { method: "POST", form: await imageForm(img) });
  },
  counters: () => api<Counters>("/merchants/me/counters"),
  settings: (body: { language?: "ar" | "en"; notifications?: Partial<NotificationSettings> }) =>
    api<{ merchant: MyMerchant["merchant"] }>("/merchants/me/settings", { method: "PATCH", body }),
};

/** Every page of a list: the first says how many there are, the rest come together. */
async function everyPage<P extends { total: number; limit: number }>(load: (page: number) => Promise<P>): Promise<P[]> {
  const first = await load(1);
  const more = Math.max(0, Math.ceil(first.total / first.limit) - 1);
  return [first, ...(await Promise.all(Array.from({ length: more }, (_, i) => load(i + 2))))];
}

export const prices = {
  list: (q: { q?: string; brand?: string; page?: number; limit?: number }) => api<MarketPage>("/market-prices", { query: q }),
  all: async (brand?: string) => (await everyPage((page) => prices.list({ brand, page, limit: 50 }))).flatMap((p) => p.prices),
  summary: () => api<PriceSummary>("/market-prices/summary"),
  changes: (q: { direction?: "all" | "up" | "down"; page?: number; limit?: number }) => api<ChangesPage>("/market-prices/changes/today", { query: q }),
  forModel: (id: string) => api<MarketForModel>(`/market-prices/${id}`),
  history: (id: string, days = 14) => api<PriceHistory>(`/market-prices/${id}/history`, { query: { days } }),
};

export const phoneModels = {
  search: (q: { q?: string; brand?: string; page?: number; limit?: number }) => api<PhoneModelsPage>("/phone-models", { query: q }),
  all: async (q?: string) => (await everyPage((page) => phoneModels.search({ q, page, limit: 50 }))).flatMap((p) => p.phoneModels),
  get: (id: string) => api<{ phoneModel: PhoneModel }>(`/phone-models/${id}`),
  compare: (ids: string[]) => api<Compare>("/phone-models/compare", { query: { ids: ids.join(",") } }),
};

export const following = {
  list: () => api<Following>("/following"),
  followModel: (id: string, body: { alertThreshold?: number | null; notify?: boolean; paused?: boolean } = {}) =>
    api(`/following/models/${id}`, { method: "PUT", body }),
  unfollowModel: (id: string) => api(`/following/models/${id}`, { method: "DELETE" }),
  followBrand: (brand: string, body: { notify?: boolean } = {}) => api(`/following/brands/${encodeURIComponent(brand)}`, { method: "PUT", body }),
  unfollowBrand: (brand: string) => api(`/following/brands/${encodeURIComponent(brand)}`, { method: "DELETE" }),
};

export const notifications = {
  list: (q: { category?: string; page?: number; limit?: number }) => api<NotificationsPage>("/notifications", { query: q }),
  counts: () => api<NotificationsPage["unread"]>("/notifications/counts"),
  read: (id: string) => api(`/notifications/${id}/read`, { method: "POST" }),
  readAll: () => api("/notifications/read-all", { method: "POST" }),
};

// ---------------------------------------------------------------- phase 2

export const group = {
  info: () => api<GroupInfo>("/groups/merchant"),
  read: () => api<{ readAt: string; unreadCount: number }>("/groups/merchant/read", { method: "POST" }),
  history: (before?: string) => api<GroupHistory>("/groups/merchant/messages", { query: { limit: 30, before } }),
  send: (body: string, attachments?: string[]) => api<{ message: unknown }>("/groups/merchant/messages", { method: "POST", body: { body, attachments } }),
  /** My own room message, removed for everyone in the room. */
  deleteMessage: (id: string) => api<{ deleted: boolean }>(`/groups/merchant/messages/${id}`, { method: "DELETE" }),
};

export const market = {
  list: (q: { type?: "sale" | "wanted" | "all"; status?: "open" | "closed" | "all"; brand?: string; q?: string; page?: number; limit?: number }) => api<PostsPage>("/market/posts", { query: q }),
  mine: (q: { page?: number; limit?: number } = {}) => api<MyPostsPage>("/market/posts/mine", { query: q }),
  get: (id: string) => api<{ post: MarketPost }>(`/market/posts/${id}`),
  create: (body: NewPost) => api<{ post: MarketPost }>("/market/posts", { method: "POST", body }),
  update: (id: string, body: Partial<NewPost>) => api<{ post: MarketPost }>(`/market/posts/${id}`, { method: "PATCH", body }),
  openChat: (id: string) => api<{ chat: Chat; created: boolean }>(`/market/posts/${id}/chat`, { method: "POST" }),
  close: (id: string, body: ClosePost) => api<{ post: MarketPost }>(`/market/posts/${id}/close`, { method: "POST", body }),
};

export const contacts = {
  /** Hashes only: the server matches them and answers with accounts, never names or numbers. */
  match: (hashes: string[]) => api<{ count: number; contacts: { userId: string; hash: string; shopName: string | null }[] }>("/contacts/match", { method: "POST", body: { hashes } }),
  /** One thread per pair; the same chat comes back if these two already talk. */
  chat: (userId: string) => api<{ chat: Chat; created: boolean }>(`/contacts/${userId}/chat`, { method: "POST", body: {} }),
};

export const chats = {
  list: () => api<ChatsList>("/chats"),
  get: (id: string) => api<{ chat: Chat }>(`/chats/${id}`),
  history: (id: string, before?: string) => api<ChatHistory>(`/chats/${id}/messages`, { query: { limit: 40, before } }),
  read: (id: string) => api(`/chats/${id}/read`, { method: "POST" }),
  /** Off my list only: the other person keeps their copy, and a new message brings it back. */
  hide: (id: string) => api<{ chatId: string; hidden: boolean }>(`/chats/${id}`, { method: "DELETE" }),
  pin: (id: string, value = true) => api<{ chatId: string; pinned: boolean }>(`/chats/${id}/pin`, { method: "PATCH", body: { value } }),
  mute: (id: string, value = true) => api<{ chatId: string; muted: boolean }>(`/chats/${id}/mute`, { method: "PATCH", body: { value } }),
  /** His own message, removed for every party. */
  deleteMessage: (chatId: string, messageId: string, forEveryone = true) =>
    api<{ deleted: boolean }>(`/chats/${chatId}/messages/${messageId}`, { method: "DELETE", body: { forEveryone } }),
};

/**
 * A phone cannot always build the multipart part for a picked file: React Native fails the
 * request before it leaves and the caller only sees a network error. When the picker handed us the
 * bytes as base64, send them in a plain JSON body instead - the same transport every other request
 * in the app already uses. Multipart stays for the web and for anything without base64.
 */
async function uploadChatFile(path: string, file: PickedImage) {
  if (file.base64) {
    return api<{ attachment: Attachment }>(path, {
      method: "POST",
      body: { data: file.base64, mimeType: file.type, name: file.name },
    });
  }
  return api<{ attachment: Attachment }>(path, { method: "POST", form: await imageForm(file) });
}

export const uploads = {
  image: (img: PickedImage) => uploadChatFile("/chat/attachments", img),
  /** A voice note is stored as recorded; the backend takes up to 10 MB of webm, ogg, mp4, mp3 or wav. */
  audio: (file: PickedImage) => uploadChatFile("/chat/attachments/audio", file),
};

export const legal = {
  marketRules: () => api<{ accepted: boolean; version: string }>("/legal/market-rules"),
  acceptMarketRules: () => api("/legal/market-rules/accept", { method: "POST" }),
};

// ---------------------------------------------------------------- phase 3

export const news = {
  list: (q: { category?: NewsCategory | "all"; before?: string; limit?: number }) => api<NewsPage>("/feed", { query: q }),
  get: (id: string) => api<{ announcement: NewsItem }>(`/feed/${id}`),
};

export const saved = {
  list: (q: { kind?: "offer" | "announcement" | "all"; page?: number; limit?: number }) => api<SavedPage>("/saved", { query: q }),
  ids: () => api<{ offers: string[]; announcements: string[] }>("/saved/ids"),
  save: (kind: "offer" | "announcement", id: string) => api(`/saved/${kind}/${id}`, { method: "PUT" }),
  unsave: (kind: "offer" | "announcement", id: string) => api(`/saved/${kind}/${id}`, { method: "DELETE" }),
};

export const support = {
  thread: () => api<{ count: number; messages: SupportMessage[] }>("/support/messages"),
  send: (body: string) => api<{ message: SupportMessage }>("/support/messages", { method: "POST", body: { body } }),
};
