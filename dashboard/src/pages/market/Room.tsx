import { ArrowLeftOutlined, ArrowRightOutlined, DeleteOutlined, SendOutlined, ShopOutlined, SyncOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Card, Col, Empty, Flex, Input, Popconfirm, Row, Spin, Tooltip, Typography } from "antd";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { market, stats } from "../../api/endpoints";
import type { MarketPost, RoomMessage } from "../../api/types";
import type { Lang } from "../../i18n";
import { ago, toLatin, when } from "../../lib/format";
import { colors } from "../../theme";
import { ErrorState, errorText } from "../../ui/ErrorState";
import { AuthAudio, OfferTypeTag, PricePill } from "../../ui/market";
import { PageHeader } from "../../ui/PageHeader";
import { ProtectedImage } from "../../ui/ProtectedImage";
import { StatusTag } from "../../ui/StatusTag";

const PAGE = 40;

/** One colour per sender, as in the app. */
const VOICES = ["#a04a12", "#1f5fbf", "#0b6e66", "#7a3fa0", "#b42318", "#4a4f9c", "#8a5a00"];
const voiceOf = (id: string) => VOICES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % VOICES.length];

/**
 * Read-only view of the merchants' room, oldest first, refreshing on its own. Sender names link to
 * the merchant page, where an account can be suspended.
 */
export function Room() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const nav = useNavigate();
  const Arrow = lang === "ar" ? ArrowLeftOutlined : ArrowRightOutlined;

  const { message } = App.useApp();
  // The latest page refreshes; every message seen so far is kept, so loading older pages
  // never leaves a gap between them and the live page.
  const latest = useQuery({ queryKey: ["room", "latest"], queryFn: () => market.room({ limit: PAGE }), refetchInterval: 20_000 });
  const [archive, setArchive] = useState<RoomMessage[]>([]);
  const [olderMore, setOlderMore] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const s = useQuery({ queryKey: ["stats"], queryFn: stats.get, refetchInterval: 60_000 });
  const offers = useQuery({ queryKey: ["offers", "room-side"], queryFn: () => market.posts({ status: "open", page: 1, limit: 20 }), refetchInterval: 60_000 });

  const qc = useQueryClient();
  const [text, setText] = useState("");
  // Writing and moderating: the admin speaks in the room under his own name, and can remove
  // anyone's message. Both are soft - the place keeps a marker - so the room still reads in order.
  const post = useMutation({
    mutationFn: (body: string) => market.postRoomMessage(body),
    onSuccess: () => {
      setText("");
      qc.invalidateQueries({ queryKey: ["room"] });
    },
    onError: (e) => message.error(errorText(e, t)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => market.deleteRoomMessage(id),
    onSuccess: (_res, id) => {
      setArchive((cur) => cur.map((x) => (x.id === id ? { ...x, deleted: true, body: "", attachments: [] } : x)));
      qc.invalidateQueries({ queryKey: ["room"] });
    },
    onError: (e) => message.error(errorText(e, t)),
  });

  const messages = useMemo(() => mergeById([...archive, ...(latest.data?.messages ?? [])]), [archive, latest.data]);
  // The room as the traders see it: the offers are rows of the same timeline, at their own time,
  // not a separate list beside it.
  const items = useMemo(() => {
    const rows: { key: string; at: string; message?: RoomMessage; post?: MarketPost }[] = messages.map((m) => ({ key: m.id, at: m.createdAt, message: m }));
    for (const post of offers.data?.posts ?? []) rows.push({ key: `post-${post.id}`, at: post.createdAt, post });
    return rows.sort((a, b) => a.at.localeCompare(b.at));
  }, [messages, offers.data]);
  const hasMore = olderMore ?? latest.data?.hasMore ?? false;
  // "Today" as of the last refresh, so the day labels stay pure.
  const todayIso = new Date(latest.dataUpdatedAt || 0).toISOString();

  const loadOlder = async () => {
    const first = messages[0];
    if (!first) return;
    setLoadingOlder(true);
    try {
      const page = await market.room({ limit: PAGE, before: first.id });
      setArchive((cur) => [...page.messages, ...cur, ...(latest.data?.messages ?? [])]);
      setOlderMore(page.hasMore);
    } catch (e) {
      message.error(errorText(e, t));
    } finally {
      setLoadingOlder(false);
    }
  };

  // Start at the newest message, once the first page is in.
  const timeline = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);
  useLayoutEffect(() => {
    if (scrolled.current || !messages.length || !timeline.current) return;
    timeline.current.scrollTop = timeline.current.scrollHeight;
    scrolled.current = true;
  }, [messages.length]);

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
            <div ref={timeline} style={{ background: colors.sunken, padding: "16px 16px 20px", minHeight: 420, maxHeight: "calc(100vh - 320px)", overflowY: "auto" }}>
              {hasMore ? (
                <Flex justify="center" style={{ marginBottom: 12 }}>
                  <Button size="small" loading={loadingOlder} onClick={loadOlder}>{t("room.older")}</Button>
                </Flex>
              ) : null}
              {latest.isLoading ? (
                <Flex justify="center" style={{ padding: 60 }}><Spin /></Flex>
              ) : items.length === 0 ? (
                <Empty description={t("room.empty")} style={{ padding: 60 }} />
              ) : (
                <Flex vertical gap={8}>
                  {items.map((row, i) => {
                    const prev = items[i - 1];
                    const newDay = !prev || new Date(prev.at).toDateString() !== new Date(row.at).toDateString();
                    return (
                      <div key={row.key}>
                        {newDay ? <DayDivider iso={row.at} todayIso={todayIso} lang={lang} /> : null}
                        {row.post ? (
                          <OfferInRoom post={row.post} lang={lang} onOpen={() => nav("/offers")} />
                        ) : row.message ? (
                          <Bubble
                            m={row.message}
                            lang={lang}
                            onMerchant={(id) => nav(`/merchants/${id}`)}
                            onDelete={() => remove.mutate(row.message!.id)}
                            deleting={remove.isPending && remove.variables === row.message.id}
                          />
                        ) : null}
                      </div>
                    );
                  })}
                </Flex>
              )}
            </div>
            <Flex gap={8} align="flex-end" style={{ padding: 12, borderTop: `1px solid ${colors.border}` }}>
              <Input.TextArea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("room.writePh")}
                autoSize={{ minRows: 1, maxRows: 4 }}
                maxLength={2000}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (text.trim() && !post.isPending) post.mutate(text.trim());
                  }
                }}
              />
              <Button
                type="primary"
                icon={<SendOutlined style={{ transform: lang === "ar" ? "scaleX(-1)" : undefined }} />}
                onClick={() => text.trim() && post.mutate(text.trim())}
                loading={post.isPending}
                disabled={!text.trim()}
              >
                {t("common.send")}
              </Button>
            </Flex>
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
            <Card
              title={t("home.seeOffers")}
              extra={<Button type="link" onClick={() => nav("/offers")}>{t("home.go")} <Arrow /></Button>}
              styles={{ body: { padding: "4px 16px" } }}
            >
              {offers.isLoading ? (
                <Flex justify="center" style={{ padding: 16 }}><Spin size="small" /></Flex>
              ) : offers.isError ? (
                <Typography.Text type="secondary" style={{ display: "block", padding: "12px 0" }}>{t("common.error")}</Typography.Text>
              ) : !offers.data?.posts.length ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("offers.none")} />
              ) : (
                offers.data.posts.map((p, i) => (
                  <Flex key={p.id} justify="space-between" align="center" gap={8} style={{ padding: "12px 0", borderTop: i ? `1px solid ${colors.border}` : undefined }}>
                    <div style={{ minWidth: 0 }}>
                      <Flex align="center" gap={6}>
                        <OfferTypeTag type={p.type} />
                        <Typography.Text strong ellipsis dir="ltr" style={{ maxWidth: 180 }}>{p.brand} {p.model}</Typography.Text>
                      </Flex>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>{p.seller?.displayName ?? "—"} · {ago(p.createdAt, lang)}</Typography.Text>
                    </div>
                    <PricePill value={p.price} />
                  </Flex>
                ))
              )}
            </Card>
          </Flex>
        </Col>
      </Row>
    </>
  );
}

function Bubble({ m, lang, onMerchant, onDelete, deleting }: {
  m: RoomMessage; lang: Lang; onMerchant: (merchantId: string) => void; onDelete: () => void; deleting: boolean;
}) {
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
        {/* Senders who are no longer approved keep their history; flag them. */}
        {m.sender?.status && m.sender.status !== "approved" ? <StatusTag status={m.sender.status} /> : null}
        <div style={{ flex: 1 }} />
        {/* The admin moderates the room: anyone's message, for everyone, as a marker. */}
        {!m.deleted ? (
          <Popconfirm
            title={t("room.deleteConfirm")}
            okText={t("room.delete")}
            cancelText={t("common.cancel")}
            okButtonProps={{ danger: true }}
            onConfirm={onDelete}
          >
            <Button type="text" size="small" danger loading={deleting} icon={<DeleteOutlined />} aria-label={t("room.delete")} />
          </Popconfirm>
        ) : null}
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
          {(m.attachments ?? []).map((a) =>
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

/** An offer in the room, the way the app draws it: the same row a trader scrolls past. */
function OfferInRoom({ post, lang, onOpen }: { post: MarketPost; lang: Lang; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <div style={{ maxWidth: 560, background: colors.surface, borderRadius: 16, padding: "10px 14px", border: `1px solid ${colors.border}` }}>
      <Flex align="center" gap={8} wrap style={{ marginBottom: 4 }}>
        <OfferTypeTag type={post.type} />
        <Typography.Text strong dir="auto" style={{ maxWidth: 260 }} ellipsis>{post.brand} {post.model}</Typography.Text>
        <div style={{ flex: 1 }} />
        <PricePill value={post.price} />
      </Flex>
      <Flex align="center" justify="space-between" gap={8} wrap>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {post.seller?.displayName ?? t("room.notMerchant")} · {ago(post.createdAt, lang)}
        </Typography.Text>
        <Button type="link" size="small" onClick={onOpen}>{t("home.seeOffers")}</Button>
      </Flex>
    </div>
  );
}

function DayDivider({ iso, todayIso, lang }: { iso: string; todayIso: string; lang: Lang }) {
  const { t } = useTranslation();
  const d = new Date(iso);
  const today = new Date(todayIso);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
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

/** Unique by id, oldest first. */
function mergeById(list: RoomMessage[]) {
  const byId = new Map(list.map((m) => [m.id, m]));
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
