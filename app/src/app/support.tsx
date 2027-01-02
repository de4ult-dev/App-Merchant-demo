import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { FlatList, View } from "react-native";
import { useTranslation } from "react-i18next";

import { support } from "../api/endpoints";
import type { SupportMessage } from "../api/types";
import { Bubble, DayDivider } from "../features/chat/Bubble";
import { ChatHeader } from "../features/chat/ChatHeader";
import { Composer } from "../features/chat/ui";
import { ThreadPage } from "../features/chat/ThreadPage";
import { dateDMY, isToday, isYesterday } from "../lib/format";
import { useAuth } from "../state/auth";
import { dark } from "../theme/dark";
import { Icon } from "../ui/Icon";
import { StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";

type Thread = { count: number; messages: SupportMessage[] };

/** The merchant's in-app thread with the platform team. */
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
  const dayOf = (iso: string) => (isToday(iso) ? t("common.today") : isYesterday(iso) ? t("common.yesterday") : dateDMY(iso));

  return (
    <ThreadPage>
      <ChatHeader avatar={<TeamAvatar />} title={t("support.title")} subtitle={t("support.sub")} />
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ paddingVertical: 8, flexGrow: 1 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 32 }}>
                <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: dark.card, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="chat" size={28} tint={dark.link} />
                </View>
                <Txt v="body" style={{ color: dark.muted }} align="center">{t("support.empty")}</Txt>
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
                  first={newDay || prev?.from !== item.from}
                  showName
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
    </ThreadPage>
  );
}

/** The platform team's picture in the header. */
function TeamAvatar() {
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: dark.actionSoft, alignItems: "center", justifyContent: "center" }}>
      <Icon name="help" size={21} tint={dark.action} />
    </View>
  );
}
