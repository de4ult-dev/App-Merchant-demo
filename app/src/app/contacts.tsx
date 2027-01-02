import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, AppState, FlatList, Pressable, RefreshControl, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";

import { push } from "../lib/nav";
import { colors, radius } from "../theme";
import { AppBar, Button, Screen, StateView } from "../ui/kit";
import { Icon } from "../ui/Icon";
import { useBottomSpace } from "../ui/layout";
import { Txt } from "../ui/Txt";
import { askPermission, contactsSupported, permissionGranted, syncContacts } from "../features/contacts/sync";
import { ContactEntry, loadContactMap, matchedContacts, syncedRecently } from "../features/contacts/store";

type State =
  | { kind: "unsupported" | "loading" | "ask" | "denied" | "syncing" }
  | { kind: "ready"; contacts: ContactEntry[] }
  | { kind: "error"; message: string };

/**
 * Address-book contacts who use the app, with search. Tapping one opens a draft thread; no chat
 * is created until a message is sent.
 */
export default function ContactsScreen() {
  const bottom = useBottomSpace();
  const { t } = useTranslation();
  const [state, setState] = useState<State>({ kind: contactsSupported ? "loading" : "unsupported" });
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");

  /** The saved list stays on screen while the new one is made, and if making it fails. */
  const sync = useCallback(async (quiet: boolean) => {
    const before = matchedContacts();
    setState(before.length ? { kind: "ready", contacts: before } : { kind: "syncing" });
    try {
      setState({ kind: "ready", contacts: await syncContacts() });
    } catch (error: any) {
      const message = error?.message ?? t("contacts.failed");
      if (!before.length) setState({ kind: "error", message });
      else if (!quiet) Alert.alert(t("contacts.title"), message);
    }
  }, [t]);

  const allow = useCallback(async () => {
    if (await askPermission()) await sync(false);
    else setState({ kind: "denied" });
  }, [sync]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await sync(false);
    setRefreshing(false);
  }, [sync]);

  useEffect(() => {
    if (!contactsSupported) return;
    void (async () => {
      await loadContactMap();
      if (!(await permissionGranted())) setState({ kind: "ask" });
      else if (syncedRecently()) setState({ kind: "ready", contacts: matchedContacts() });
      else await sync(true);
    })();
  }, [sync]);

  // Back from the phone's settings, where he may have just allowed it.
  useEffect(() => {
    if (state.kind !== "denied") return;
    const back = AppState.addEventListener("change", (next) => {
      if (next === "active") void permissionGranted().then((ok) => { if (ok) void sync(true); });
    });
    return () => back.remove();
  }, [state.kind, sync]);

  const list = useMemo(() => {
    if (state.kind !== "ready") return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return state.contacts;
    return state.contacts.filter((entry) => entry.name.toLowerCase().includes(needle) || (entry.shopName ?? "").toLowerCase().includes(needle));
  }, [state, query]);

  return (
    <Screen>
      <AppBar title={t("contacts.title")} />
      {state.kind === "unsupported" ? (
        <View style={{ padding: 16 }}>
          <Txt v="caption" color="ink-muted">{t("contacts.webOnly")}</Txt>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {state.kind === "ready" ? (
            <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors["surface-page"], borderWidth: 1, borderColor: colors.border }}>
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
            </View>
          ) : null}

          {state.kind === "ask" ? (
            <View style={{ padding: 16 }}>
              <Pressable onPress={allow} accessibilityRole="button" accessibilityLabel={t("contacts.allow")}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors["surface-page"], borderWidth: 1, borderColor: colors.border }}>
                  <Icon name="user" size={20} color="primary" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt v="label" weight={600}>{t("contacts.allow")}</Txt>
                    <Txt v="caption" color="ink-muted">{t("contacts.allowBody")}</Txt>
                  </View>
                </View>
              </Pressable>
            </View>
          ) : null}

          {state.kind === "denied" ? (
            <View style={{ padding: 16 }}>
              <View style={{ padding: 14, borderRadius: radius.lg, backgroundColor: colors["surface-page"] }}>
                <Txt v="label" weight={600}>{t("contacts.denied")}</Txt>
                <Txt v="caption" color="ink-muted" style={{ marginTop: 2 }}>{t("contacts.deniedBody")}</Txt>
                <View style={{ marginTop: 10 }}>
                  <Button label={t("contacts.allow")} onPress={allow} />
                </View>
              </View>
            </View>
          ) : null}

          {state.kind === "syncing" ? (
            <View style={{ padding: 16 }}>
              <Txt v="caption" color="ink-muted">{t("contacts.syncing")}</Txt>
            </View>
          ) : null}

          {state.kind === "error" ? (
            <View style={{ padding: 16, gap: 8 }}>
              <Txt v="caption" color="ink-muted">{state.message}</Txt>
              <Button label={t("common.retry")} onPress={() => void sync(false)} />
            </View>
          ) : null}

          {state.kind === "ready" ? (
            <FlatList
              data={list}
              keyExtractor={(entry) => entry.userId}
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom }}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
              ListEmptyComponent={
                query.trim() ? (
                  <View style={{ paddingTop: 32 }}>
                    <Txt v="body-sm" color="ink-muted" align="center">{t("contacts.searchNone")}</Txt>
                  </View>
                ) : (
                  <StateView kind="empty" title={t("contacts.none")} body={t("contacts.noneBody")} />
                )
              }
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={item.name}
                  onPress={() => push({ pathname: "/chat/new", params: { userId: item.userId, name: item.name } })}
                  style={{ padding: 14, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.lg, backgroundColor: colors["surface-page"], marginBottom: 8 }}
                >
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors["primary-soft"], alignItems: "center", justifyContent: "center" }}>
                    <Txt v="label" weight={700} color="primary">{item.name.slice(0, 1)}</Txt>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt v="label" weight={600} numberOfLines={1}>{item.name}</Txt>
                    {item.shopName ? <Txt v="caption" color="ink-muted" numberOfLines={1}>{item.shopName}</Txt> : null}
                  </View>
                  <Icon name="chat" size={18} color="ink-muted" />
                </Pressable>
              )}
            />
          ) : null}
        </View>
      )}
    </Screen>
  );
}
