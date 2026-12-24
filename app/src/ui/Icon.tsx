import {
  ArrowLeft, Bell, BellOff, Camera, Check, ChevronDown, ChevronLeft, CircleHelp, Clock, FileText, GitCompareArrows,
  Globe, Image as ImageIcon, Info, Lock, LogOut, Megaphone, MessageCircle, Newspaper, Search, Share2, ShieldCheck,
  ShoppingBag, Store, Tag, User, X, BadgeCheck, RefreshCw, Phone, Plus, Settings, SendHorizontal, EllipsisVertical, Smartphone, Copy, Reply, Pin, Minus, Bookmark, Eye, FileSearch, Mic, Play, Pause, Package, Star, ArrowUp, ArrowDown, Paperclip, Smile, MoreHorizontal, LucideIcon,
} from "lucide-react-native";

import { colors } from "../theme";
import { useIsRTL } from "../state/settings";

const ICONS = {
  back: ArrowLeft, bell: Bell, "bell-off": BellOff, camera: Camera, check: Check, "chevron-down": ChevronDown,
  "chevron-start": ChevronLeft, help: CircleHelp, clock: Clock, file: FileText, compare: GitCompareArrows, globe: Globe,
  image: ImageIcon, info: Info, lock: Lock, logout: LogOut, news: Newspaper, megaphone: Megaphone, chat: MessageCircle,
  search: Search, share: Share2, shield: ShieldCheck, bag: ShoppingBag, store: Store, tag: Tag, user: User, x: X,
  verified: BadgeCheck, refresh: RefreshCw, phone: Phone, plus: Plus, settings: Settings,
  send: SendHorizontal, mobile: Smartphone, more: EllipsisVertical, copy: Copy, reply: Reply, pin: Pin, minus: Minus,
  bookmark: Bookmark, eye: Eye, "file-search": FileSearch, mic: Mic, play: Play, pause: Pause,
  package: Package, star: Star, "arrow-up": ArrowUp, "arrow-down": ArrowDown,
  paperclip: Paperclip, smile: Smile, "more-horizontal": MoreHorizontal,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/** Icons that point somewhere and must mirror in Arabic. */
const DIRECTIONAL: IconName[] = ["back", "chevron-start", "send", "reply"];

export function Icon({
  name, size = 24, color = "ink", strokeWidth = 2, filled, tint,
}: {
  name: IconName;
  size?: number;
  color?: keyof typeof colors;
  strokeWidth?: number;
  filled?: boolean;
  /** A raw colour, for a screen that has moved to the V2 palette and no longer reads the old one. */
  tint?: string;
}) {
  const rtl = useIsRTL();
  const C = ICONS[name];
  // lucide's ArrowLeft points left: right for "back" in Arabic means flipping it.
  const flip = DIRECTIONAL.includes(name) && rtl;
  const stroke = tint ?? colors[color];
  return <C size={size} color={stroke} fill={filled ? stroke : "none"} strokeWidth={strokeWidth} style={flip ? { transform: [{ scaleX: -1 }] } : undefined} />;
}

/** A chevron that points "forward" (to the next screen): left in Arabic, right in English. */
export function ChevronForward({ size = 18, color = "ink-subtle" }: { size?: number; color?: keyof typeof colors }) {
  const rtl = useIsRTL();
  return <ChevronLeft size={size} color={colors[color]} style={rtl ? undefined : { transform: [{ scaleX: -1 }] }} />;
}
