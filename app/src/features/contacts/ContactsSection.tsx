import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useTranslation } from "react-i18next";

import { contacts } from "../../api/endpoints";
import { push } from "../../lib/nav";
import { colors, radius } from "../../theme";
import { Button } from "../../ui/kit";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";
import { contactsSupported, permissionGranted, SyncState, syncContacts } from "./sync";
import { loadContactMap, matchedContacts } from "./store";

/**
 * The contacts block in Messages: the people this merchant already has in his phone and who
 * are merchants on the app, under the names he saved them with. Nothing here is a profile
 * name, and nothing is shown until he allows the address book.
 */
/** One thread per pair: the server returns the chat these two already have, if any. */
async function openChat(userId: string): Promise<void> {
  const { chat } = await contacts.chat(userId);
  push({ pathname: "/chat/[id]", params: { id: chat.id } });
}

export function ContactsSection() {
  const { t } = useTranslation();
  const [state, setState] = useState<SyncState>({ kind: contactsSupported ? "ask" : "unsupported" });

  const run = useCallback(async () => {
    setState({ kind: "syncing" });
    try {
      const matched = await syncContacts();
      setState({ kind: "ready", contacts: matched });
    } catch (error: any) {
      setState(error?.code === "denied" ? { kind: "denied" } : { kind: "error", message: error?.message ?? t("contacts.failed") });
    }
  }, [t]);

  useEffect(() => {
    if (!contactsSupported) return;
    // A permission granted earlier needs no tap: read the saved names and sync quietly.
    (async () => {
      await loadContactMap();
      if (!(await permissionGranted())) return;
      try {
        const matched = await syncContacts();
        setState({ kind: "ready", contacts: matched });
      } catch {
        setState({ kind: "ready", contacts: matchedContacts() });
      }
    })();
  }, []);

  if (state.kind === "unsupported") {
    // The web build has no address book to read; say so where the block would be.
    return (
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <Txt v="caption" color="ink-muted">{t("contacts.webOnly")}</Txt>
      </View>
    );
  }

  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingBottom: 6 }}>
        <Icon name="user" size={16} color="ink-muted" />
        <Txt v="caption" color="ink-muted">{t("contacts.title")}</Txt>
      </View>

      {state.kind === "ask" ? (
        <Pressable onPress={run} accessibilityRole="button" accessibilityLabel={t("contacts.allow")}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <Icon name="user" size={20} color="primary" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="label" weight={600}>{t("contacts.allow")}</Txt>
              <Txt v="caption" color="ink-muted">{t("contacts.allowBody")}</Txt>
            </View>
          </View>
        </Pressable>
      ) : null}

      {state.kind === "denied" ? (
        <View style={{ padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface }}>
          <Txt v="label" weight={600}>{t("contacts.denied")}</Txt>
          <Txt v="caption" color="ink-muted" style={{ marginTop: 2 }}>{t("contacts.deniedBody")}</Txt>
        </View>
      ) : null}

      {state.kind === "syncing" ? <Txt v="caption" color="ink-muted">{t("contacts.syncing")}</Txt> : null}

      {state.kind === "error" ? (
        <View>
          <Txt v="caption" color="ink-muted">{state.message}</Txt>
          <Button label={t("common.retry")} onPress={run} />
        </View>
      ) : null}

      {state.kind === "ready" ? (
        state.contacts.length ? (
          <View style={{ borderRadius: radius.lg, backgroundColor: colors.surface, overflow: "hidden" }}>
            {state.contacts.map((entry, index) => (
              <Pressable
                key={entry.userId}
                accessibilityRole="button"
                accessibilityLabel={entry.name}
                onPress={() => void openChat(entry.userId)}
                style={{ padding: 14, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.border }}
              >
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors["primary-soft"], alignItems: "center", justifyContent: "center" }}>
                  <Txt v="label" weight={700} color="primary">{entry.name.slice(0, 1)}</Txt>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt v="label" weight={600} numberOfLines={1}>{entry.name}</Txt>
                  {entry.shopName ? <Txt v="caption" color="ink-muted" numberOfLines={1}>{entry.shopName}</Txt> : null}
                </View>
                <Icon name="chat" size={18} color="ink-muted" />
              </Pressable>
            ))}
          </View>
        ) : (
          <Txt v="caption" color="ink-muted">{t("contacts.none")}</Txt>
        )
      ) : null}
    </View>
  );
}
