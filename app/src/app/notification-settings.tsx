import * as SecureStore from "expo-secure-store";
import { push } from "../lib/nav";
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { useTranslation } from "react-i18next";

import { merchants } from "../api/endpoints";
import type { NotificationSettings } from "../api/types";
import { SoundTest } from "../features/notifications/SoundTest";
import { hourLabel } from "../lib/dates";
import { useAuth } from "../state/auth";
import { useLang } from "../state/settings";
import { colors, radius } from "../theme";
import { Icon } from "../ui/Icon";
import { AppBar, Card, Screen, SectionHeader } from "../ui/kit";
import { ToggleRow } from "../ui/Sheet";
import { useBottomSpace } from "../ui/layout";
import { Txt } from "../ui/Txt";

type S = NotificationSettings;
type Key = Exclude<keyof S, "quietHoursStart" | "quietHoursEnd" | "newOffers" | "newMessages" | "announcements">;

/** The backend's defaults (merchants/dto/merchant.dto.ts examples). */
const DEFAULTS: S = {
  prices: true, dailyDigest: true, directMessages: true, replyToMyOffer: true, offersOnMyRequest: true,
  marketOffers: true, allMarketMessages: false, mentions: true, importantNewsOnly: false, quietHoursEnabled: false, quietHoursStart: 23, quietHoursEnd: 8,
  newOffers: true, newMessages: true, announcements: true,
};

// An older server returns only some of the switches: the phone remembers the rest.
const KEY = "souq.notifSettings";
async function readLocal(): Promise<Partial<S>> {
  const raw = Platform.OS === "web" ? globalThis.localStorage?.getItem(KEY) ?? null : await SecureStore.getItemAsync(KEY);
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
function writeLocal(s: S) {
  const raw = JSON.stringify(s);
  if (Platform.OS === "web") globalThis.localStorage?.setItem(KEY, raw);
  else SecureStore.setItemAsync(KEY, raw).catch(() => undefined);
}

/** Notification settings. Every change is saved straight away. */
export default function NotificationSettingsScreen() {
  const bottom = useBottomSpace();
  const { t } = useTranslation();
  const lang = useLang();
  const server = useAuth((s) => s.merchant?.merchant.settings.notifications);
  const [s, setS] = useState<S>({ ...DEFAULTS, ...(server ?? {}) });
  const [status, setStatus] = useState<null | "saved" | "failed">(null);

  useEffect(() => {
    readLocal().then((local) => setS((cur) => ({ ...cur, ...local, ...pickServer(server) }))).catch(() => undefined);
  }, [server]);

  function save(patch: Partial<S>) {
    const prev = s;
    const next = { ...s, ...patch };
    // Keep the old fields the backend still reads in step with the new ones.
    if ("directMessages" in patch) next.newMessages = next.directMessages;
    if ("offersOnMyRequest" in patch) next.newOffers = next.offersOnMyRequest;
    setS(next);
    writeLocal(next);
    const body: Partial<S> = { ...patch };
    if ("directMessages" in patch) body.newMessages = next.newMessages;
    if ("offersOnMyRequest" in patch) body.newOffers = next.newOffers;
    merchants.settings({ notifications: body }).then(
      () => flash("saved"),
      () => {
        setS(prev);
        writeLocal(prev);
        flash("failed");
      },
    );
  }
  function flash(v: "saved" | "failed") {
    setStatus(v);
  }
  useEffect(() => {
    if (!status) return;
    const id = setTimeout(() => setStatus(null), 1800);
    return () => clearTimeout(id);
  }, [status]);
  const toggle = (k: Key) => (v: boolean) => save({ [k]: v } as Partial<S>);

  return (
    <Screen>
      <AppBar
        title={t("notifSettings.title")}
        right={status ? <Txt v="caption" weight={600} color={status === "saved" ? "success" : "danger"} style={{ paddingHorizontal: 12 }}>{t(`notifSettings.${status}`)}</Txt> : null}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: bottom }}>
        <SectionHeader title={t("soundTest.title")} />
        <SoundTest />

        <SectionHeader title={t("notifSettings.prices")} />
        <Card style={{ marginHorizontal: 16 }}>
          <ToggleRow label={t("notifSettings.followed")} sub={t("notifSettings.followedSub")} value={s.prices} onChange={toggle("prices")}>
            <Pressable onPress={() => push("/following")} hitSlop={6}><Txt v="caption" weight={700} color="primary">{t("notifSettings.manage")}</Txt></Pressable>
          </ToggleRow>
          <ToggleRow label={t("notifSettings.digest")} sub={t("notifSettings.digestSub")} value={s.dailyDigest} onChange={toggle("dailyDigest")} last />
        </Card>

        <SectionHeader title={t("notifSettings.msgs")} />
        <Card style={{ marginHorizontal: 16 }}>
          <ToggleRow label={t("notifSettings.direct")} value={s.directMessages} onChange={toggle("directMessages")} />
          <ToggleRow label={t("notifSettings.replyMine")} value={s.replyToMyOffer} onChange={toggle("replyToMyOffer")} />
          <ToggleRow label={t("notifSettings.wantsMine")} value={s.offersOnMyRequest} onChange={toggle("offersOnMyRequest")} last />
        </Card>

        <SectionHeader title={t("notifSettings.market")} />
        <Card style={{ marginHorizontal: 16 }}>
          <ToggleRow label={t("notifSettings.marketOffers")} sub={t("notifSettings.marketOffersSub")} value={s.marketOffers} onChange={toggle("marketOffers")} />
          <ToggleRow label={t("notifSettings.allMarket")} sub={t("notifSettings.allMarketSub")} value={s.allMarketMessages} onChange={toggle("allMarketMessages")} />
          <ToggleRow label={t("notifSettings.mentions")} value={s.mentions} onChange={toggle("mentions")} last />
        </Card>

        <SectionHeader title={t("notifSettings.news")} />
        <Card style={{ marginHorizontal: 16 }}>
          <ToggleRow label={t("notifSettings.important")} sub={t("notifSettings.importantSub")} value={s.importantNewsOnly} onChange={toggle("importantNewsOnly")} last />
        </Card>

        <SectionHeader title={t("notifSettings.quiet")} />
        <Card style={{ marginHorizontal: 16 }}>
          <ToggleRow
            label={t("notifSettings.quietOn")}
            sub={t("notifSettings.quietSub", { from: hourLabel(s.quietHoursStart, lang), to: hourLabel(s.quietHoursEnd, lang) })}
            value={s.quietHoursEnabled}
            onChange={toggle("quietHoursEnabled")}
            last={!s.quietHoursEnabled}
          />
          {s.quietHoursEnabled ? (
            <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 10 }}>
              <HourStepper label={t("notifSettings.from")} value={s.quietHoursStart} onChange={(h) => save({ quietHoursStart: h })} />
              <HourStepper label={t("notifSettings.to")} value={s.quietHoursEnd} onChange={(h) => save({ quietHoursEnd: h })} />
            </View>
          ) : null}
        </Card>
      </ScrollView>
    </Screen>
  );
}

/** Only the fields the server really returned win over what the phone remembers. */
function pickServer(server: Partial<S> | undefined): Partial<S> {
  if (!server) return {};
  const out: Partial<S> = {};
  for (const [k, v] of Object.entries(server)) if (typeof v === "boolean" || typeof v === "number") (out as Record<string, unknown>)[k] = v;
  return out;
}

function HourStepper({ label, value, onChange }: { label: string; value: number; onChange: (h: number) => void }) {
  const lang = useLang();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Txt v="body" style={{ flex: 1 }}>{label}</Txt>
      <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors["surface-sunken"], borderRadius: radius.md, direction: "ltr" }}>
        <Pressable onPress={() => onChange((value + 23) % 24)} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }} accessibilityLabel="-1">
          <Icon name="minus" size={18} />
        </Pressable>
        <Txt v="label" weight={600} align="center" style={{ minWidth: 64 }}>{hourLabel(value, lang)}</Txt>
        <Pressable onPress={() => onChange((value + 1) % 24)} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }} accessibilityLabel="+1">
          <Icon name="plus" size={18} />
        </Pressable>
      </View>
    </View>
  );
}
