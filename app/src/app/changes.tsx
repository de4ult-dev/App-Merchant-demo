import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { push } from "../lib/nav";
import { useState } from "react";
import { RefreshControl, View } from "react-native";
import { useTranslation } from "react-i18next";

import { ApiError } from "../api/client";
import { prices } from "../api/endpoints";
import type { PhoneModel } from "../api/types";
import { clock, ltr, money } from "../lib/format";
import { colors, radius } from "../theme";
import { AppBar, Card, PriceRow, Screen, SectionHeader, Segmented, StateView } from "../ui/kit";
import { Txt } from "../ui/Txt";

type Dir = "all" | "up" | "down";

/** A real network failure says so; anything else shows what the server said. */
function errorText(error: unknown, network: string) {
  if (!error || (error instanceof ApiError && error.status === 0)) return network;
  return (error as Error).message || network;
}

/** Screen 18 · Changed today, biggest move first. Opens on the tile tapped on 01. */
export default function Changes() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ direction?: Dir }>();
  const [dir, setDir] = useState<Dir>(params.direction ?? "all");
  const q = useQuery({ queryKey: ["prices", "changes", dir], queryFn: () => prices.changes({ direction: dir, limit: 50 }) });
  const d = q.data;
  const rows = d?.changes ?? [];

  return (
    <Screen bg="surface-page">
      <AppBar title={t("changes.title")} sub={d ? t("changes.sub", { n: d.changed }) : undefined} />
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 16, paddingBottom: 12 }}>
        <Segmented<Dir>
          value={dir}
          onChange={setDir}
          options={[
            { value: "all", label: t("prices.all"), count: d?.changed },
            { value: "up", label: t("prices.up"), count: d?.up },
            { value: "down", label: t("prices.down"), count: d?.down },
          ]}
        />
      </View>
      <FlashList
        data={rows}
        keyExtractor={(c) => c.phoneModel.id}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}
        ListHeaderComponent={rows.length ? <SectionHeader title={t("changes.biggest")} end={<Txt v="caption" color="ink-muted">{`${rows.length} ${t("prices.models")}`}</Txt>} /> : null}
        ListEmptyComponent={q.isLoading ? <StateView kind="loading" /> : q.isError ? <StateView kind="error" body={errorText(q.error, t("common.network"))} onRetry={() => q.refetch()} /> : <StateView kind="empty" title={t("changes.none")} />}
        renderItem={({ item, index }) => {
          const m = item.phoneModel as Partial<PhoneModel> & { id: string };
          const first = index === 0;
          const last = index === rows.length - 1;
          return (
            <View style={{ marginHorizontal: 16 }}>
              <Card style={{ borderRadius: 0, borderTopLeftRadius: first ? radius.lg : 0, borderTopRightRadius: first ? radius.lg : 0, borderBottomLeftRadius: last ? radius.lg : 0, borderBottomRightRadius: last ? radius.lg : 0 }}>
                <PriceRow
                  model={`${m.brand ?? ""} ${m.model ?? ""}`.trim()}
                  meta={m.specs?.storageOptionsGb?.length ? ltr(`${m.specs.storageOptionsGb.join(" / ")} GB`) : undefined}
                  price={item.currentPrice}
                  delta={item.delta}
                  colour={m.colours?.[0]}
                  last={last}
                  extra={<Txt v="caption" color="ink-muted">{t("changes.was", { p: money(item.openPrice), t: clock(item.changedAt) })}</Txt>}
                  onPress={() => push({ pathname: "/phone/[id]", params: { id: m.id } })}
                />
              </Card>
            </View>
          );
        }}
        contentContainerStyle={{ paddingBottom: 24 }}
      />
    </Screen>
  );
}
