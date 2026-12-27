import {
  AppstoreOutlined, ArrowLeftOutlined, ArrowRightOutlined, CheckCircleOutlined, ClockCircleOutlined,
  CommentOutlined, MessageOutlined, ShoppingOutlined, TagsOutlined, UserOutlined, WifiOutlined,
} from "@ant-design/icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Col, Empty, Flex, List, Row, Typography } from "antd";
import { ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { market, merchants, stats } from "../api/endpoints";
import { connectStats, LiveState } from "../api/live";
import type { Lang } from "../i18n";
import { ago, localMobile } from "../lib/format";
import { clickable } from "../lib/clickable";
import { useAuth } from "../state/auth";
import { colors } from "../theme";
import { PageHeader } from "../ui/PageHeader";
import { StatusTag } from "../ui/StatusTag";

/**
 * Home: the two queues that need this admin, then what the market looks like right now.
 *
 * The queues are dark and sit alone in the first row, because they are the only numbers here
 * that wait on a person. Everything under them is a white card of the same shape, and a card is
 * only drawn when the numbers behind it exist for this admin: a reviewer sees the queues and the
 * merchant count, a pricer sees the price stamp, and nobody sees a card full of zeros.
 */
export function Home() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const nav = useNavigate();
  const { user, can } = useAuth();
  const reviews = can("merchant_reviews");
  // The 60-second poll stays as the floor: with the socket down the numbers still move, just
  // slower. With it up, the backend says "read again" the moment something that feeds them changes.
  const s = useQuery({ queryKey: ["stats"], queryFn: stats.get, refetchInterval: 60_000 });
  const client = useQueryClient();
  const [live, setLive] = useState<LiveState>("connecting");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const stop = connectStats(() => {
      // Several events in a burst - five prices saved in a row - cost one refetch.
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        void client.invalidateQueries({ queryKey: ["stats"] });
      }, 1200);
    }, setLive);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      stop();
    };
  }, [client]);
  const latest = useQuery({
    queryKey: ["merchants", "list", "under_review", "", 1, 5],
    queryFn: () => merchants.list({ status: "under_review", page: 1, limit: 5 }),
    enabled: reviews,
  });
  const room = useQuery({ queryKey: ["room", "home"], queryFn: () => market.room({ limit: 5 }), enabled: reviews, refetchInterval: 30_000 });
  const Arrow = lang === "ar" ? ArrowLeftOutlined : ArrowRightOutlined;
  const m = s.data?.merchants;
  const k = s.data?.market;
  const r = s.data?.room;
  const q = s.data?.support;
  const p2 = s.data?.presence;
  const p = s.data?.prices;

  return (
    <>
      <PageHeader title={t("home.hello", { name: user?.name ?? localMobile(user?.mobile) })} sub={t("home.sub")} />

      {/* Never let a dead connection look like live data: the state is on the page only when it is
          not live, and the poll behind it is what keeps the numbers moving when it says so. */}
      {live === "live" ? null : (
        <Flex align="center" gap={6} style={{ marginBottom: 12, marginTop: -4 }}>
          <span
            style={{
              width: 8, height: 8, borderRadius: 999, flexShrink: 0,
              background: live === "offline" ? colors.accent : colors.inkSubtle,
            }}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
            {live === "offline" ? t("home.liveOffline") : t("home.liveConnecting")}
          </Typography.Text>
        </Flex>
      )}

      {reviews && m && q ? (
        <Flex gap={16} wrap>
          <Queue
            icon={<ClockCircleOutlined />}
            label={t("home.pending")}
            value={m.under_review}
            onClick={() => nav("/merchants?status=under_review")}
          />
          <Queue
            icon={<MessageOutlined />}
            label={t("home.queueSupport")}
            value={q.waiting}
            note={q.oldestWaitingSince ? t("home.oldestWaiting", { t: ago(q.oldestWaitingSince, lang) }) : undefined}
            onClick={() => nav("/support")}
          />
        </Flex>
      ) : null}

      <Flex gap={16} wrap style={{ marginTop: reviews && m && q ? 16 : 0 }}>
        {m ? (
          <Stat
            icon={<CheckCircleOutlined />}
            label={t("home.approved")}
            value={m.approved}
            onClick={() => nav("/merchants?status=approved")}
          />
        ) : null}
        <Stat
          icon={<WifiOutlined />}
          label={t("home.connectedNow")}
          value={p2?.connectedNow}
          extra={{ label: t("home.openedToday"), value: p2?.openedToday }}
        />
        <Stat icon={<AppstoreOutlined />} label={t("home.catalogModels")} value={k?.catalogModels} onClick={() => nav("/catalog")} />
        <Stat icon={<TagsOutlined />} label={t("home.sellOpen")} value={k?.sellOpen} onClick={() => nav("/offers?type=sale")} />
        <Stat icon={<ShoppingOutlined />} label={t("home.buyOpen")} value={k?.buyOpen} onClick={() => nav("/offers?type=wanted")} />
      </Flex>

      <Typography.Title level={5} style={{ marginTop: 24 }}>{t("home.today")}</Typography.Title>
      {p ? (
        <Typography.Text type="secondary" style={{ display: "block", marginTop: -6, marginBottom: 12, fontSize: 13 }}>
          {p.updatedToday > 0 ? t("home.pricesToday", { count: p.updatedToday }) : null}
          {p.updatedToday > 0 && p.lastUpdatedAt ? " · " : null}
          {p.lastUpdatedAt ? t("home.pricesLast", { t: ago(p.lastUpdatedAt, lang) }) : null}
        </Typography.Text>
      ) : null}

      {/* The last 24 hours, one size down. The open-offer count that used to sit first here is
          gone: row 2 already splits it into sell requests and buy requests. */}
      <Flex gap={12} wrap>
        {r ? (
          <>
            <Stat small icon={<CommentOutlined />} label={t("room.messages24")} value={r.messagesLast24h} onClick={() => nav("/room")} />
            <Stat small icon={<UserOutlined />} label={t("room.active24")} value={r.activeMerchantsLast24h} onClick={() => nav("/room")} />
          </>
        ) : null}
        <Stat small icon={<TagsOutlined />} label={t("home.posts24")} value={k?.postsLast24h} onClick={reviews ? () => nav("/offers") : undefined} />
        <Stat small icon={<MessageOutlined />} label={t("home.chats24")} value={k?.chatsLast24h} />
        <Stat small icon={<ShoppingOutlined />} label={t("home.sold24")} value={k?.soldLast24h} onClick={reviews ? () => nav("/offers?status=closed") : undefined} />
      </Flex>

      <Row gutter={[16, 16]} style={{ marginTop: 20 }}>
        {reviews ? (
          <Col xs={24} xl={12}>
            <Card style={{ height: "100%" }} title={t("home.latest")} extra={<Button type="link" onClick={() => nav("/merchants")}>{t("home.review")} <Arrow /></Button>}>
              <List
                loading={latest.isLoading}
                dataSource={latest.data?.merchants ?? []}
                locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("home.noPending")} /> }}
                renderItem={(x) => (
                  <List.Item style={{ cursor: "pointer" }} {...clickable(() => nav(`/merchants/${x.id}`))} extra={<StatusTag status={x.status} />}>
                    <List.Item.Meta
                      title={x.displayName}
                      description={
                        <span>
                          <bdi dir="ltr">{localMobile(x.account.mobile)}</bdi>
                          {" · "}
                          <bdi>{[x.area, x.governorate].filter(Boolean).join("، ") || t("common.none")}</bdi>
                          {" · "}
                          <bdi>{ago(x.createdAt ?? x.account.createdAt, lang)}</bdi>
                        </span>
                      }
                    />
                  </List.Item>
                )}
              />
            </Card>
          </Col>
        ) : null}
        {reviews ? (
          <Col xs={24} xl={12}>
            <Card style={{ height: "100%" }} title={t("home.latestRoom")} extra={<Button type="link" onClick={() => nav("/room")}>{t("home.seeRoom")} <Arrow /></Button>}>
              <List
                loading={room.isLoading}
                dataSource={[...(room.data?.messages ?? [])].reverse()}
                locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("home.roomQuiet")} /> }}
                renderItem={(x) => (
                  <List.Item style={{ cursor: "pointer" }} {...clickable(() => nav("/room"))}>
                    <List.Item.Meta
                      title={<span><bdi>{x.sender?.shopName || x.sender?.name || "—"}</bdi> <Typography.Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>{ago(x.createdAt, lang)}</Typography.Text></span>}
                      description={
                        <Typography.Text type="secondary" ellipsis dir="auto" style={{ maxWidth: 460, display: "block", textAlign: "start" }}>
                          {x.deleted ? t("room.deleted") : x.body || ((x.attachments ?? [])[0]?.kind === "audio" ? t("room.voice") : t("room.image"))}
                        </Typography.Text>
                      }
                    />
                  </List.Item>
                )}
              />
            </Card>
          </Col>
        ) : null}
      </Row>
    </>
  );
}

/** A queue that waits on a person: dark, alone in its row, and only drawn when it has numbers. */
function Queue({ icon, label, value, note, onClick }: { icon: ReactNode; label: string; value?: number; note?: string; onClick?: () => void }) {
  return (
    <Card
      hoverable
      {...clickable(onClick)}
      style={{ background: colors.primary, borderColor: colors.primary, flex: "1 1 300px", minWidth: 0 }}
      styles={{ body: { padding: 22 } }}
    >
      <Flex justify="space-between" align="flex-start" gap={10}>
        <div style={{ minWidth: 0 }}>
          <Typography.Text style={{ color: colors.onPrimaryMuted }}>{label}</Typography.Text>
          <div className="num" style={{ fontSize: 34, fontWeight: 700, lineHeight: "46px", color: "#ffffff" }}>
            {value ?? "—"}
          </div>
          {note ? <Typography.Text style={{ color: colors.onPrimaryMuted, fontSize: 13 }}>{note}</Typography.Text> : null}
        </div>
        <div
          style={{
            width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", fontSize: 20, flexShrink: 0,
            background: "rgba(255,255,255,0.14)", color: "#ffffff",
          }}
        >
          {icon}
        </div>
      </Flex>
    </Card>
  );
}

/**
 * An ordinary Home number. `extra` puts a second count under the first with its own label, which
 * is how "connected now" and "opened today" stay two separate claims in one card.
 */
function Stat({ icon, label, value, extra, small, onClick }: {
  icon: ReactNode;
  label: string;
  value?: number;
  extra?: { label: string; value?: number };
  /** The 24-hour strip under the row: the same card, one size down. */
  small?: boolean;
  onClick?: () => void;
}) {
  return (
    <Card
      hoverable={!!onClick}
      {...clickable(onClick)}
      style={{ background: colors.surface, borderColor: colors.border, flex: small ? "1 1 150px" : "1 1 172px", minWidth: 0 }}
      styles={{ body: { padding: small ? 16 : 18 } }}
    >
      <Flex justify="space-between" align="flex-start" gap={8}>
        <div style={{ minWidth: 0 }}>
          {/* Two lines are reserved for the label, so every number in the row starts at the same
              height whether its label wrapped or not. */}
          <div style={{ minHeight: 36, lineHeight: "18px" }}>
            <Typography.Text style={{ color: colors.inkMuted, fontSize: small ? 12.5 : 13, lineHeight: "18px" }}>{label}</Typography.Text>
          </div>
          <div className="num" style={{ fontSize: small ? 24 : 28, fontWeight: 700, lineHeight: small ? "34px" : "40px", color: colors.ink }}>
            {value ?? "—"}
          </div>
          {extra ? (
            <div style={{ marginTop: 4, paddingTop: 6, borderTop: `1px solid ${colors.border}`, fontSize: 12.5, lineHeight: "18px", whiteSpace: "nowrap" }}>
              <span className="num" style={{ fontWeight: 700, color: colors.ink }}>{extra.value ?? "—"}</span>
              <span style={{ color: colors.inkSubtle }}> {extra.label}</span>
            </div>
          ) : null}
        </div>
        <div
          style={{
            width: small ? 32 : 36, height: small ? 32 : 36, borderRadius: 12, display: "grid", placeItems: "center", fontSize: small ? 15 : 17, flexShrink: 0,
            background: colors.primarySoft, color: colors.primary,
          }}
        >
          {icon}
        </div>
      </Flex>
    </Card>
  );
}
