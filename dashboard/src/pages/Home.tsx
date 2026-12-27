import {
  AppstoreOutlined, ArrowLeftOutlined, ArrowRightOutlined, CheckCircleOutlined, ClockCircleOutlined, CommentOutlined,
  DollarOutlined, MessageOutlined, ReadOutlined, ShoppingOutlined, StopOutlined, TagsOutlined, TeamOutlined, UserOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Col, Empty, Flex, List, Row, Typography } from "antd";
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { market, merchants, stats, support } from "../api/endpoints";
import type { Lang } from "../i18n";
import { ago, localMobile } from "../lib/format";
import { clickable } from "../lib/clickable";
import { useAuth } from "../state/auth";
import { colors } from "../theme";
import { PageHeader } from "../ui/PageHeader";
import { StatusTag } from "../ui/StatusTag";

/** Home: pending work for this admin, today's market activity, and shortcuts. */
export function Home() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const nav = useNavigate();
  const { user, can } = useAuth();
  const reviews = can("merchant_reviews");
  const s = useQuery({ queryKey: ["stats"], queryFn: stats.get, refetchInterval: 60_000 });
  const latest = useQuery({
    queryKey: ["merchants", "list", "under_review", "", 1, 5],
    queryFn: () => merchants.list({ status: "under_review", page: 1, limit: 5 }),
    enabled: reviews,
  });
  const threads = useQuery({ queryKey: ["support", "threads"], queryFn: support.threads, enabled: reviews });
  const awaiting = threads.data?.threads.filter((x) => x.lastFrom === "merchant").length ?? 0;
  const room = useQuery({ queryKey: ["room", "home"], queryFn: () => market.room({ limit: 5 }), enabled: reviews, refetchInterval: 30_000 });
  const Arrow = lang === "ar" ? ArrowLeftOutlined : ArrowRightOutlined;
  const m = s.data?.merchants;
  const k = s.data?.market;
  const r = s.data?.room;
  const p = s.data?.prices;

  const shortcuts = [
    can("prices") && { to: "/pricing", icon: <DollarOutlined />, label: t("nav.pricing") },
    can("prices") && { to: "/catalog", icon: <AppstoreOutlined />, label: t("nav.catalog") },
    can("announcements") && { to: "/news", icon: <ReadOutlined />, label: t("nav.news") },
    user?.role === "super_admin" && { to: "/admins", icon: <TeamOutlined />, label: t("nav.admins") },
  ].filter(Boolean) as { to: string; icon: ReactNode; label: string }[];

  return (
    <>
      <PageHeader title={t("home.hello", { name: user?.name ?? localMobile(user?.mobile) })} sub={t("home.sub")} />
      {reviews ? (
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} xl={6}>
          <Stat icon={<ClockCircleOutlined />} label={t("home.pending")} value={m?.under_review} onClick={() => nav("/merchants?status=under_review")} />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Stat
            icon={<MessageOutlined />}
            label={t("home.threads")}
            value={threads.data?.count}
            note={awaiting ? `${awaiting} ${t("home.waitingReply")}` : undefined}
            onClick={() => nav("/support")}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Stat icon={<CheckCircleOutlined />} label={t("home.approved")} value={m?.approved} onClick={() => nav("/merchants?status=approved")} />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Stat icon={<StopOutlined />} label={t("home.suspended")} value={m?.suspended} onClick={() => nav("/merchants?status=suspended")} />
        </Col>
      </Row>
      ) : null}

      <Typography.Title level={5} style={{ marginTop: 24 }}>{t("home.today")}</Typography.Title>
      {p ? (
        <Typography.Text type="secondary" style={{ display: "block", marginTop: -6, marginBottom: 12, fontSize: 13 }}>
          {p.updatedToday > 0 ? t("home.pricesToday", { count: p.updatedToday }) : null}
          {p.updatedToday > 0 && p.lastUpdatedAt ? " · " : null}
          {p.lastUpdatedAt ? t("home.pricesLast", { t: ago(p.lastUpdatedAt, lang) }) : null}
        </Typography.Text>
      ) : null}
      <Row gutter={[16, 16]}>
        {r ? (
          <>
            <Col xs={12} xl={4}><Stat small icon={<CommentOutlined />} label={t("room.messages24")} value={r.messagesLast24h} onClick={() => nav("/room")} /></Col>
            <Col xs={12} xl={4}><Stat small icon={<UserOutlined />} label={t("room.active24")} value={r.activeMerchantsLast24h} onClick={() => nav("/room")} /></Col>
          </>
        ) : null}
        <Col xs={12} xl={r ? 4 : 6}><Stat small icon={<TagsOutlined />} label={t("home.openPosts")} value={k?.openPosts} onClick={reviews ? () => nav("/offers") : undefined} /></Col>
        <Col xs={12} xl={r ? 4 : 6}><Stat small icon={<TagsOutlined />} label={t("home.posts24")} value={k?.postsLast24h} onClick={reviews ? () => nav("/offers") : undefined} /></Col>
        <Col xs={12} xl={r ? 4 : 6}><Stat small icon={<MessageOutlined />} label={t("home.chats24")} value={k?.chatsLast24h} /></Col>
        <Col xs={12} xl={r ? 4 : 6}><Stat small icon={<ShoppingOutlined />} label={t("home.sold7")} value={k?.soldLast7d} onClick={reviews ? () => nav("/offers?status=closed") : undefined} /></Col>
      </Row>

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
                          {x.deleted ? t("room.deleted") : x.body || (x.attachments[0]?.kind === "audio" ? t("room.voice") : t("room.image"))}
                        </Typography.Text>
                      }
                    />
                  </List.Item>
                )}
              />
            </Card>
          </Col>
        ) : null}
        {shortcuts.length ? (
          <Col xs={24}>
            <Card title={t("home.shortcuts")}>
              <Flex gap={10} wrap>
                {shortcuts.map((x) => (
                  <Button key={x.to} size="large" icon={x.icon} onClick={() => nav(x.to)}>
                    {x.label}
                  </Button>
                ))}
              </Flex>
            </Card>
          </Col>
        ) : null}
      </Row>
    </>
  );
}

function Stat({ icon, label, value, note, onClick, small }: { icon: ReactNode; label: string; value?: number; note?: string; onClick?: () => void; small?: boolean }) {
  return (
    <Card
      hoverable={!!onClick}
      {...clickable(onClick)}
      style={{ background: colors.surface, borderColor: colors.border, height: "100%" }}
      styles={{ body: { padding: small ? 16 : 20 } }}
    >
      {/* Every card wears the same white; the small ones keep the icon to 32 so the label beside it
          has the room to wrap between words instead of inside one. */}
      <Flex justify="space-between" align="flex-start" gap={small ? 6 : 8}>
        <div style={{ minWidth: 0 }}>
          <Typography.Text style={{ color: colors.inkMuted, fontSize: small ? 12.5 : undefined }}>{label}</Typography.Text>
          <div className="num" style={{ fontSize: small ? 24 : 30, fontWeight: 700, lineHeight: small ? "34px" : "44px", color: colors.ink }}>
            {value ?? "—"}
          </div>
          {note ? <Typography.Text style={{ color: colors.danger, fontWeight: 600, fontSize: 13 }}>{note}</Typography.Text> : null}
        </div>
        <div
          style={{
            width: small ? 32 : 44, height: small ? 32 : 44, borderRadius: 12, display: "grid", placeItems: "center", fontSize: small ? 16 : 20, flexShrink: 0,
            background: colors.primarySoft, color: colors.primary,
          }}
        >
          {icon}
        </div>
      </Flex>
    </Card>
  );
}
