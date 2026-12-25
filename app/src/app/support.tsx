import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";
import { useTranslation } from "react-i18next";

import { support } from "../api/endpoints";
import type { SupportMessage } from "../api/types";
import { Bubble, Composer, DayDivider } from "../features/chat/ui";
import { isToday, isYesterday } from "../lib/format";
import { useAuth } from "../state/auth";
import { v2 } from "../theme/v2";
import { Icon } from "../ui/Icon";
import { Screen, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";
import { NavyHeader } from "../ui/v2";

type Thread = { count: number; messages: SupportMessage[] };

/** "Message us in the app" from screen 30: the merchant's thread with the platform team. */
export default function Support() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const list = useRef<FlatList<SupportMessage>>(null);
  const me = useAuth((s) => s.merchant?.merchant.displayName);
  // No socket event for support replies; a reply also arrives as a notification (support_reply).
  const q = useQuery({ queryKey: ["support"], queryFn: support.thread, refetchInterval: 15_000 });

  const send = useMutation({
    mutationFn: (body: string) => support.send(body),
    onMutate: (body) => {
      const temp: SupportMessage = { id: `tmp-${Date.now()}`, from: "merchant", body, createdAt: new Date().toISOString() };
      qc.setQueryData<Thread>(["support"], (d) => ({ count: (d?.count ?? 0) + 1, messages: [...(d?.messages ?? []), temp] }));
      return { temp };
    },
    onError: (_e, _b, ctx) => {
      qc.setQueryData<Thread>(["support"], (d) => (d ? { ...d, messages: d.messages.filter((m) => m.id !== ctx?.temp.id) } : d));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["support"] }),
  });

  const messages = q.data?.messages ?? [];
  const dayOf = (iso: string) => (isToday(iso) ? t("common.today") : isYesterday(iso) ? t("common.yesterday") : new Date(iso).toLocaleDateString());

  return (
    <Screen top={false} bg="surface-chat">
      {/* V2: the team's thread wears the room's navy header, so it reads as a chat, not a form. */}
      <NavyHeader back title={t("support.title")} sub={t("support.sub")} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 12, gap: 4, flexGrow: 1 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 32 }}>
                <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: v2.color.primarySoft, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="chat" size={28} tint={v2.color.primary} />
                </View>
                <Txt v="body" color="ink-muted" align="center">{t("support.empty")}</Txt>
              </View>
            )
          }
          renderItem={({ item, index }) => {
            const prev = messages[index - 1];
            const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(item.createdAt).toDateString();
            const mine = item.from === "merchant";
            return (
              <>
                {newDay ? <DayDivider label={dayOf(item.createdAt)} /> : null}
                <Bubble
                  mine={mine}
                  senderName={mine ? me : t("support.team")}
                  senderId={mine ? "me" : "platform"}
                  showName={!mine && prev?.from !== "platform"}
                  body={item.body}
                  attachments={[]}
                  at={item.createdAt}
                  pending={item.id.startsWith("tmp-")}
                />
              </>
            );
          }}
        />
        <Composer placeholder={t("support.ph")} onSend={(text) => send.mutate(text)} />
      </KeyboardAvoidingView>
    </Screen>
  );
}
