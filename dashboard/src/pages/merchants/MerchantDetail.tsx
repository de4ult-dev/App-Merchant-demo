import {
  ArrowLeftOutlined, ArrowRightOutlined, CheckOutlined, CloseOutlined, InfoCircleOutlined, MessageOutlined, StopOutlined, UndoOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Card, Col, Descriptions, Empty, Flex, Form, Input, List, Modal, Row, Space, Typography } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";

import { ApiError } from "../../api/client";
import { market, merchants } from "../../api/endpoints";
import { OfferStatusTag, OfferTypeTag, PricePill } from "../../ui/market";
import type { Lang } from "../../i18n";
import { ago, localMobile, when } from "../../lib/format";
import { colors } from "../../theme";
import { ErrorState, errorText } from "../../ui/ErrorState";
import { ProtectedImage } from "../../ui/ProtectedImage";
import { StatusTag } from "../../ui/StatusTag";

type Action = "approve" | "reject" | "suspend" | "reinstate";

/** One merchant: what they sent, their documents, and the review actions their status allows. */
export function MerchantDetail() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { id = "" } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { message, modal } = App.useApp();
  const [reasonFor, setReasonFor] = useState<null | "reject" | "suspend">(null);
  const [form] = Form.useForm<{ reason: string }>();

  const q = useQuery({ queryKey: ["merchant", id], queryFn: () => merchants.get(id) });
  const m = q.data?.merchant;

  const act = useMutation({
    mutationFn: ({ action, reason }: { action: Action; reason?: string }) => {
      switch (action) {
        case "approve": return merchants.approve(id);
        case "reject": return merchants.reject(id, reason ?? "");
        case "suspend": return merchants.suspend(id, reason ?? "");
        case "reinstate": return merchants.reinstate(id);
      }
    },
    onSuccess: (res, { action }) => {
      qc.setQueryData(["merchant", id], { merchant: res.merchant });
      qc.invalidateQueries({ queryKey: ["merchants"] });
      const key = action === "approve" ? "approved" : action === "reject" ? "rejected" : action === "suspend" ? "suspended" : "reinstated";
      message.success(t(`merchant.done.${key}`));
      setReasonFor(null);
      form.resetFields();
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "MERCHANT_PROFILE_INCOMPLETE") {
        const what = (e.details ?? []).map((d) => labelFor(d.field)).join("، ") || e.message;
        message.error(t("merchant.incomplete", { what }), 6);
      } else message.error(errorText(e, t), 6);
    },
  });

  const labelFor = (field: string) =>
    field === "commercialRegistryNumber" ? t("merchant.registryNo") : field === "registryPhoto" ? t("merchant.registryPhoto") : t("merchant.idPhoto");

  if (q.isLoading) return <Card loading />;
  if (q.isError || !m) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  const Back = lang === "ar" ? ArrowRightOutlined : ArrowLeftOutlined;
  const isId = m.identityDocument === "national_id" || (!m.hasShop && m.identityDocument !== "commercial_registry");

  const confirm = (action: "approve" | "reinstate") =>
    modal.confirm({
      title: action === "approve" ? t("merchant.approve") : t("merchant.reinstate"),
      content: action === "approve" ? t("merchant.approveConfirm", { name: m.displayName }) : t("merchant.reinstateConfirm", { name: m.displayName }),
      okText: action === "approve" ? t("merchant.approve") : t("merchant.reinstate"),
      cancelText: t("common.cancel"),
      onOk: () => act.mutateAsync({ action }).catch(() => undefined),
    });

  const actions = (
    <Space wrap>
      {m.status === "under_review" || m.status === "rejected" ? (
        <Button type="primary" icon={<CheckOutlined />} onClick={() => confirm("approve")} loading={act.isPending}>
          {t("merchant.approve")}
        </Button>
      ) : null}
      {m.status === "suspended" ? (
        <Button type="primary" icon={<UndoOutlined />} onClick={() => confirm("reinstate")} loading={act.isPending}>
          {t("merchant.reinstate")}
        </Button>
      ) : null}
      {m.status === "approved" ? (
        <Button icon={<StopOutlined />} onClick={() => setReasonFor("suspend")}>
          {t("merchant.suspend")}
        </Button>
      ) : null}
      {m.status !== "rejected" ? (
        <Button danger icon={<CloseOutlined />} onClick={() => setReasonFor("reject")}>
          {t("merchant.reject")}
        </Button>
      ) : null}
      {m.account.id ? (
        <Button icon={<MessageOutlined />} onClick={() => nav(`/support/${m.account.id}`)}>
          {t("nav.support")}
        </Button>
      ) : null}
    </Space>
  );

  return (
    <>
      <Button type="link" icon={<Back />} onClick={() => nav(-1)} style={{ paddingInline: 0, marginBottom: 8 }}>
        {t("merchants.title")}
      </Button>
      <Flex justify="space-between" align="flex-start" gap={16} wrap style={{ marginBottom: 20 }}>
        <div>
          <Flex align="center" gap={12} wrap>
            <Typography.Title level={2} style={{ margin: 0, fontSize: 24 }}>{m.displayName}</Typography.Title>
            <StatusTag status={m.status} />
          </Flex>
          <Typography.Text type="secondary">
            {m.hasShop ? m.contactName : t("merchants.noShop")} · <span dir="ltr">{localMobile(m.account.mobile)}</span>
          </Typography.Text>
        </div>
        {actions}
      </Flex>

      {m.statusReason && (m.status === "rejected" || m.status === "suspended") ? (
        <Alert type={m.status === "rejected" ? "error" : "warning"} showIcon title={`${t("merchant.reason")}: ${m.statusReason}`} style={{ marginBottom: 16 }} />
      ) : null}
      {m.status === "under_review" ? (
        <Alert type="info" showIcon icon={<InfoCircleOutlined />} title={isId ? t("merchant.checklistId") : t("merchant.checklist")} style={{ marginBottom: 16 }} />
      ) : null}

      <Row gutter={[20, 20]}>
        <Col xs={24} lg={11}>
          <Card title={m.hasShop ? t("merchants.shop") : t("merchant.account")}>
            <Descriptions column={1} size="middle" colon={false} labelStyle={{ color: colors.inkMuted, width: 170 }}>
              {m.hasShop ? <Descriptions.Item label={t("merchant.shopName")}>{m.shopNameAr}</Descriptions.Item> : null}
              {m.shopNameEn ? <Descriptions.Item label={t("merchant.shopNameEn")}><span dir="ltr">{m.shopNameEn}</span></Descriptions.Item> : null}
              <Descriptions.Item label={t("merchant.contact")}>{m.contactName}</Descriptions.Item>
              <Descriptions.Item label={t("merchant.mobile")}>
                <Typography.Text copyable={{ text: localMobile(m.account.mobile) }} className="num" style={{ direction: "ltr", unicodeBidi: "isolate" }}>
                  {localMobile(m.account.mobile)}
                </Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label={t("merchant.governorate")}>{m.governorate ?? t("common.none")}</Descriptions.Item>
              <Descriptions.Item label={t("merchant.area")}>{m.area ?? t("common.none")}</Descriptions.Item>
              {m.address ? <Descriptions.Item label={t("merchant.address")}>{m.address}</Descriptions.Item> : null}
              {!isId ? (
                <Descriptions.Item label={t("merchant.registryNo")}>
                  {m.commercialRegistryNumber ? (
                    <Typography.Text copyable className="num" style={{ direction: "ltr", unicodeBidi: "isolate" }}>{m.commercialRegistryNumber}</Typography.Text>
                  ) : (
                    <Typography.Text type="danger">{t("common.none")}</Typography.Text>
                  )}
                </Descriptions.Item>
              ) : null}
              <Descriptions.Item label={t("merchant.taxNo")}>
                {m.taxCardNumber ? <span className="num" dir="ltr">{m.taxCardNumber}</span> : t("common.none")}
              </Descriptions.Item>
              <Descriptions.Item label={t("merchant.joined")}>{when(m.createdAt ?? m.account.createdAt, lang)}</Descriptions.Item>
              {m.reviewedAt ? <Descriptions.Item label={t("merchant.reviewed")}>{when(m.reviewedAt, lang)}</Descriptions.Item> : null}
            </Descriptions>
          </Card>
        </Col>
        <Col xs={24} lg={13}>
          <Card title={t("merchant.documents")}>
            <Typography.Text strong style={{ display: "block", marginBottom: 8 }}>
              {isId ? t("merchant.idPhoto") : t("merchant.registryPhoto")}
            </Typography.Text>
            <ProtectedImage key={isId ? m.files.nationalIdPhoto : m.files.registryPhoto} url={isId ? m.files.nationalIdPhoto : m.files.registryPhoto} height={320} alt={t("merchant.documents")} />
            {m.files.logo || m.files.shopPhotos.length ? (
              <Row gutter={[12, 12]} style={{ marginTop: 16 }}>
                {m.files.logo ? (
                  <Col span={8}>
                    <Typography.Text type="secondary" style={{ display: "block", marginBottom: 6 }}>{t("merchant.logo")}</Typography.Text>
                    <ProtectedImage url={m.files.logo} height={110} alt={t("merchant.logo")} />
                  </Col>
                ) : null}
                {m.files.shopPhotos.map((u, i) => (
                  <Col span={8} key={u}>
                    <Typography.Text type="secondary" style={{ display: "block", marginBottom: 6 }}>{i === 0 ? t("merchant.shopPhotos") : "\u00a0"}</Typography.Text>
                    <ProtectedImage url={u} height={110} alt={t("merchant.shopPhotos")} />
                  </Col>
                ))}
              </Row>
            ) : null}
          </Card>
        </Col>
        {/* What he does in the market: his latest offers, and the way to all of them. Only for an
            approved merchant; the others cannot post. */}
        {m.status === "approved" || m.status === "suspended" ? (
          <Col xs={24}>
            <MerchantOffers merchantId={m.id} />
          </Col>
        ) : null}
      </Row>

      <Modal
        open={!!reasonFor}
        title={reasonFor === "suspend" ? t("merchant.suspendTitle") : t("merchant.rejectTitle")}
        okText={reasonFor === "suspend" ? t("merchant.suspend") : t("merchant.reject")}
        okButtonProps={{ danger: true, loading: act.isPending }}
        cancelText={t("common.cancel")}
        onCancel={() => setReasonFor(null)}
        onOk={() => form.submit()}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">{m.displayName}</Typography.Paragraph>
        <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => reasonFor && act.mutate({ action: reasonFor, reason: v.reason.trim() })}>
          <Form.Item
            name="reason"
            label={t("merchant.reasonLabel")}
            rules={[{ required: true, whitespace: true, min: 2, max: 500, message: t("merchant.reasonReq") }]}
          >
            <Input.TextArea rows={4} placeholder={t("merchant.reasonPh")} showCount maxLength={500} autoFocus />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}

function MerchantOffers({ merchantId }: { merchantId: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const nav = useNavigate();
  const Arrow = lang === "ar" ? ArrowLeftOutlined : ArrowRightOutlined;
  const q = useQuery({ queryKey: ["offers", "merchant", merchantId], queryFn: () => market.posts({ status: "all", merchant: merchantId, page: 1, limit: 5 }) });
  return (
    <Card
      title={<>{t("dash.merchantOffers")} {q.data ? <Typography.Text type="secondary" style={{ fontWeight: 400 }}>({q.data.total})</Typography.Text> : null}</>}
      extra={q.data?.total ? <Button type="link" onClick={() => nav(`/offers?status=all&merchant=${merchantId}`)}>{t("dash.seeOffers")} <Arrow /></Button> : null}
    >
      <List
        loading={q.isLoading}
        dataSource={q.data?.posts ?? []}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("dash.noMerchantOffers")} /> }}
        renderItem={(p) => (
          <List.Item extra={<OfferStatusTag post={p} />}>
            <Flex align="center" gap={10} wrap>
              <OfferTypeTag type={p.type} />
              <Typography.Text strong dir="ltr">{p.brand} {p.model}</Typography.Text>
              <Typography.Text type="secondary">{[p.storage, p.quantity > 1 ? `×${p.quantity}` : null].filter(Boolean).join(" ")}</Typography.Text>
              <PricePill value={p.price} muted={p.status !== "open"} />
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>{ago(p.createdAt, lang)}</Typography.Text>
            </Flex>
          </List.Item>
        )}
      />
    </Card>
  );
}
