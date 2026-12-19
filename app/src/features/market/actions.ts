import { router } from "expo-router";
import { Alert } from "react-native";
import { create } from "zustand";

import { ApiError } from "../../api/client";
import { market } from "../../api/endpoints";
import i18n from "../../i18n";

/** "Reply privately" / "Message": open (or reuse) the private chat about a post and go there. */
export async function openPostChat(postId: string) {
  try {
    const { chat } = await market.openChat(postId);
    router.push({ pathname: "/chat/[id]", params: { id: chat.id } });
  } catch (e) {
    Alert.alert(i18n.t("common.errorTitle"), e instanceof ApiError && e.status === 0 ? i18n.t("common.network") : (e as Error).message);
  }
}

/** A phone picked on the search screen to share into the market room ("موبايل من الأسعار"). */
export const useShareQueue = create<{ text: string | null; set: (t: string | null) => void }>((set) => ({
  text: null,
  set: (text) => set({ text }),
}));
