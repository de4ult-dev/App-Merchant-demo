import { ArrowLeftOutlined, ArrowRightOutlined, CheckCircleOutlined, ClockCircleOutlined, MessageOutlined, StopOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Col, Empty, Flex, List, Row, Typography } from "antd";
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { merchants, support } from "../api/endpoints";
import type { Lang } from "../i18n";
import { ago, localMobile } from "../lib/format";
import { useAuth } from "../state/auth";
import { colors } from "../theme";
import { PageHeader } from "../ui/PageHeader";
import { StatusTag } from "../ui/StatusTag";

/** Screen 11 · Home: what's waiting for this admin today, with a way into each queue. */
export function Home() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const nav = useNavigate();
  const { user, can } = useAuth();
  const reviews = can("merchant_reviews");
  const pending = useMerchantCount("under_review", reviews);
  const approved = useMerchantCount("approved", reviews);
  const suspended = useMerchantCount("suspended", reviews);
  const latest = useQuery({
    queryKey: ["merchants", "list", "under_review", 1, 5],
    queryFn: () => merchants.list({ status: "under_review", page: 1, limit: 5 }),
    enabled: reviews,
  });
  const threads = useQuery({ queryKey: ["support", "threads"], queryFn: support.threads, enabled: reviews });
  const awaiting = threads.data?.threads.filter((x) => x.lastFrom === "merchant").length ?? 0;
  const Arrow = lang === "ar" ? ArrowLeftOutlined : ArrowRightOutlined;

  return (
    <>
      <PageHeader title={t("home.hello", { name: user?.name ?? localMobile(user?.mobile) })} sub={t("home.sub")} />
      {reviews ? (
        <>
          <Row gutter={[16, 16]}>
            <Col xs={24} sm={12} xl={6}>
              <Stat
                highlight
                icon={<ClockCircleOutlined />}
                label={t("home.pending")}
                value={pending.data?.total}
                onClick={() => nav("/merchants?status=under_review")}
              />
            </Col>
            <Col xs={24} sm={12} xl={6}>
              <Stat icon={<MessageOutlined />} label={t("home.threads")} value={threads.data?.count} note={awaiting ? `${awaiting} ${t("home.waitingReply")}` : undefined} onClick={() => nav("/support")} />
            </Col>
            <Col xs={24} sm={12} xl={6}>
              <Stat icon={<CheckCircleOutlined />} label={t("home.approved")} value={approved.data?.total} onClick={() => nav("/merchants?status=approved")} />
            </Col>
            <Col xs={24} sm={12} xl={6}>
              <Stat icon={<StopOutlined />} label={t("home.suspended")} value={suspended.data?.total} onClick={() => nav("/merchants?status=suspended")} />
            </Col>
          </Row>
          <Card
            title={t("home.latest")}
            style={{ marginTop: 20 }}
            extra={<Button type="link" onClick={() => nav("/merchants")}>{t("home.review")} <Arrow /></Button>}
          >
            <List
              loading={latest.isLoading}
              dataSource={latest.data?.merchants ?? []}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("home.noPending")} /> }}
              renderItem={(m) => (
                <List.Item
                  style={{ cursor: "pointer" }}
                  onClick={() => nav(`/merchants/${m.id}`)}
                  extra={<StatusTag status={m.status} />}
                >
                  <List.Item.Meta
                    title={m.displayName}
                    description={
                      <span>
                        <bdi dir="ltr">{localMobile(m.account.mobile)}</bdi>
                        {" · "}
                        <bdi>{[m.area, m.governorate].filter(Boolean).join("، ") || t("common.none")}</bdi>
                        {" · "}
                        <bdi>{ago(m.createdAt ?? m.account.createdAt, lang)}</bdi>
                      </span>
                    }
                  />
                </List.Item>
              )}
            />
          </Card>
        </>
      ) : null}
    </>
  );
}

/** How many merchants have a status: one row requested, the total read from the page. */
function useMerchantCount(status: "under_review" | "approved" | "suspended", enabled: boolean) {
  return useQuery({ queryKey: ["merchants", "count", status], queryFn: () => merchants.list({ status, page: 1, limit: 1 }), enabled });
}

function Stat({ icon, label, value, note, onClick, highlight }: { icon: ReactNode; label: string; value?: number; note?: string; onClick: () => void; highlight?: boolean }) {
  return (
    <Card
      hoverable
      onClick={onClick}
      style={{ background: highlight ? colors.primary : colors.surface, borderColor: highlight ? colors.primary : colors.border }}
      styles={{ body: { padding: 20 } }}
    >
      <Flex justify="space-between" align="flex-start">
        <div>
          <Typography.Text style={{ color: highlight ? colors.onPrimaryMuted : colors.inkMuted }}>{label}</Typography.Text>
          <div className="num" style={{ fontSize: 30, fontWeight: 700, lineHeight: "44px", color: highlight ? "#fff" : colors.ink }}>
            {value ?? "—"}
          </div>
          {note ? (
            <Typography.Text style={{ color: highlight ? colors.accent : colors.danger, fontWeight: 600, fontSize: 13 }}>{note}</Typography.Text>
          ) : null}
        </div>
        <div
          style={{
            width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", fontSize: 20,
            background: highlight ? colors.accent : colors.primarySoft, color: highlight ? colors.onAccent : colors.primary,
          }}
        >
          {icon}
        </div>
      </Flex>
    </Card>
  );
}
