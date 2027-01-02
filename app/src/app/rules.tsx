import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { back } from "../lib/nav";
import { ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { legal } from "../api/endpoints";
import { shadow } from "../theme";
import { v2 } from "../theme/v2";
import { Icon } from "../ui/Icon";
import { Button, Screen } from "../ui/kit";
import { Txt } from "../ui/Txt";
import { Group, Line, ScreenHeader, useBottomSpace } from "../ui/layout";

/** Market rules. Must be accepted once before writing in the market. */
export default function Rules() {
  const bottom = useBottomSpace(16);
  const { t } = useTranslation();
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ["legal", "market-rules"], queryFn: legal.marketRules });
  const accept = useMutation({
    mutationFn: legal.acceptMarketRules,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["legal", "market-rules"] });
      back();
    },
  });
  const accepted = status.data?.accepted;
  const ok = ["ok1", "ok2", "ok3"];
  const no = ["no1", "no2", "no3", "no4", "no5"];
  return (
    <Screen top={false} bg="surface-page">
      {/* No way back until they are accepted: the room is behind this screen. */}
      <ScreenHeader back={!!accepted} title={t("rules.title")} sub={t("rules.intro")} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <Group title={t("rules.allowed")}>
          {ok.map((k, i) => <Rule key={k} ok first={i === 0} text={t(`rules.${k}`)} />)}
        </Group>
        <Group title={t("rules.notAllowed")}>
          {no.map((k, i) => <Rule key={k} first={i === 0} text={t(`rules.${k}`)} />)}
        </Group>
        <Group title={t("rules.penalties")} style={{ marginBottom: 4 }}>
          {/* The three steps read as a ladder: the last one, the ban, is the only red one. */}
          {["p1", "p2", "p3"].map((k, i) => (
            <Line key={k} gap={12} style={{ paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: v2.color.border }}>
              <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: i === 2 ? v2.color.dangerSoft : v2.color.sunken, alignItems: "center", justifyContent: "center" }}>
                <Txt v="label" weight={700} ltr style={{ color: i === 2 ? v2.color.danger : v2.color.ink }}>{String(i + 1)}</Txt>
              </View>
              <Txt v="body-sm" weight={500} style={{ flex: 1, color: i === 2 ? v2.color.danger : v2.color.ink }}>{t(`rules.${k}`)}</Txt>
            </Line>
          ))}
        </Group>
      </ScrollView>
      <View style={{ padding: 16, paddingBottom: bottom, backgroundColor: v2.color.card, ...shadow.sheet }}>
        <Button label={accepted ? t("common.back") : t("rules.accept")} loading={accept.isPending} onPress={() => (accepted ? back() : accept.mutate())} full />
      </View>
    </Screen>
  );
}

function Rule({ ok, text, first }: { ok?: boolean; text: string; first?: boolean }) {
  return (
    <Line gap={12} style={{ paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: v2.color.border }}>
      <View style={{ width: 26, height: 26, borderRadius: 9, backgroundColor: ok ? v2.color.downSoft : v2.color.dangerSoft, alignItems: "center", justifyContent: "center" }}>
        <Icon name={ok ? "check" : "x"} size={15} tint={ok ? v2.color.down : v2.color.danger} strokeWidth={2.5} />
      </View>
      <Txt v="body-sm" style={{ flex: 1, color: v2.color.ink }}>{text}</Txt>
    </Line>
  );
}
