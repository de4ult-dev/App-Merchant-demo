import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { push } from "../lib/nav";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { following } from "../api/endpoints";
import { useBrands } from "../api/hooks";
import type { FollowedModel, Following as FollowingData } from "../api/types";
import { modelName, money } from "../lib/format";
import { useLang } from "../state/settings";
import { colors } from "../theme";
import { Icon } from "../ui/Icon";
import { Button, Card, PhoneThumb, PriceChange, Screen, SectionHeader, StateView, AppBar } from "../ui/kit";
import { Sheet, SheetOption } from "../ui/Sheet";
import { Txt } from "../ui/Txt";
import { v2 } from "../theme/v2";
import { Chip, useBottomSpace } from "../ui/layout";

type Brand = FollowingData["brands"][number];
type Pick = { kind: "model"; row: FollowedModel } | { kind: "brand"; row: Brand } | { kind: "add" } | null;

/** The alert level of a followed phone, as one value for the pill and the sheet. */
function levelOf(m: FollowedModel): "off" | "any" | "500" | "1000" {
  if (!m.notify || m.paused) return "off";
  if (!m.alertThreshold) return "any";
  return m.alertThreshold >= 1000 ? "1000" : "500";
}

/** Following: whole brands and single phones, each with its own alert setting. */
export default function FollowingScreen() {
  const bottom = useBottomSpace();
  const { t } = useTranslation();
  const lang = useLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["following"], queryFn: following.list });
  const brands = useBrands();
  const [pick, setPick] = useState<Pick>(null);
  // The add sheet is a two-step flow: pick phone or brand first, then pick which one.
  const [addStep, setAddStep] = useState<"menu" | "brand">("menu");
  const openAdd = () => {
    setAddStep("menu");
    setPick({ kind: "add" });
  };
  useFocusEffect(
    useCallback(() => {
      q.refetch();
    }, [q.refetch]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  const change = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["following"] });
      qc.invalidateQueries({ queryKey: ["merchant", "counters"] });
    },
  });
  const run = (fn: () => Promise<unknown>) => {
    setPick(null);
    change.mutate(fn);
  };

  const d = q.data;
  const levelLabel = (l: ReturnType<typeof levelOf>) =>
    l === "off" ? t("following.off") : l === "any" ? t("following.any") : t("following.over", { n: money(Number(l)) });
  const followedBrands = new Set(d?.brands.map((b) => b.brand));

  return (
    <Screen>
      <AppBar
        title={t("following.title")}
        sub={d ? t("following.sub", { b: d.counts.brands, m: d.counts.models }) : undefined}
        right={<View style={{ paddingHorizontal: 8 }}><Button kind="secondary" size="sm" icon="plus" label={t("following.follow")} onPress={openAdd} /></View>}
      />
      {q.isLoading ? <StateView kind="loading" /> : null}
      {q.isError ? <StateView kind="error" body={t("common.network")} onRetry={() => q.refetch()} /> : null}
      {d ? (
        <ScrollView contentContainerStyle={{ paddingBottom: bottom }}>
          <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingVertical: 12 }}>
            <Icon name="bell" size={18} color="ink-muted" />
            <Txt v="caption" color="ink-muted" style={{ flex: 1 }}>{t("following.note")}</Txt>
          </View>
          {!d.brands.length && !d.models.length ? (
            <StateView kind="empty" title={t("following.none")} body={t("following.noneSub")} />
          ) : null}

          {d.brands.length ? (
            <>
              <SectionHeader title={t("following.brands")} />
              <Card style={{ marginHorizontal: 16 }}>
                {d.brands.map((b, i) => (
                  <View key={b.brand} style={{ flexDirection: "row", gap: 12, padding: 14, borderBottomWidth: i === d.brands.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
                    <View style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: colors.ink, alignItems: "center", justifyContent: "center" }}>
                      <Txt v="title" color="surface-page" ltr>{b.brand.slice(0, 2)}</Txt>
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Txt v="label" weight={700}>{t("following.all", { b: b.brand })}</Txt>
                      <Txt v="caption" color="ink-muted">{t("following.brandMeta", { n: b.modelCount, c: b.changedToday })}</Txt>
                      <AlertPill label={b.notify ? t("following.any") : t("following.off")} off={!b.notify} onPress={() => setPick({ kind: "brand", row: b })} />
                    </View>
                  </View>
                ))}
              </Card>
            </>
          ) : null}

          {d.models.length ? (
            <>
              <SectionHeader title={t("following.phones")} />
              <Card style={{ marginHorizontal: 16 }}>
                {d.models.map((m, i) => {
                  const l = levelOf(m);
                  return (
                    <Pressable
                      key={m.phoneModel.id}
                      onPress={() => push({ pathname: "/phone/[id]", params: { id: m.phoneModel.id } })}
                      style={{ flexDirection: "row", gap: 12, padding: 14, borderBottomWidth: i === d.models.length - 1 ? 0 : 1, borderBottomColor: colors.border }}
                    >
                      <PhoneThumb />
                      <View style={{ flex: 1, gap: 4 }}>
                        <Txt v="label" weight={700} ltr numberOfLines={2}>{modelName(m.phoneModel.brand, m.phoneModel.model)}</Txt>
                        <AlertPill label={levelLabel(l)} off={l === "off"} onPress={() => setPick({ kind: "model", row: m })} />
                      </View>
                      <View style={{ alignItems: "flex-end", gap: 4 }}>
                        {m.currentPrice == null ? (
                          // No price for this model yet: say so, never leave a bare dash.
                          <Txt v="caption" color="ink-muted">{t("prices.noPrice")}</Txt>
                        ) : (
                          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
                            <Txt v="price-row" ltr>{money(m.currentPrice)}</Txt>
                            <Txt v="caption" color="ink-muted">{lang === "ar" ? "ج.م" : "EGP"}</Txt>
                          </View>
                        )}
                        <PriceChange delta={m.todayDelta} size="sm" />
                      </View>
                    </Pressable>
                  );
                })}
              </Card>
            </>
          ) : null}
        </ScrollView>
      ) : null}

      <Sheet open={pick?.kind === "model"} onClose={() => setPick(null)} title={pick?.kind === "model" ? t("following.alertFor", { name: modelName(pick.row.phoneModel.brand, pick.row.phoneModel.model) }) : ""}>
        {pick?.kind === "model" ? (
          <>
            {(["any", "500", "1000", "off"] as const).map((l) => (
              <SheetOption
                key={l}
                label={levelLabel(l)}
                selected={levelOf(pick.row) === l}
                onPress={() => {
                  const id = pick.row.phoneModel.id;
                  run(() => following.followModel(id, l === "off" ? { notify: false } : { notify: true, paused: false, alertThreshold: l === "any" ? 0 : Number(l) }));
                }}
              />
            ))}
            <SheetOption icon="x" danger label={t("following.unfollow")} onPress={() => { const id = pick.row.phoneModel.id; run(() => following.unfollowModel(id)); }} />
          </>
        ) : null}
      </Sheet>

      <Sheet open={pick?.kind === "brand"} onClose={() => setPick(null)} title={pick?.kind === "brand" ? t("following.alertFor", { name: t("following.all", { b: pick.row.brand }) }) : ""}>
        {pick?.kind === "brand" ? (
          <>
            <SheetOption label={t("following.on")} selected={pick.row.notify} onPress={() => { const b = pick.row.brand; run(() => following.followBrand(b, { notify: true })); }} />
            <SheetOption label={t("following.off")} selected={!pick.row.notify} onPress={() => { const b = pick.row.brand; run(() => following.followBrand(b, { notify: false })); }} />
            <SheetOption icon="x" danger label={t("following.unfollow")} onPress={() => { const b = pick.row.brand; run(() => following.unfollowBrand(b)); }} />
          </>
        ) : null}
      </Sheet>

      <Sheet
        open={pick?.kind === "add"}
        onClose={() => { setPick(null); setAddStep("menu"); }}
        title={addStep === "brand" ? t("following.pickBrand") : t("following.pickTitle")}
      >
        {addStep === "menu" ? (
          <>
            {/* Step one is two choices and nothing else: which kind of thing to follow. */}
            <SheetOption icon="mobile" label={t("following.pickPhone")} onPress={() => { setPick(null); push({ pathname: "/search", params: { pick: "follow" } }); }} />
            <SheetOption icon="store" label={t("following.pickBrand")} onPress={() => setAddStep("brand")} />
          </>
        ) : (
          <>
            {/* Step two: back to the two choices, then the brand itself. */}
            <SheetOption icon="back" label={t("common.back")} onPress={() => setAddStep("menu")} />
            <View style={{ paddingHorizontal: 20, paddingTop: 4 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingBottom: 16 }}>
                {(brands.data ?? []).map((b) => (
                  <Chip key={b} label={b} on={followedBrands.has(b)} onPress={() => (followedBrands.has(b) ? setPick(null) : run(() => following.followBrand(b, { notify: true })))} />
                ))}
              </View>
            </View>
          </>
        )}
      </Sheet>
    </Screen>
  );
}

function AlertPill({ label, off, onPress }: { label: string; off?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, height: 30, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: off ? v2.color.border : v2.color.primary, backgroundColor: off ? "transparent" : v2.color.primarySoft }}>
      <Icon name={off ? "bell-off" : "bell"} size={16} color={off ? "ink-muted" : "primary"} />
      <Txt v="caption" weight={600} color={off ? "ink-muted" : "primary"}>{label}</Txt>
      <Icon name="chevron-down" size={14} color={off ? "ink-muted" : "primary"} />
    </Pressable>
  );
}
