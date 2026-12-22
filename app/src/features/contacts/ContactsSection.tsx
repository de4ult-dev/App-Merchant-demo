import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";

import { push } from "../../lib/nav";
import { colors, radius } from "../../theme";
import { Button } from "../../ui/kit";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";
import { contactsSupported, permissionGranted, SyncState, syncContacts } from "./sync";
import { loadContactMap, matchedContacts } from "./store";

/**
 * The way into a new chat: a search over the names this phone saved.
 *
 * There is no standing list of matched contacts on this screen any more. The address book is
 * only read when he looks for someone, and a result is only a result: picking a person opens
 * a blank thread, and nothing reaches the chat list until a message is actually sent from it.
 */
export function ContactsSection() {
  const { t } = useTranslation();
  const [state, setState] = useState<SyncState>({ kind: contactsSupported ? "ask" : "unsupported" });
  const [query, setQuery] = useState("");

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

  const results = useMemo(() => {
    if (state.kind !== "ready") return [];
    const needle = query.trim().toLowerCase();
    // Nothing is listed before he types: the search is the entry point, not a list that sits there.
    if (!needle) return [];
    return state.contacts.filter((entry) => entry.name.toLowerCase().includes(needle) || (entry.shopName ?? "").toLowerCase().includes(needle));
  }, [state, query]);

  if (state.kind === "unsupported") {
    // The web build has no address book to read; say so where the search would be.
    return (
      <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
        <Txt v="caption" color="ink-muted">{t("contacts.webOnly")}</Txt>
      </View>
    );
  }

  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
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
          <View style={{ marginTop: 8 }}>
            <Button label={t("contacts.allow")} onPress={run} />
          </View>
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
        <View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <Icon name="search" size={18} color="ink-muted" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("contacts.searchPh")}
              placeholderTextColor={colors["ink-subtle"]}
              accessibilityLabel={t("contacts.searchPh")}
              style={{ flex: 1, minWidth: 0, height: 44, color: colors.ink, fontSize: 15, textAlign: "auto" }}
            />
            {query ? (
              <Pressable onPress={() => setQuery("")} accessibilityRole="button" accessibilityLabel={t("common.clear")} hitSlop={8}>
                <Icon name="x" size={16} color="ink-muted" />
              </Pressable>
            ) : null}
          </View>

          {query.trim() && results.length === 0 ? (
            <Txt v="caption" color="ink-muted" style={{ paddingTop: 8 }}>{t("contacts.searchNone")}</Txt>
          ) : null}

          {results.length ? (
            <View style={{ marginTop: 8, borderRadius: radius.lg, backgroundColor: colors.surface, overflow: "hidden" }}>
              {results.map((entry, index) => (
                <Pressable
                  key={entry.userId}
                  accessibilityRole="button"
                  accessibilityLabel={entry.name}
                  onPress={() => push({ pathname: "/chat/new", params: { userId: entry.userId, name: entry.name } })}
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
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
