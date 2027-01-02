import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/client";
import { contacts } from "../../api/endpoints";
import { Avatar } from "../../features/chat/Avatar";
import { ChatHeader } from "../../features/chat/ChatHeader";
import { Composer } from "../../features/chat/ui";
import { ThreadPage } from "../../features/chat/ThreadPage";
import { replace } from "../../lib/nav";
import { emitAck, newClientId } from "../../realtime/socket";
import { dark } from "../../theme/dark";
import { shadow } from "../../theme";
import { Txt } from "../../ui/Txt";

/**
 * The thread with someone from the address book, before it exists anywhere.
 * The chat is only created when the first message is sent, so leaving without writing leaves nothing.
 */
export default function NewChatScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ userId?: string; name?: string }>();
  const userId = typeof params.userId === "string" ? params.userId : "";
  const name = typeof params.name === "string" ? params.name : "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(body: string) {
    if (!userId || busy || !body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      // Create the chat on first send, not when the contact is picked.
      const { chat } = await contacts.chat(userId);
      const ack = await emitAck("chat:message", { chatId: chat.id, body: body.trim(), clientId: newClientId() });
      if (!ack.ok) throw new ApiError(0, ack.error?.code ?? "SEND_FAILED", ack.error?.message ?? "send failed");
      replace({ pathname: "/chat/[id]", params: { id: chat.id } });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "NETWORK";
      setError(`${t("contacts.newFailed")} (${code})`);
      setBusy(false);
    }
  }

  return (
    <ThreadPage>
      <ChatHeader avatar={<Avatar id={userId} name={name} />} title={name || t("contacts.newTitle")} subtitle={t("chat.merchantRole")} />
      <View style={{ flex: 1, alignItems: "center", padding: 16 }}>
        <View style={{ backgroundColor: dark.notice, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6, ...shadow.card }}>
          <Txt v="caption" align="center" style={{ color: dark.muted }}>{t("chat.hidden")}</Txt>
        </View>
      </View>
      <Composer placeholder={t("chat.ph")} onSend={(text) => void send(text)} busy={busy} error={error} />
    </ThreadPage>
  );
}
