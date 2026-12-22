import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/client";
import { contacts } from "../../api/endpoints";
import { replace } from "../../lib/nav";
import { emitAck, newClientId } from "../../realtime/socket";
import { colors, radius } from "../../theme";
import { AppBar, Screen } from "../../ui/kit";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

/**
 * A blank thread with one person from the address book, before anything exists.
 *
 * The chat itself is only created when he sends the first message: leaving this screen
 * without writing anything leaves nothing behind, so the Messages list never shows an empty
 * conversation. The name in the header is the one his phone saved, not the profile name.
 */
export default function NewChatScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ userId?: string; name?: string }>();
  const userId = typeof params.userId === "string" ? params.userId : "";
  const name = typeof params.name === "string" ? params.name : "";
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSend = Boolean(userId) && text.trim().length > 0 && !busy;

  async function send() {
    if (!canSend) return;
    setBusy(true);
    setError(null);
    try {
      // Created here, at the moment there is something to say, not when he picked the name.
      const { chat } = await contacts.chat(userId);
      const ack = await emitAck("chat:message", { chatId: chat.id, body: text.trim(), clientId: newClientId() });
      if (!ack.ok) throw new ApiError(0, ack.error?.code ?? "SEND_FAILED", ack.error?.message ?? "send failed");
      replace({ pathname: "/chat/[id]", params: { id: chat.id } });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "NETWORK";
      setError(`${t("contacts.newFailed")} (${code})`);
      setBusy(false);
    }
  }

  return (
    <Screen bg="surface">
      <AppBar title={name || t("contacts.newTitle")} sub={t("contacts.newHint")} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={{ flex: 1, padding: 16 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t("chat.ph")}
            placeholderTextColor={colors["ink-subtle"]}
            multiline
            autoFocus
            accessibilityLabel={t("chat.ph")}
            style={{
              minHeight: 96,
              maxHeight: 220,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors["surface-page"],
              padding: 12,
              color: colors.ink,
              fontSize: 15,
              textAlign: "auto",
            }}
          />
          {error ? <Txt v="caption" color="danger" style={{ paddingTop: 8 }}>{error}</Txt> : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 12 + insets.bottom }}>
          <Pressable
            onPress={() => void send()}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel={t("contacts.newSend")}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              height: 48,
              paddingHorizontal: 20,
              borderRadius: radius.pill,
              backgroundColor: canSend ? colors.primary : colors["border-strong"],
            }}
          >
            <Icon name="send" size={18} color="on-primary" />
            <Txt v="label" weight={600} color="on-primary">{busy ? t("chat.sending") : t("contacts.newSend")}</Txt>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
