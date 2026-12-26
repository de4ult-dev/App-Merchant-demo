import { ArrowLeftOutlined, ArrowRightOutlined, InfoCircleOutlined, ShopOutlined, SyncOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Col, Empty, Flex, List, Row, Spin, Tooltip, Typography } from "antd";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { market, stats } from "../../api/endpoints";
import type { RoomMessage } from "../../api/types";
import type { Lang } from "../../i18n";
import { ago, toLatin, when } from "../../lib/format";
import { colors } from "../../theme";
import { ErrorState } from "../../ui/ErrorState";
import { AuthAudio, OfferTypeTag, PricePill } from "../../ui/market";
import { PageHeader } from "../../ui/PageHeader";
import { ProtectedImage } from "../../ui/ProtectedImage";
import { StatusTag } from "../../ui/StatusTag";

const PAGE = 40;

/** A colour per sender, the way the app tells voices apart in the room. */
const VOICES = ["#a04a12", "#1f5fbf", "#0b6e66", "#7a3fa0", "#b42318", "#4a4f9c", "#8a5a00"];
const voiceOf = (id: string) => VOICES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % VOICES.length];

/**
 * The room as admins read it: the same timeline the merchants see, oldest at the top, refreshing
 * by itself. Read only (the team decided the room has no moderator delete); every sender's name
 * opens their merchant page, where an account can be suspended.
 */
export function Room() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const nav = useNavigate();
  const Arrow = lang === "ar" ? ArrowLeftOutlined : ArrowRightOutlined;

  // The latest page refreshes; older pages, once loaded, stay as they were read.
  const latest = useQuery({ queryKey: ["room", "latest"], queryFn: () => market.room({ limit: PAGE }), refetchInterval: 20_000 });
  const [older, setOlder] = useState<RoomMessage[]>([]);
  const [olderMore, setOlderMore] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const s = useQuery({ queryKey: ["stats"], queryFn: stats.get, refetchInterval: 60_000 });
  const offers = useQuery({ queryKey: ["offers", "room-side"], queryFn: () => market.posts({ status: "open", page: 1, limit: 6 }), refetchInterval: 60_000 });

  const messages = useMemo(() => {
    const seen = new Set<string>();
    return [...older, ...(latest.data?.messages ?? [])].filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
  }, [older, latest.data]);
  const hasMore = olderMore ?? latest.data?.hasMore ?? false;

  const loadOlder = async () => {
    const first = messages[0];
    if (!first) return;
    setLoadingOlder(true);
    try {
      const page = await market.room({ limit: PAGE, before: first.id });
      setOlder((cur) => [...page.messages, ...cur]);
      setOlderMore(page.hasMore);
    } finally {
      setLoadingOlder(false);
    }
  };

  if (latest.isError) return <ErrorState error={latest.error} onRetry={() => latest.refetch()} />;
  const room = s.data?.room;

  return (
    <>
      <PageHeader
        title={t("room.title")}
        sub={t("room.sub")}
        extra={
          <Flex align="center" gap={6} style={{ color: colors.inkMuted }}>
            <SyncOutlined spin={latest.isFetching} />
            <Typography.Text type="secondary">{t("room.live")}</Typography.Text>
          </Flex>
        }
      />
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={16}>
          <Card styles={{ body: { padding: 0 } }} style={{ overflow: "hidden" }}>
            <div style={{ background: colors.sunken, padding: "16px 16px 20px", minHeight: 420, maxHeight: "calc(100vh - 220px)", overflowY: "auto" }}>
              {hasMore ? (
                <Flex justify="center" style={{ marginBottom: 12 }}>
                  <Button size="small" loading={loadingOlder} onClick={loadOlder}>{t("room.older")}</Button>
                </Flex>
              ) : null}
              {latest.isLoading ? (
                <Flex justify="center" style={{ padding: 60 }}><Spin /></Flex>
              ) : messages.length === 0 ? (
                <Empty description={t("room.empty")} style={{ padding: 60 }} />
              ) : (
                <Flex vertical gap={8}>
                  {messages.map((m, i) => {
                    const prev = messages[i - 1];
                    const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
                    return (
                      <div key={m.id}>
                        {newDay ? <DayDivider iso={m.createdAt} lang={lang} /> : null}
                        <Bubble m={m} lang={lang} onMerchant={(id) => nav(`/merchants/${id}`)} />
                      </div>
                    );
                  })}
                </Flex>
              )}
            </div>
          </Card>
        </Col>

        <Col xs={24} xl={8}>
          <Flex vertical gap={16}>
            <Card styles={{ body: { padding: 18 } }}>
              <Flex gap={12}>
                <Mini label={t("room.messages24")} value={room?.messagesLast24h} />
                <Mini label={t("room.active24")} value={room?.activeMerchantsLast24h} />
              </Flex>
              {room?.lastMessageAt ? (
                <Typography.Text type="secondary" style={{ display: "block", marginTop: 10, fontSize: 13 }}>
                  {t("room.last")}: {ago(room.lastMessageAt, lang)}
                </Typography.Text>
              ) : null}
            </Card>
            <Alert type="info" showIcon icon={<InfoCircleOutlined />} message={t("room.readOnly")} />
            <Card
              title={t("dash.seeOffers")}
              extra={<Button type="link" onClick={() => nav("/offers")}>{t("dash.go")} <Arrow /></Button>}
              styles={{ body: { padding: "4px 16px" } }}
            >
              <List
                loading={offers.isLoading}
                dataSource={offers.data?.posts ?? []}
                locale={{ emptyText: t("offers.none") }}
                renderItem={(p) => (
                  <List.Item style={{ paddingInline: 0 }}>
                    <Flex justify="space-between" align="center" gap={8} style={{ width: "100%" }}>
                      <div style={{ minWidth: 0 }}>
                        <Flex align="center" gap={6}>
                          <OfferTypeTag type={p.type} />
                          <Typography.Text strong ellipsis dir="ltr" style={{ maxWidth: 180 }}>{p.brand} {p.model}</Typography.Text>
                        </Flex>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>{p.seller?.displayName ?? "—"} · {ago(p.createdAt, lang)}</Typography.Text>
                      </div>
                      <PricePill value={p.price} />
                    </Flex>
                  </List.Item>
                )}
              />
            </Card>
          </Flex>
        </Col>
      </Row>
    </>
  );
}

function Bubble({ m, lang, onMerchant }: { m: RoomMessage; lang: Lang; onMerchant: (merchantId: string) => void }) {
  const { t } = useTranslation();
  const who = m.sender?.shopName || m.sender?.name || t("room.notMerchant");
  const merchantId = m.sender?.merchantId ?? null;
  return (
    <div style={{ maxWidth: 560, background: colors.surface, borderRadius: 16, padding: "10px 14px", border: `1px solid ${colors.border}` }}>
      <Flex align="center" gap={8} wrap style={{ marginBottom: 4 }}>
        {merchantId ? (
          <Tooltip title={t("room.openMerchant")}>
            <Button type="link" size="small" icon={<ShopOutlined />} onClick={() => onMerchant(merchantId)} style={{ padding: 0, height: "auto", fontWeight: 700, color: voiceOf(m.sender?.id ?? who) }}>
              {who}
            </Button>
          </Tooltip>
        ) : (
          <Typography.Text strong style={{ color: colors.inkMuted }}>{who}</Typography.Text>
        )}
        {/* Anyone who is no longer approved still shows in the room's history: say so. */}
        {m.sender?.status && m.sender.status !== "approved" ? <StatusTag status={m.sender.status} /> : null}
      </Flex>
      {m.replyTo ? (
        <div style={{ borderInlineStart: `3px solid ${colors.primary}`, background: colors.bubbleIn, borderRadius: 8, padding: "4px 10px", marginBottom: 6 }}>
          <Typography.Text strong style={{ fontSize: 12, color: colors.primary }}>{t("room.replyTo", { name: m.replyTo.sender?.name ?? "—" })}</Typography.Text>
          <Typography.Paragraph dir="auto" type="secondary" ellipsis={{ rows: 1 }} style={{ margin: 0, fontSize: 13 }}>
            {m.replyTo.body || (m.replyTo.attachmentKind === "audio" ? t("room.voice") : t("room.image"))}
          </Typography.Paragraph>
        </div>
      ) : null}
      {m.deleted ? (
        <Typography.Text type="secondary" italic>{t("room.deleted")}</Typography.Text>
      ) : (
        <>
          {m.attachments.map((a) =>
            a.kind === "audio" ? (
              <div key={a.key} style={{ marginBottom: 4 }}><AuthAudio url={a.url} /></div>
            ) : (
              <div key={a.key} style={{ marginBottom: 6, maxWidth: 260 }}><ProtectedImage url={a.url} height={180} alt={t("room.image")} /></div>
            ),
          )}
          {m.body ? <Typography.Paragraph dir="auto" style={{ margin: 0, whiteSpace: "pre-wrap", textAlign: "start" }}>{m.body.replace(/^> .*\n/, "")}</Typography.Paragraph> : null}
        </>
      )}
      <Tooltip title={when(m.createdAt, lang)}>
        <Typography.Text type="secondary" className="num" style={{ fontSize: 12, display: "block", marginTop: 2 }} dir="ltr">
          {toLatin(new Date(m.createdAt).toLocaleTimeString(lang === "ar" ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit" }))}
        </Typography.Text>
      </Tooltip>
    </div>
  );
}

function DayDivider({ iso, lang }: { iso: string; lang: Lang }) {
  const { t } = useTranslation();
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  const label =
    d.toDateString() === today.toDateString()
      ? t("common.today")
      : d.toDateString() === yesterday.toDateString()
        ? t("common.yesterday")
        : toLatin(d.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long" }));
  return (
    <Flex justify="center" style={{ margin: "8px 0" }}>
      <span style={{ background: colors.surface, borderRadius: 999, padding: "2px 12px", fontSize: 12, color: colors.inkMuted, border: `1px solid ${colors.border}` }}>{label}</span>
    </Flex>
  );
}

function Mini({ label, value }: { label: string; value?: number }) {
  return (
    <div style={{ flex: 1, background: colors.sunken, borderRadius: 12, padding: "10px 12px" }}>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>{label}</Typography.Text>
      <div className="num" style={{ fontSize: 24, fontWeight: 700, lineHeight: "32px" }}>{value ?? "—"}</div>
    </div>
  );
}
