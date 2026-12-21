import {
  AppstoreOutlined, ArrowLeftOutlined, ArrowRightOutlined, CheckCircleOutlined, ClockCircleOutlined, DollarOutlined, MessageOutlined,
  ReadOutlined, ShoppingOutlined, StopOutlined, TagsOutlined, TeamOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Col, Empty, Flex, List, Row, Typography } from "antd";
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { merchants, stats, support } from "../api/endpoints";
import type { Lang } from "../i18n";
import { ago, localMobile } from "../lib/format";
import { useAuth } from "../state/auth";
import { colors } from "../theme";
import { PageHeader } from "../ui/PageHeader";
import { StatusTag } from "../ui/StatusTag";

/** Screen 11 · Home: what's waiting for this admin today, how the market is moving, and a way into each area. */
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
  const Arrow = lang === "ar" ? ArrowLeftOutlined : ArrowRightOutlined;
  const m = s.data?.merchants;
  const k = s.data?.market;

  const shortcuts = [
    can("prices") && { to: "/pricing", icon: <DollarOutlined />, label: t("nav.pricing") },
    can("prices") && { to: "/catalog", icon: <AppstoreOutlined />, label: t("nav.catalog") },
    can("announcements") && { to: "/news", icon: <ReadOutlined />, label: t("nav.news") },
    user?.role === "super_admin" && { to: "/admins", icon: <TeamOutlined />, label: t("nav.admins") },
  ].filter(Boolean) as { to: string; icon: ReactNode; label: string }[];

  return (
    <>
      <PageHeader title={t("home.hello", { name: user?.name ?? localMobile(user?.mobile) })} sub={t("home.sub")} />
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} xl={6}>
          <Stat highlight icon={<ClockCircleOutlined />} label={t("home.pending")} value={m?.under_review} onClick={reviews ? () => nav("/merchants?status=under_review") : undefined} />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Stat
            icon={<MessageOutlined />}
            label={t("home.threads")}
            value={reviews ? threads.data?.count : undefined}
            note={awaiting ? `${awaiting} ${t("home.waitingReply")}` : undefined}
            onClick={reviews ? () => nav("/support") : undefined}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Stat icon={<CheckCircleOutlined />} label={t("home.approved")} value={m?.approved} onClick={reviews ? () => nav("/merchants?status=approved") : undefined} />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Stat icon={<StopOutlined />} label={t("home.suspended")} value={m?.suspended} onClick={reviews ? () => nav("/merchants?status=suspended") : undefined} />
        </Col>
      </Row>

      <Typography.Title level={5} style={{ marginTop: 24 }}>{t("home.market")}</Typography.Title>
      <Row gutter={[16, 16]}>
        <Col xs={12} xl={6}><Stat small icon={<TagsOutlined />} label={t("home.openPosts")} value={k?.openPosts} /></Col>
        <Col xs={12} xl={6}><Stat small icon={<TagsOutlined />} label={t("home.posts24")} value={k?.postsLast24h} /></Col>
        <Col xs={12} xl={6}><Stat small icon={<MessageOutlined />} label={t("home.chats24")} value={k?.chatsLast24h} /></Col>
        <Col xs={12} xl={6}><Stat small icon={<ShoppingOutlined />} label={t("home.sold7")} value={k?.soldLast7d} /></Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 20 }}>
        {reviews ? (
          <Col xs={24} xl={shortcuts.length ? 16 : 24}>
            <Card title={t("home.latest")} extra={<Button type="link" onClick={() => nav("/merchants")}>{t("home.review")} <Arrow /></Button>}>
              <List
                loading={latest.isLoading}
                dataSource={latest.data?.merchants ?? []}
                locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("home.noPending")} /> }}
                renderItem={(x) => (
                  <List.Item style={{ cursor: "pointer" }} onClick={() => nav(`/merchants/${x.id}`)} extra={<StatusTag status={x.status} />}>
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
        {shortcuts.length ? (
          <Col xs={24} xl={reviews ? 8 : 24}>
            <Card title={t("home.shortcuts")}>
              <Flex vertical gap={8}>
                {shortcuts.map((x) => (
                  <Button key={x.to} size="large" icon={x.icon} onClick={() => nav(x.to)} style={{ justifyContent: "flex-start" }} block>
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

function Stat({ icon, label, value, note, onClick, highlight, small }: { icon: ReactNode; label: string; value?: number; note?: string; onClick?: () => void; highlight?: boolean; small?: boolean }) {
  return (
    <Card
      hoverable={!!onClick}
      onClick={onClick}
      style={{ background: highlight ? colors.primary : colors.surface, borderColor: highlight ? colors.primary : colors.border, height: "100%" }}
      styles={{ body: { padding: small ? 16 : 20 } }}
    >
      <Flex justify="space-between" align="flex-start" gap={8}>
        <div>
          <Typography.Text style={{ color: highlight ? colors.onPrimaryMuted : colors.inkMuted }}>{label}</Typography.Text>
          <div className="num" style={{ fontSize: small ? 24 : 30, fontWeight: 700, lineHeight: small ? "34px" : "44px", color: highlight ? "#fff" : colors.ink }}>
            {value ?? "—"}
          </div>
          {note ? <Typography.Text style={{ color: highlight ? colors.accent : colors.danger, fontWeight: 600, fontSize: 13 }}>{note}</Typography.Text> : null}
        </div>
        <div
          style={{
            width: small ? 36 : 44, height: small ? 36 : 44, borderRadius: 12, display: "grid", placeItems: "center", fontSize: small ? 17 : 20, flexShrink: 0,
            background: highlight ? colors.accent : colors.primarySoft, color: highlight ? colors.onAccent : colors.primary,
          }}
        >
          {icon}
        </div>
      </Flex>
    </Card>
  );
}
