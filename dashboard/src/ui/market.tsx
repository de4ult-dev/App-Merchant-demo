import { CheckCircleFilled, ClockCircleFilled, MinusCircleFilled, SoundOutlined } from "@ant-design/icons";
import { Flex, Tag, Typography } from "antd";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { fetchFile } from "../api/client";
import type { MarketPost } from "../api/types";
import { colors } from "../theme";

const money = (n: number) => n.toLocaleString("en-US");

/** Money is the only thing in amber, as in the app: the price as a pill with dark ink on it. */
export function PricePill({ value, muted }: { value: number; muted?: boolean }) {
  const { t } = useTranslation();
  return (
    <span
      style={{
        display: "inline-flex", alignItems: "baseline", gap: 4, padding: "2px 12px", borderRadius: 999,
        background: muted ? colors.sunken : colors.accent, color: muted ? colors.inkMuted : colors.onAccent,
        fontWeight: 700, whiteSpace: "nowrap", direction: "ltr",
      }}
    >
      <span className="num" style={{ fontSize: 15 }}>{money(value)}</span>
      <span style={{ fontSize: 11, fontWeight: 600 }}>{t("offers.currency", { defaultValue: "EGP" })}</span>
    </span>
  );
}

/** «سعر النهارده» next to an offer: how far the offer sits from the platform price, in the app's colours. */
export function TodayDelta({ post }: { post: Pick<MarketPost, "price" | "todayPrice"> }) {
  if (post.todayPrice == null) return null;
  const d = post.price - post.todayPrice;
  if (d === 0) return null;
  const below = d < 0;
  return (
    <span className="num" style={{ fontSize: 12, fontWeight: 600, color: below ? colors.downInk : colors.danger, direction: "ltr", display: "inline-block" }}>
      {below ? "−" : "+"}{money(Math.abs(d))}
    </span>
  );
}

/** Sale or wanted, the way the app's tickets mark it. */
export function OfferTypeTag({ type }: { type: MarketPost["type"] }) {
  const { t } = useTranslation();
  const sale = type === "sale";
  return (
    <Tag style={{ background: sale ? colors.saleSoft : colors.wantedSoft, color: sale ? colors.saleInk : colors.wantedInk, borderColor: "transparent", fontWeight: 700, marginInlineEnd: 0 }}>
      {sale ? t("offers.sale") : t("offers.wanted")}
    </Tag>
  );
}

/** Open, sold or closed without a sale: always an icon and a word. */
export function OfferStatusTag({ post }: { post: Pick<MarketPost, "status" | "outcome"> }) {
  const { t } = useTranslation();
  const look =
    post.status === "open"
      ? { bg: colors.primarySoft, fg: colors.primary, icon: <ClockCircleFilled />, label: t("offers.openNow") }
      : post.outcome === "sold"
        ? { bg: colors.successSoft, fg: colors.success, icon: <CheckCircleFilled />, label: t("offers.sold") }
        : { bg: colors.sunken, fg: colors.inkMuted, icon: <MinusCircleFilled />, label: t("offers.notSold") };
  return (
    <Tag icon={look.icon} style={{ background: look.bg, color: look.fg, borderColor: "transparent", fontWeight: 600, marginInlineEnd: 0 }}>
      {look.label}
    </Tag>
  );
}

/** A voice note from the room. Like the photos, the file needs the token, so it plays from a blob. */
export function AuthAudio({ url }: { url: string }) {
  const { t } = useTranslation();
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    fetchFile(url).then(
      (blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (alive) setSrc(objectUrl);
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);
  if (failed || !src) {
    return (
      <Flex align="center" gap={6}>
        <SoundOutlined style={{ color: colors.inkSubtle }} />
        <Typography.Text type="secondary">{t("room.voice")}</Typography.Text>
      </Flex>
    );
  }
  return <audio controls preload="none" src={src} style={{ height: 36, maxWidth: 280 }} aria-label={t("room.voice")} />;
}
