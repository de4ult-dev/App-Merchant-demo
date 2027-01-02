import { queryOptions } from "@tanstack/react-query";

import { market } from "../../api/endpoints";

/** The open offers on the chats tab. The room reads them too, to open on an offer without waiting. */
export const openBoard = queryOptions({ queryKey: ["market", "board-open"], queryFn: () => market.list({ type: "all", status: "open", limit: 50 }) });

/** The offers in the room's timeline. */
export const roomPosts = queryOptions({ queryKey: ["market", "room-posts"], queryFn: () => market.list({ type: "all", status: "all", limit: 30 }) });
