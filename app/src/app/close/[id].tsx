import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { back } from "../../lib/nav";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/client";
import { market } from "../../api/endpoints";
import type { ClosePost } from "../../api/types";
import { money } from "../../lib/format";
import { colors, radius, shadow } from "../../theme";
import { Button, PhoneThumb, Segmented, StateView } from "../../ui/kit";
import { Stepper } from "../../ui/Stepper";
import { Txt } from "../../ui/Txt";

type Buyer = "merchant" | "app_merchant" | "outside" | null;

/**
 * Screen 23 · Close the deal (a sheet). From a private chat it passes the other merchant
 * (?chatWith=<userId>&name=…) so "this chat" can be the buyer.
 */
export default function ClosePostSheet() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { id, chatWith, name } = useLocalSearchParams<{ id: string; chatWith?: string; name?: string }>();
  const q = useQuery({ queryKey: ["market", "post", id], queryFn: () => market.get(id) });
  const post = q.data?.post;

  const [result, setResult] = useState<"sold" | "not_sold">("sold");
  const [units, setUnits] = useState<number | null>(null);
  const [buyer, setBuyer] = useState<Buyer>(chatWith ? "merchant" : null);
  const [error, setError] = useState<string | null>(null);

  const close = useMutation({
    mutationFn: () => {
      const body: ClosePost = { result };
      if (result === "sold") {
        body.units = units ?? post!.quantity;
        if (buyer) body.buyerKind = buyer;
        if (buyer === "merchant" && chatWith) body.buyerMerchantId = chatWith;
      }
      return market.close(id, body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["market"] });
      qc.invalidateQueries({ queryKey: ["chats"] });
      back();
    },
    onError: (e) => setError(e instanceof ApiError && e.status === 0 ? t("common.network") : (e as Error).message),
  });

  const buyers: { v: Buyer; label: string; sub?: string }[] = [
    ...(chatWith ? [{ v: "merchant" as const, label: name || t("market.merchant"), sub: t("close.thisChat") }] : []),
    { v: "app_merchant", label: t("close.appMerchant") },
    { v: "outside", label: t("close.outside") },
  ];

  return (
    <View style={{ flex: 1, justifyContent: "flex-end" }}>
      <Pressable style={{ ...StyleFill, backgroundColor: colors.scrim }} onPress={() => back()} />
      <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: 16, paddingBottom: insets.bottom + 16, gap: 10, ...shadow.sheet }}>
        <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: colors["border-strong"] }} />
        <Txt v="title" align="center">{t("close.title")}</Txt>
        {!post ? (
          <StateView kind={q.isError ? "error" : "loading"} onRetry={() => q.refetch()} />
        ) : (
          <>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: colors["surface-page"], borderRadius: radius.md, padding: 8 }}>
              <PhoneThumb colour={post.colour} size={44} />
              <View style={{ flex: 1 }}>
                <Txt v="label" weight={600} ltr>{`${post.brand} ${post.model}`}</Txt>
                <Txt v="caption" color="ink-muted">{t("market.pcs", { n: post.quantity })} · {money(post.price)} {t("common.currency")} {t("market.each")}</Txt>
              </View>
            </View>

            <Txt v="label" weight={600} style={{ marginTop: 4 }}>{t("close.what")}</Txt>
            <Segmented value={result} onChange={setResult} options={[{ value: "sold", label: t("close.sold") }, { value: "not_sold", label: t("close.notSold") }]} />

            {result === "sold" ? (
              <>
                <Txt v="label" weight={600} style={{ marginTop: 4 }}>{t("close.howMany")}</Txt>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Stepper value={units ?? post.quantity} onChange={setUnits} max={post.quantity} />
                  <Txt v="body-sm" color="ink-muted">{t("close.of", { n: post.quantity })}</Txt>
                </View>
                <Txt v="caption" color="ink-muted">{t("close.partialHint")}</Txt>

                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
                  <Txt v="label" weight={600}>{t("close.toWhom")}</Txt>
                  <Txt v="caption" color="ink-muted">{t("common.optional")}</Txt>
                </View>
                <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.md }}>
                  {buyers.map((b, i) => {
                    const on = buyer === b.v;
                    return (
                      <Pressable key={b.v} onPress={() => setBuyer(on ? null : b.v)} style={{ flexDirection: "row", alignItems: "center", gap: 12, height: 48, paddingHorizontal: 12, borderBottomWidth: i < buyers.length - 1 ? 1 : 0, borderBottomColor: colors.border }}>
                        <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.primary : colors["border-strong"], alignItems: "center", justifyContent: "center" }}>
                          {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} /> : null}
                        </View>
                        <Txt v="body" style={{ flex: 1 }}>{b.label}{b.sub ? <Txt v="caption" color="ink-muted">{` · ${b.sub}`}</Txt> : null}</Txt>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}
            {error ? <Txt v="body-sm" color="danger">{error}</Txt> : null}
            <View style={{ marginTop: 6 }}>
              <Button label={t("close.cta")} loading={close.isPending} onPress={() => close.mutate()} full />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const StyleFill = { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 } as const;
