import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/client";
import { contacts } from "../../api/endpoints";
import { Composer } from "../../features/chat/ui";
import { replace } from "../../lib/nav";
import { emitAck, newClientId } from "../../realtime/socket";
import { colors } from "../../theme";
import { AppBar, Screen } from "../../ui/kit";
import { Txt } from "../../ui/Txt";

/**
 * The thread with someone from the address book, before it exists anywhere.
 *
 * It is the real conversation screen as far as he can tell: his name on top, an empty
 * thread, the composer ready at the bottom. The chat itself is only written when the first
 * message is sent, so opening this and leaving without writing leaves nothing behind and
 * nothing appears in Messages.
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
      // Written here, at the moment there is something to say, not when he picked the name.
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
    <Screen bg="surface-page">
      <AppBar title={name || t("contacts.newTitle")} />
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
        {error ? (
          <Txt v="caption" color="danger" align="center">{error}</Txt>
        ) : (
          <Txt v="caption" color="ink-muted" align="center">{t("chat.hidden")}</Txt>
        )}
      </View>
      <View style={{ backgroundColor: colors.surface }}>
        <Composer placeholder={t("chat.ph")} onSend={(text) => void send(text)} busy={busy} error={error} />
      </View>
    </Screen>
  );
}
