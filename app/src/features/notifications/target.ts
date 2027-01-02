import type { AppNotification } from "../../api/types";

/** Where a notification leads. Also used when a push notification is tapped. */
export function target(n: Pick<AppNotification, "type" | "data">): string | object | null {
  switch (n.type) {
    case "price_change":
      return n.data.phoneModelId ? { pathname: "/phone/[id]", params: { id: n.data.phoneModelId } } : "/changes";
    case "daily_digest": return "/changes";
    case "chat_reply": return n.data.chatId ? { pathname: "/chat/[id]", params: { id: n.data.chatId } } : "/messages";
    case "support_reply": return "/support";
    case "market_post": return n.data.postId ? { pathname: "/room", params: { offer: n.data.postId } } : "/room";
    case "mention": case "group_message": case "offer_on_request": return "/room";
    case "news": return n.data.announcementId ? { pathname: "/news/[id]", params: { id: n.data.announcementId } } : "/news";
    case "account_status": return n.data.status === "approved" ? "/shop" : "/review";
    default: return null;
  }
}
