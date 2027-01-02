import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { push } from "../../lib/nav";
import { ScrollView, Share, View } from "react-native";
import { useTranslation } from "react-i18next";

import { news, saved } from "../../api/endpoints";
import { useSavedIds, useTodayDeltas } from "../../api/hooks";
import { CategoryTag, NewsCover, newsWhen, readTime } from "../../features/news/ui";
import { useLang } from "../../state/settings";
import { colors } from "../../theme";
import { AppBar, IconButton, Screen, StateView } from "../../ui/kit";
import { Txt } from "../../ui/Txt";
import { money } from "../../lib/format";
import { v2 } from "../../theme/v2";
import { Group, PricePill, Row, useBottomSpace } from "../../ui/layout";

/** Article: cover, the story, and the phones it mentions with today's lowest price. */
export default function Article() {
  const bottom = useBottomSpace();
  const { t } = useTranslation();
  const lang = useLang();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["news", "one", id], queryFn: () => news.get(id) });
  const ids = useSavedIds();
  const deltas = useTodayDeltas();
  const isSaved = !!ids.data?.announcements.includes(id);

  const toggle = useMutation({
    mutationFn: () => (isSaved ? saved.unsave("announcement", id) : saved.save("announcement", id)),
    onMutate: () => {
      qc.setQueryData<{ offers: string[]; announcements: string[] }>(["saved", "ids"], (d) =>
        d ? { ...d, announcements: isSaved ? d.announcements.filter((x) => x !== id) : [...d.announcements, id] } : d,
      );
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["saved"] });
      qc.invalidateQueries({ queryKey: ["merchant", "counters"] });
    },
  });

  const a = q.data?.announcement;
  return (
    <Screen>
      <AppBar
        right={a ? (
          <View style={{ flexDirection: "row" }}>
            <IconButton name="bookmark" label={isSaved ? t("article.unsave") : t("article.save")} color={isSaved ? "primary" : "ink"} filled={isSaved} onPress={() => toggle.mutate()} />
            <IconButton name="share" label="share" onPress={() => Share.share({ message: `${a.title}\n\n${a.body}` }).catch(() => undefined)} />
          </View>
        ) : null}
      />
      {q.isLoading ? <StateView kind="loading" /> : null}
      {q.isError ? <StateView kind="error" title={t("article.gone")} body={t("common.network")} onRetry={() => q.refetch()} /> : null}
      {a ? (
        <ScrollView contentContainerStyle={{ paddingBottom: bottom }}>
          <NewsCover item={a} height={180} />
          <View style={{ padding: 16, gap: 10 }}>
            <CategoryTag category={a.category} />
            <Txt v="title-lg">{a.title}</Txt>
            <Txt v="caption" color="ink-muted">{[t("article.team"), newsWhen(a, lang, t), readTime(a.readMinutes, t)].join(" · ")}</Txt>
            <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 4 }} />
            {a.body.split(/\n{2,}/).map((para, i) => (
              <Txt key={i} v="body" style={{ lineHeight: lang === "ar" ? 30 : 26 }}>{para.trim()}</Txt>
            ))}
          </View>
          {a.models.length ? (
            //: the phones the story is about, at today's price in the amber pill, each one a
            // tap away from its own page.
            <Group title={t("article.models")} style={{ backgroundColor: v2.color.page, paddingBottom: 16 }}>
              {a.models.map((m, i) => {
                const delta = deltas.data?.get(m.id)?.delta ?? 0;
                return (
                  <Row
                    key={m.id}
                    first={i === 0}
                    title={<Txt v="label" weight={600} ltr style={{ color: v2.color.ink }}>{[m.brand, m.model].filter(Boolean).join(" ")}</Txt>}
                    sub={delta ? <Txt v="caption" weight={600} ltr style={{ color: delta < 0 ? v2.color.down : v2.color.danger }}>{`${delta < 0 ? "↓" : "↑"} ${money(Math.abs(delta))}`}</Txt> : undefined}
                    end={m.lowestSellingPrice != null ? <PricePill value={m.lowestSellingPrice} /> : <Txt v="caption" style={{ color: v2.color.muted }}>{t("prices.unpricedToday")}</Txt>}
                    onPress={() => push({ pathname: "/phone/[id]", params: { id: m.id } })}
                  />
                );
              })}
            </Group>
          ) : null}
        </ScrollView>
      ) : null}
    </Screen>
  );
}
