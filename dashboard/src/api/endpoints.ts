import { api, uploadFile } from "./client";
import { normalizeSupportMessage, normalizeSupportThreadPage, normalizeSupportThreads } from "./support-shape.mjs";
import { deviceId } from "./tokens";
import type {
  AdminAccount, Announcement, AnnouncementInput, Merchant, MerchantPage, MerchantStatus, Permission, PhoneModel, PhoneModelInput,
  PhoneModelPage, PostPage, PriceBoard, PriceChange, RoomPage, Session, Stats, SupportMessage, SupportThread, UploadedAttachment, User,
} from "./types";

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
  list: (q: { status: MerchantStatus | "all"; page: number; limit: number; q?: string }) => api<MerchantPage>("/admin/merchants", { query: q }),
  get: (id: string) => api<{ merchant: Merchant }>(`/admin/merchants/${id}`),
  approve: (id: string) => api<{ merchant: Merchant; alreadyApproved: boolean }>(`/admin/merchants/${id}/approve`, { method: "POST" }),
  reject: (id: string, reason: string) => api<{ merchant: Merchant }>(`/admin/merchants/${id}/reject`, { method: "POST", body: { reason } }),
  suspend: (id: string, reason: string) => api<{ merchant: Merchant }>(`/admin/merchants/${id}/suspend`, { method: "POST", body: { reason } }),
  reinstate: (id: string) => api<{ merchant: Merchant }>(`/admin/merchants/${id}/reinstate`, { method: "POST" }),
};

// Every support read is normalized on the way in: a message written before 0006 has no attachments,
// quote or delete flag, and the screens must not have to ask whether the field is there.
export const support = {
  threads: () => api<{ count: number; threads: SupportThread[] }>("/admin/support").then(normalizeSupportThreads),
  thread: (userId: string) => api<{ count: number; messages: SupportMessage[] }>(`/admin/support/${userId}`).then(normalizeSupportThreadPage),
  reply: (userId: string, body: string, attachments?: string[], replyTo?: string) =>
    api<{ message: SupportMessage }>(`/admin/support/${userId}/reply`, { method: "POST", body: { body, attachments, replyTo } })
      .then((r) => ({ message: normalizeSupportMessage(r?.message) })),
  remove: (userId: string, messageId: string) =>
    api<{ deleted: boolean; alreadyDeleted: boolean }>(`/admin/support/${userId}/messages/${messageId}`, { method: "DELETE" }),
  /** The support composer attaches the chat's own files: upload first, then name the key. */
  uploadImage: (file: Blob, name: string) => uploadFile<{ attachment: UploadedAttachment }>("/chat/attachments", file, name),
  uploadAudio: (file: Blob, name: string) => uploadFile<{ attachment: UploadedAttachment }>("/chat/attachments/audio", file, name),
};

export const stats = { get: () => api<Stats>("/admin/stats") };

/** The market as admins watch it: the room and the offers, read only. */
export const market = {
  room: (q: { limit: number; before?: string }) => api<RoomPage>("/admin/room/messages", { query: q }),
  /** The admin speaks in the room as himself, and moderates anyone's message. */
  postRoomMessage: (body: string) => api<{ message: unknown }>("/admin/room/messages", { method: "POST", body: { body } }),
  deleteRoomMessage: (id: string) => api<{ deleted: boolean }>(`/admin/room/messages/${id}`, { method: "DELETE" }),
  posts: (q: { status: "open" | "closed" | "all"; type?: "sale" | "wanted" | "all"; q?: string; merchant?: string; page: number; limit: number }) =>
    api<PostPage>("/admin/market/posts", { query: { ...q, q: q.q || undefined, merchant: q.merchant || undefined } }),
};

export const catalog = {
  list: (q: { q?: string; brand?: string; page: number; limit: number }) => api<PhoneModelPage>("/admin/phone-models", { query: q }),
  /** There is no brands endpoint; the first 50 models (sorted by brand) give the list. */
  brands: () =>
    api<PhoneModelPage>("/admin/phone-models", { query: { page: 1, limit: 50 } }).then((d) => [...new Set(d.phoneModels.map((m) => m.brand))].sort()),
  create: (body: PhoneModelInput) => api<{ phoneModel: PhoneModel }>("/admin/phone-models", { method: "POST", body }),
  update: (id: string, body: Partial<PhoneModelInput>) => api<{ phoneModel: PhoneModel }>(`/admin/phone-models/${id}`, { method: "PATCH", body }),
  remove: (id: string) => api(`/admin/phone-models/${id}`, { method: "DELETE" }),
};

export const pricing = {
  board: (q: { q?: string; brand?: string; page: number; limit: number; unpriced?: boolean }) =>
    api<PriceBoard>("/admin/prices", { query: { ...q, unpriced: q.unpriced ? "true" : undefined } }),
  history: (id: string) => api<{ count: number; changes: PriceChange[] }>(`/admin/prices/${id}/history`),
  set: (id: string, body: { sellingPrice: number; colour?: string | null; storageGb?: number | null; note?: string | null }) =>
    api(`/admin/prices/${id}`, { method: "PUT", body: { ...body, colour: body.colour || undefined, storageGb: body.storageGb ?? undefined } }),
  remove: (id: string, v: { colour?: string | null; storageGb?: number | null }) =>
    api(`/admin/prices/${id}`, { method: "DELETE", query: { colour: v.colour ?? undefined, storageGb: v.storageGb ?? undefined } }),
};

export const news = {
  list: (q: { status: "all" | "draft" | "published"; page: number; limit: number }) =>
    api<{ count: number; total: number; page: number; limit: number; announcements: Announcement[] }>("/admin/announcements", { query: q }),
  create: (body: AnnouncementInput) => api<{ announcement: Announcement }>("/admin/announcements", { method: "POST", body }),
  update: (id: string, body: Partial<AnnouncementInput>) => api<{ announcement: Announcement }>(`/admin/announcements/${id}`, { method: "PATCH", body }),
  publish: (id: string) => api<{ announcement: Announcement }>(`/admin/announcements/${id}/publish`, { method: "POST" }),
  remove: (id: string) => api(`/admin/announcements/${id}`, { method: "DELETE" }),
  /** The one the app shows in its header: one at a time, chosen here. */
  feature: (id: string) => api<{ featured: boolean; id: string }>(`/admin/announcements/${id}/feature`, { method: "POST" }),
  unfeature: (id: string) => api<{ featured: boolean; id: string }>(`/admin/announcements/${id}/feature`, { method: "DELETE" }),
  cover: (data: string, mimeType: string, name: string) =>
    api<{ key: string; url: string }>("/admin/announcements/cover", { method: "POST", body: { data, mimeType, name } }),
};

export const admins = {
  list: () => api<{ count: number; admins: AdminAccount[] }>("/admin/admins"),
  create: (body: { mobile: string; name?: string; permissions: Permission[] }) => api<{ admin: AdminAccount }>("/admin/admins", { method: "POST", body }),
  setPermissions: (id: string, permissions: Permission[]) =>
    api<{ admin: AdminAccount }>(`/admin/admins/${id}/permissions`, { method: "PATCH", body: { permissions } }),
};
