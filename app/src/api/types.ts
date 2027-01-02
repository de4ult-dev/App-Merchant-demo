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
  settings: { language: "ar" | "en"; notifications?: Partial<NotificationSettings> };
  account?: { id: string | null; name: string | null; mobile: string | null; createdAt: string | null };
  createdAt?: string;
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
  previousPrice?: number | null;
  changedAt?: string | null;
}
/** distributor.service.ts → market() */
export interface MarketPrice {
  phoneModel: { id: string; brand: string; model: string; colours: string[] };
  variants: Variant[];
  /** The admin's price only: null means the platform has not priced this model yet. */
  lowestSellingPrice: number | null;
  highestSellingPrice: number | null;
  distributorCount: number;
  currency: string | null;
  updatedAt: string | null;
  priced?: boolean;
  previousPrice?: number | null;
  changedAt?: string | null;
  /** The traders' range: a reference, never the phone's price. */
  market?: { lowest: number | null; highest: number | null; distributors: number } | null;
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
  | "daily_digest"
  | "market_post"
  | "group_message";
export type NotificationCategory = "prices" | "messages" | "offers" | "news" | "account" | "mentions";
export interface AppNotification {
  /** Rings with the important sound: a new offer, a phone he follows, an answer to him, a pinned chat. */
  followed?: boolean;
  /** Null for ordinary room talk, which rings and is not kept. */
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
  deleted?: boolean;
  deletedAt?: string | null;
  sender: UserBrief | null;
  body: string;
  attachments: Attachment[];
  replyTo?: ReplyTo | null;
  createdAt: string;
}
export interface GroupInfo {
  group: {
    id: string; name: string; memberCount: number; onlineCount: number; messageCount: number; lastMessageAt: string | null; canPost: boolean;
    /** Newest message visible to this user. */
    lastMessage?: GroupMessage | null;
    /** Messages others sent since this account last read the room. */
    unreadCount?: number | null;
    /** When this account last read the room; null before the first visit. */
    readAt?: string | null;
  };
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
  /** Null when the merchant left it to be agreed. */
  price: number | null;
  /** Today's platform price for this phone, or null when unpriced. */
  todayPrice?: number | null;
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
  price: number | null;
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
  pinned?: boolean;
  muted?: boolean;
  id: string;
  participants: UserBrief[];
  counterpart: UserBrief | null;
  post: { id: string; brand: string | null; model: string | null; price: number | null; currency: string | null; status: string | null } | string | null;
  /** `mine` and the two times draw the ticks; an older API leaves them out. */
  lastMessage: { preview: string | null; at: string; mine?: boolean; deliveredAt?: string | null; readAt?: string | null } | null;
  /** Only on a single chat: the other side has the app open now. */
  counterpartOnline?: boolean;
  unreadCount: number;
  createdAt?: string;
}
export interface ChatsList {
  count: number;
  unreadTotal: number;
  chats: Chat[];
}
/** The message a reply answers, as the backend trims it for the quote strip. */
export interface ReplyTo {
  id: string;
  sender: UserBrief | null;
  body: string;
  attachmentKind: "image" | "audio" | null;
}

export interface ChatMessage {
  /** Removed for both sides: the body and files are gone and the thread shows a marker. */
  deleted?: boolean;
  deletedAt?: string | null;
  /** Set when the other side's app had it (two ticks) and when they opened the thread (blue). */
  deliveredAt?: string | null;
  readAt?: string | null;
  id: string;
  chat: string;
  sender: UserBrief | null;
  body: string;
  attachments: Attachment[];
  replyTo?: ReplyTo | null;
  createdAt: string;
  /** Client side only: shown before the server confirms it. */
  pending?: boolean;
  failed?: boolean;
  clientId?: string;
}
export interface ChatHistory {
  count: number;
  hasMore: boolean;
  messages: ChatMessage[];
}

// ---------------------------------------------------------------- phase 3

/** feed/feed.service.ts → serialize() + withExtras() */
export type NewsCategory = "releases" | "market" | "rules" | "tips";
export interface NewsModelCard {
  id: string;
  brand: string | null;
  model: string | null;
  lowestSellingPrice: number | null;
  currency: string | null;
}
export interface NewsItem {
  id: string;
  title: string;
  body: string;
  category: NewsCategory;
  coverUrl: string | null;
  readMinutes: number;
  models: NewsModelCard[];
  publishedAt: string | null;
  createdAt: string;
}
export interface NewsPage {
  count: number;
  hasMore: boolean;
  announcements: NewsItem[];
}

/** merchants/merchants.service.ts → counters() */
export interface Counters {
  cards: { chats: number; following: number; activePosts: number };
  rows: {
    postsOpen: number;
    postsClosed: number;
    followedModels: number;
    followedBrands: number;
    saved: number;
    savedOffers: number;
    savedArticles: number;
    unreadNotifications: number;
  };
}

/** merchants/dto/merchant.dto.ts → NotificationSettingsDto */
export interface NotificationSettings {
  prices: boolean;
  dailyDigest: boolean;
  directMessages: boolean;
  replyToMyOffer: boolean;
  offersOnMyRequest: boolean;
  marketOffers: boolean;
  allMarketMessages: boolean;
  mentions: boolean;
  importantNewsOnly: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: number;
  quietHoursEnd: number;
  newOffers: boolean;
  newMessages: boolean;
  announcements: boolean;
}

/** market/market.service.ts → mine() */
export interface MyPostsPage extends PostsPage {
  counts: { open: number; closed: number };
}

/** saved/saved.service.ts → list(). A saved "offer" is an offer on a buyer request. */
export interface SavedArticle {
  id: string;
  title: string;
  body: string;
  publishedAt: string | null;
  createdAt: string;
}
export interface SavedOffer {
  id: string;
  price: number;
  currency: string;
  condition: Condition | null;
  status: string;
  merchantAlias?: string | null;
}
export interface SavedRequest {
  id: string;
  brand: string | null;
  model: string | null;
  storage: string | null;
  condition: Condition | null;
  quantity: number;
  status: string;
}
export type SavedItem =
  | { kind: "offer"; savedAt: string | null; available: boolean; unavailableReason: "removed" | "closed" | null; offer: SavedOffer | null; request: SavedRequest | null }
  | { kind: "announcement"; savedAt: string | null; available: boolean; unavailableReason: "removed" | "unpublished" | null; announcement: SavedArticle | null };
export interface SavedPage {
  items: SavedItem[];
  page: number;
  limit: number;
  total: number;
  counts: { offer: number; announcement: number };
}

/** support/support.service.ts → serialize() */
export interface SupportMessage {
  id: string;
  from: "merchant" | "platform";
  body: string;
  createdAt: string;
}

/** Per-day price history of one model (the platform's prices), newest day first. */
export interface PriceHistory {
  phoneModelId: string;
  days: number;
  series: { date: string; low: number; high: number; changes: number; lastAt: string }[];
}
