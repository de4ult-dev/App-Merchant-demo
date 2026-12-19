// Response shapes, taken from the NestJS services in /backend (see the comments for the source).

export type Role = "user" | "merchant" | "distributor" | "admin" | "super_admin";
export type MerchantStatus = "under_review" | "approved" | "rejected" | "suspended";

/** auth/dto/auth-response.dto.ts */
export interface User {
  id: string;
  name: string | null;
  mobile: string;
  email: string | null;
  role: Role;
  merchantStatus: MerchantStatus | null;
  permissions: string[];
  createdAt: string;
}
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: User;
}
export interface Me {
  user: User;
  permissions: { canTrade: boolean } & Record<string, unknown>;
}

/** merchants/merchants.service.ts → serialize() */
export interface Merchant {
  id: string;
  status: MerchantStatus;
  statusReason: string | null;
  contactName: string;
  displayName: string;
  hasShop: boolean;
  identityDocument: "commercial_registry" | "national_id" | null;
  shopNameAr: string | null;
  shopNameEn: string | null;
  commercialRegistryNumber: string | null;
  taxCardNumber: string | null;
  governorate: string | null;
  area: string | null;
  address: string | null;
  files: {
    registryPhoto: string | null;
    nationalIdPhoto: string | null;
    logo: string | null;
    shopPhotos: string[];
  };
  settings: { language: "ar" | "en" } & Record<string, unknown>;
}
export type StepState = "done" | "pending" | "in_progress" | "open" | "locked";
export interface MyMerchant {
  merchant: Merchant;
  steps: { mobileVerified: StepState; applicationReceived: StepState; registryReview: StepState; marketAccess: StepState };
}
export interface ApplyMerchant {
  contactName: string;
  shopNameAr?: string | null;
  shopNameEn?: string | null;
  commercialRegistryNumber?: string | null;
  taxCardNumber?: string | null;
  governorate?: string | null;
  area?: string | null;
}

/** catalog/catalog.service.ts → serialize() */
export interface PhoneModel {
  id: string;
  brand: string;
  model: string;
  aliases: string[];
  releaseYear: number | null;
  colours: string[];
  specs: {
    screen: string | null;
    chipset: string | null;
    ramGb: number | null;
    storageOptionsGb: number[];
    batteryMah: number | null;
    mainCamera: string | null;
    os: string | null;
    network: string | null;
  };
}
export interface PhoneModelsPage {
  count: number;
  total: number;
  page: number;
  limit: number;
  phoneModels: PhoneModel[];
}
export interface Compare {
  count: number;
  phoneModels: PhoneModel[];
  differences: (keyof PhoneModel["specs"])[];
}

/** distributor/distributor.service.ts → variantSummary() */
export interface Variant {
  colour: string | null;
  storageGb: number | null;
  lowestSellingPrice: number | null;
  highestSellingPrice: number | null;
  distributorCount: number;
  currency: string | null;
}
/** distributor.service.ts → market() */
export interface MarketPrice {
  phoneModel: { id: string; brand: string; model: string; colours: string[] };
  variants: Variant[];
  lowestSellingPrice: number | null;
  highestSellingPrice: number | null;
  distributorCount: number;
  currency: string | null;
  updatedAt: string | null;
}
export interface MarketPage {
  count: number;
  total: number;
  page: number;
  limit: number;
  prices: MarketPrice[];
}
/** distributor.service.ts → marketForModel() */
export interface MarketForModel {
  phoneModel: PhoneModel;
  variants: Variant[];
  distributorCount: number;
  lowestSellingPrice: number | null;
  highestSellingPrice: number | null;
}
export type Direction = "up" | "down" | "same";
/** distributor.service.ts → changesToday() */
export interface Change {
  phoneModel: PhoneModel | { id: string };
  openPrice: number;
  currentPrice: number;
  delta: number;
  direction: Direction;
  currency: string;
  changedAt: string | null;
}
export interface ChangesPage {
  date: string;
  page: number;
  limit: number;
  total: number;
  changed: number;
  up: number;
  down: number;
  changes: Change[];
}
export interface PriceSummary {
  changedToday: number;
  up: number;
  down: number;
  lastUpdatedAt: string | null;
}

/** following/following.service.ts → list() */
export interface FollowedModel {
  phoneModel: { id: string; brand?: string; model?: string };
  alertThreshold: number | null;
  notify: boolean;
  paused: boolean;
  currentPrice: number | null;
  currency: string;
  todayDelta: number;
  direction: Direction;
}
export interface Following {
  counts: { models: number; brands: number };
  models: FollowedModel[];
  brands: { brand: string; notify: boolean; modelCount: number; changedToday: number }[];
}

/** notifications/notifications.service.ts → serializeNotification() */
export type NotificationType =
  | "price_change"
  | "chat_reply"
  | "offer_on_request"
  | "news"
  | "account_status"
  | "mention"
  | "support_reply"
  | "daily_digest";
export type NotificationCategory = "prices" | "messages" | "offers" | "news" | "account" | "mentions";
export interface AppNotification {
  id: string;
  type: NotificationType;
  category: NotificationCategory;
  title: string;
  body: string;
  data: Record<string, any>;
  read: boolean;
  createdAt: string;
}
export interface NotificationsPage {
  items: AppNotification[];
  page: number;
  limit: number;
  total: number;
  unread: Record<"all" | NotificationCategory, number>;
}

// ---------------------------------------------------------------- phase 2: market and chats

export interface Attachment {
  key: string;
  url: string | null;
  mimeType: string;
  size: number;
  kind: "image" | "audio";
}
export interface UserBrief {
  id: string | null;
  name: string | null;
  role: string | null;
}

/** groups/groups.service.ts → serializeGroupMessage() */
export interface GroupMessage {
  id: string;
  group: string;
  sender: UserBrief | null;
  body: string;
  attachments: Attachment[];
  createdAt: string;
}
export interface GroupInfo {
  group: { id: string; name: string; memberCount: number; onlineCount: number; messageCount: number; lastMessageAt: string | null; canPost: boolean };
}
export interface GroupHistory {
  count: number;
  hasMore: boolean;
  groupId: string;
  messages: GroupMessage[];
}

export type PostType = "sale" | "wanted";
export type Condition = "new" | "used";
/** market/market.service.ts → serialize() and sellersFor() */
export interface Seller {
  id: string;
  displayName: string | null;
  shopNameAr: string | null;
  name: string | null;
  area: string | null;
  governorate: string | null;
  verified: boolean;
}
export interface MarketPost {
  id: string;
  type: PostType;
  phoneModelId: string | null;
  brand: string;
  model: string;
  storage: string | null;
  colour: string | null;
  condition: Condition | null;
  quantity: number;
  price: number;
  currency: string;
  area: string | null;
  notes: string | null;
  status: "open" | "closed";
  outcome: "sold" | "not_sold" | null;
  outcomeUnits: number | null;
  views: number;
  chatCount: number;
  isMine: boolean;
  seller?: Seller | null;
  createdAt: string;
}
export interface PostsPage {
  page: number;
  limit: number;
  total: number;
  posts: MarketPost[];
}
export interface NewPost {
  type: PostType;
  phoneModelId?: string;
  brand: string;
  model: string;
  storage?: string;
  colour?: string;
  condition?: Condition;
  quantity?: number;
  price: number;
  notes?: string;
}
export interface ClosePost {
  result: "sold" | "not_sold";
  units?: number;
  buyerKind?: "merchant" | "app_merchant" | "outside";
  buyerMerchantId?: string;
}

/** common/serializers.ts → serializeChat() / serializeMessage() */
export interface Chat {
  id: string;
  participants: UserBrief[];
  counterpart: UserBrief | null;
  post: { id: string; brand: string | null; model: string | null; price: number | null; currency: string | null; status: string | null } | string | null;
  lastMessage: { preview: string | null; at: string } | null;
  unreadCount: number;
  createdAt?: string;
}
export interface ChatsList {
  count: number;
  unreadTotal: number;
  chats: Chat[];
}
export interface ChatMessage {
  id: string;
  chat: string;
  sender: UserBrief | null;
  body: string;
  attachments: Attachment[];
  createdAt: string;
  /** Client side only: shown before the server confirms it. */
  pending?: boolean;
  clientId?: string;
}
export interface ChatHistory {
  count: number;
  hasMore: boolean;
  messages: ChatMessage[];
}
