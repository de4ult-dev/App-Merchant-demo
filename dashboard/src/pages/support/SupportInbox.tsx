import { SearchOutlined, SendOutlined, ShopOutlined, UserOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Avatar, Badge, Button, Card, Col, Empty, Flex, Grid, Input, List, Row, Typography } from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";

import { support } from "../../api/endpoints";
import type { SupportMessage } from "../../api/types";
import type { Lang } from "../../i18n";
import { ago, localMobile, when } from "../../lib/format";
import { colors } from "../../theme";
import { ErrorState, errorText } from "../../ui/ErrorState";
import { PageHeader } from "../../ui/PageHeader";

/** Support inbox: one row per merchant who wrote (screen 30 on their side), and the reply box. */
export function SupportInbox() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { userId } = useParams();
  const nav = useNavigate();
  const screens = Grid.useBreakpoint();
  const [search, setSearch] = useState("");
  const threads = useQuery({ queryKey: ["support", "threads"], queryFn: support.threads, refetchInterval: 30_000 });

  const list = useMemo(() => {
    const all = threads.data?.threads ?? [];
    const s = search.trim().toLowerCase();
    if (!s) return all;
    const digits = s.replace(/\D/g, "").replace(/^0/, "");
    return all.filter((x) => (x.name ?? "").toLowerCase().includes(s) || (digits.length >= 3 && (x.mobile ?? "").includes(digits)));
  }, [threads.data, search]);

  const current = threads.data?.threads.find((x) => x.userId === userId);
  // On a phone-sized screen show one pane at a time.
  const showList = screens.md || !userId;
  const showThread = screens.md || !!userId;

  return (
    <>
      <PageHeader title={t("support.title")} sub={t("support.sub")} />
      <Row gutter={16}>
        {showList ? (
          <Col xs={24} md={9} xl={8}>
            <Card styles={{ body: { padding: 0 } }}>
              <div style={{ padding: 12, borderBottom: `1px solid ${colors.border}` }}>
                <Input allowClear prefix={<SearchOutlined />} placeholder={t("support.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              {threads.isError ? (
                <ErrorState error={threads.error} onRetry={() => threads.refetch()} />
              ) : (
                <List
                  loading={threads.isLoading}
                  dataSource={list}
                  style={{ maxHeight: "calc(100vh - 260px)", overflow: "auto" }}
                  locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("support.empty")} /> }}
                  renderItem={(x) => {
                    const awaiting = x.lastFrom === "merchant";
                    const active = x.userId === userId;
                    return (
                      <List.Item
                        onClick={() => nav(`/support/${x.userId}`)}
                        style={{ cursor: "pointer", paddingInline: 16, background: active ? colors.primarySoft : undefined }}
                      >
                        <List.Item.Meta
                          avatar={<Badge dot={awaiting} color={colors.accent}><Avatar style={{ background: colors.primarySoft, color: colors.primary }} icon={<UserOutlined />} /></Badge>}
                          title={
                            <Flex justify="space-between" gap={8}>
                              <span style={{ fontWeight: awaiting ? 700 : 500 }}>{x.shopName ?? x.name ?? localMobile(x.mobile)}</span>
                              <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: "nowrap" }}>{ago(x.lastAt, lang)}</Typography.Text>
                            </Flex>
                          }
                          description={
                            <Typography.Text type="secondary" ellipsis style={{ display: "block", maxWidth: "100%" }}>
                              {x.lastFrom === "support" ? `${t("support.you")}: ` : ""}
                              {x.lastMessage}
                            </Typography.Text>
                          }
                        />
                      </List.Item>
                    );
                  }}
                />
              )}
            </Card>
          </Col>
        ) : null}
        {showThread ? (
          <Col xs={24} md={15} xl={16}>
            {userId ? (
              <Thread
                key={userId}
                userId={userId}
                merchantId={current?.merchantId ?? null}
                title={current?.shopName ?? current?.name ?? localMobile(current?.mobile) ?? ""}
                mobile={current?.mobile ?? null}
                onBack={screens.md ? undefined : () => nav("/support")}
                lang={lang}
              />
            ) : (
              <Card style={{ height: "100%" }}>
                <Empty description={t("support.pick")} style={{ padding: "80px 0" }} />
              </Card>
            )}
          </Col>
        ) : null}
      </Row>
    </>
  );
}

function Thread({ userId, merchantId, title, mobile, onBack, lang }: { userId: string; merchantId: string | null; title: string; mobile: string | null; onBack?: () => void; lang: Lang }) {
  const nav = useNavigate();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { message } = App.useApp();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const q = useQuery({ queryKey: ["support", "thread", userId], queryFn: () => support.thread(userId), refetchInterval: 15_000 });

  const send = useMutation({
    mutationFn: (body: string) => support.reply(userId, body),
    onSuccess: (res) => {
      qc.setQueryData<{ count: number; messages: SupportMessage[] }>(["support", "thread", userId], (d) => ({
        count: (d?.count ?? 0) + 1,
        messages: [...(d?.messages ?? []), res.message],
      }));
      qc.invalidateQueries({ queryKey: ["support", "threads"] });
      setText("");
    },
    onError: (e) => message.error(errorText(e, t)),
  });

  const messages = q.data?.messages ?? [];
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const submit = () => {
    const body = text.trim();
    if (body && !send.isPending) send.mutate(body);
  };

  return (
    <Card
      title={
        <Flex align="center" gap={10}>
          {onBack ? <Button type="text" onClick={onBack}>{t("common.back")}</Button> : null}
          <div>
            <div>{title || t("common.none")}</div>
            {mobile ? <Typography.Text type="secondary" style={{ fontSize: 13, fontWeight: 400 }} dir="ltr">{localMobile(mobile)}</Typography.Text> : null}
          </div>
        </Flex>
      }
      extra={merchantId ? <Button icon={<ShopOutlined />} onClick={() => nav(`/merchants/${merchantId}`)}>{t("support.openMerchant")}</Button> : null}
      styles={{ body: { padding: 0, display: "flex", flexDirection: "column", height: "calc(100vh - 320px)", minHeight: 360 } }}
    >
      <div style={{ flex: 1, overflow: "auto", padding: 16, background: "#eef2f6" }}>
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {messages.map((m) => {
          const mine = m.from === "support";
          return (
            <Flex key={m.id} justify={mine ? "flex-end" : "flex-start"} style={{ marginBottom: 8 }}>
              <div
                style={{
                  maxWidth: "75%", padding: "8px 12px", borderRadius: 16, whiteSpace: "pre-wrap",
                  background: mine ? "#dbe7f6" : colors.surface, boxShadow: "0 1px 1px rgba(15,27,45,0.06)",
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: mine ? colors.primary : colors.inkMuted }}>
                  {mine ? t("support.you") : t("support.merchantSaid")}
                </div>
                <div>{m.body}</div>
                <div style={{ fontSize: 12, color: colors.inkMuted, textAlign: "end" }} title={when(m.createdAt, lang)}>{ago(m.createdAt, lang)}</div>
              </div>
            </Flex>
          );
        })}
        <div ref={end} />
      </div>
      <Flex gap={8} style={{ padding: 12, borderTop: `1px solid ${colors.border}` }}>
        <Input.TextArea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("support.replyPh")}
          autoSize={{ minRows: 1, maxRows: 5 }}
          maxLength={2000}
          onKeyDown={(e) => {
            // Enter sends, Shift+Enter makes a new line.
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <Button type="primary" icon={<SendOutlined style={{ transform: lang === "ar" ? "scaleX(-1)" : undefined }} />} onClick={submit} loading={send.isPending} disabled={!text.trim()}>
          {t("common.send")}
        </Button>
      </Flex>
    </Card>
  );
}
