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
import { useIsRTL } from "../../state/settings";
import { v2 } from "../../theme/v2";
import { Icon } from "../../ui/Icon";
import { Button, StateView } from "../../ui/kit";
import { Line, PricePill } from "../../ui/v2";
import { Stepper } from "../../ui/Stepper";
import { Txt } from "../../ui/Txt";

type Buyer = "merchant" | "app_merchant" | "outside" | null;

/**
 * Screen 21 · Close the offer (a sheet), V2. The «اتباع» button on a chat's offer strip opens it too. From a private chat it passes the other merchant
 * (?chatWith=<userId>&name=…) so "this chat" can be the buyer.
 */
export default function ClosePostSheet() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const rtl = useIsRTL();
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

  const choice = (v: "sold" | "not_sold", label: string) => {
    const on = result === v;
    const good = v === "sold";
    return (
      <Pressable onPress={() => setResult(v)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flex: 1, height: 54, borderRadius: 14, borderWidth: on ? 2 : 1.5, borderColor: on ? (good ? v2.color.downInk : v2.color.primary) : v2.color.border, backgroundColor: on ? (good ? v2.color.downSoft : v2.color.primarySoft) : v2.color.card, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}>
        {on && good ? <Icon name="check" size={18} tint={v2.color.downInk} /> : null}
        <Txt v="label" weight={600} style={{ color: on ? (good ? v2.color.downInk : v2.color.primary) : v2.color.ink }}>{label}</Txt>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, justifyContent: "flex-end", direction: rtl ? "rtl" : "ltr" }}>
      <Pressable style={{ ...StyleFill, backgroundColor: "rgba(15,27,45,0.45)" }} onPress={() => back()} />
      <View style={{ backgroundColor: v2.color.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20, paddingTop: 8, paddingBottom: insets.bottom + 16, gap: 14 }}>
        <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: v2.color.border }} />
        <Line>
          <Txt v="title" weight={700} style={{ flex: 1, fontSize: 20, lineHeight: 28 }}>{t("close.title")}</Txt>
          <Pressable onPress={() => back()} accessibilityLabel={t("common.closeSheet")} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: v2.color.sunken, alignItems: "center", justifyContent: "center" }}>
            <Icon name="x" size={20} tint={v2.color.ink} />
          </Pressable>
        </Line>
        {!post ? (
          <StateView kind={q.isError ? "error" : "loading"} onRetry={() => q.refetch()} />
        ) : (
          <>
            <Line gap={10} style={{ borderWidth: 1, borderColor: v2.color.border, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 }}>
              <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
                <Txt v="label" weight={600} ltr numberOfLines={1}>{`${post.brand} ${post.model}`}</Txt>
                <Txt v="caption" style={{ color: v2.color.muted }}>{t("market.pcs", { n: post.quantity })}</Txt>
              </View>
              <PricePill value={post.price} />
            </Line>

            <View style={{ gap: 8 }}>
              <Txt v="label" weight={500} style={{ color: v2.color.muted }}>{t("close.what")}</Txt>
              <Line gap={10}>{choice("sold", t("close.sold"))}{choice("not_sold", t("close.notSold"))}</Line>
            </View>

            {result === "sold" ? (
              <>
                <View style={{ gap: 8 }}>
                  <Txt v="label" weight={500} style={{ color: v2.color.muted }}>{t("close.howMany")}</Txt>
                  <Line gap={12}>
                    <Stepper value={units ?? post.quantity} onChange={setUnits} max={post.quantity} />
                    <Txt v="body-sm" style={{ color: v2.color.muted }}>{t("close.of", { n: post.quantity })}</Txt>
                  </Line>
                  <Txt v="caption" style={{ color: v2.color.muted }}>{t("close.partialHint")}</Txt>
                </View>

                <View style={{ gap: 8 }}>
                  <Line>
                    <Txt v="label" weight={500} style={{ flex: 1, color: v2.color.muted }}>{t("close.toWhom")}</Txt>
                    <Txt v="caption" style={{ color: v2.color.subtle }}>{t("common.optional")}</Txt>
                  </Line>
                  {buyers.map((b) => {
                    const on = buyer === b.v;
                    return (
                      <Pressable key={b.v} onPress={() => setBuyer(on ? null : b.v)} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                        <Line gap={12} style={{ minHeight: 54, paddingHorizontal: 14, borderRadius: 14, borderWidth: on ? 2 : 1.5, borderColor: on ? v2.color.primary : v2.color.border, backgroundColor: on ? v2.color.primarySoft : v2.color.card }}>
                          <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? v2.color.primary : v2.color.borderStrong, alignItems: "center", justifyContent: "center" }}>
                            {on ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: v2.color.primary }} /> : null}
                          </View>
                          <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
                            <Txt v="body">{b.label}</Txt>
                            {b.sub ? <Txt v="caption" style={{ color: v2.color.muted }}>{b.sub}</Txt> : null}
                          </View>
                        </Line>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}
            {error ? <Txt v="body-sm" color="danger">{error}</Txt> : null}
            <Button label={t("close.cta")} loading={close.isPending} onPress={() => close.mutate()} full />
          </>
        )}
      </View>
    </View>
  );
}

const StyleFill = { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 } as const;
