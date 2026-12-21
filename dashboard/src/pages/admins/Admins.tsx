import { CrownOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Card, Checkbox, Form, Input, Modal, Result, Space, Table, Tag, Typography } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/client";
import { admins } from "../../api/endpoints";
import type { AdminAccount, Permission } from "../../api/types";
import { PERMISSIONS } from "../../api/types";
import type { Lang } from "../../i18n";
import { intlMobile, localMobile, when } from "../../lib/format";
import { useAuth } from "../../state/auth";
import { colors } from "../../theme";
import { ErrorState, errorText } from "../../ui/ErrorState";
import { PageHeader } from "../../ui/PageHeader";

/** Admins & permissions: the super admin decides who looks after what. */
export function Admins() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { user } = useAuth();
  const [editing, setEditing] = useState<AdminAccount | "new" | null>(null);
  const q = useQuery({ queryKey: ["admins"], queryFn: admins.list, enabled: user?.role === "super_admin" });

  if (user?.role !== "super_admin") return <Result status="403" title={t("denied.title")} subTitle={t("admins.onlySuper")} />;

  return (
    <>
      <PageHeader title={t("admins.title")} sub={t("admins.sub")} extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing("new")}>{t("admins.add")}</Button>} />
      <Card styles={{ body: { padding: 0 } }}>
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <Table<AdminAccount>
            rowKey="id"
            loading={q.isLoading}
            dataSource={q.data?.admins ?? []}
            pagination={false}
            scroll={{ x: 760 }}
            columns={[
              {
                title: t("admins.name"),
                key: "name",
                render: (_, a) => (
                  <Space>
                    {a.role === "super_admin" ? <CrownOutlined style={{ color: colors.accent }} /> : null}
                    <span style={{ fontWeight: 600 }}>{a.name ?? t("common.none")}</span>
                  </Space>
                ),
              },
              { title: t("admins.mobile"), key: "mobile", render: (_, a) => <span dir="ltr" className="num">{localMobile(a.mobile)}</span> },
              {
                title: t("admins.perms"),
                key: "perms",
                render: (_, a) =>
                  a.role === "super_admin" ? (
                    <Typography.Text type="secondary">{t("admins.superNote")}</Typography.Text>
                  ) : a.permissions.length ? (
                    <Space size={4} wrap>{a.permissions.filter((p) => PERMISSIONS.includes(p)).map((p) => <Tag key={p} style={{ marginInlineEnd: 0 }}>{t(`perms.${p}`)}</Tag>)}</Space>
                  ) : (
                    <Typography.Text type="danger">{t("admins.noPerms")}</Typography.Text>
                  ),
              },
              { title: t("admins.since"), key: "since", render: (_, a) => when(a.createdAt, lang) },
              {
                key: "edit",
                width: 160,
                render: (_, a) => (a.role === "super_admin" ? null : <Button icon={<EditOutlined />} onClick={() => setEditing(a)}>{t("admins.edit")}</Button>),
              },
            ]}
          />
        )}
      </Card>
      <AdminModal item={editing} onClose={() => setEditing(null)} />
    </>
  );
}

type Values = { name: string; mobile: string; permissions: Permission[] };

function AdminModal({ item, onClose }: { item: AdminAccount | "new" | null; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const existing = item && item !== "new" ? item : null;

  const save = useMutation({
    mutationFn: (v: Values) =>
      existing ? admins.setPermissions(existing.id, v.permissions) : admins.create({ mobile: intlMobile(v.mobile.replace(/\D/g, "")), name: v.name?.trim() || undefined, permissions: v.permissions }),
    onSuccess: () => {
      message.success(existing ? t("admins.saved") : t("admins.added"));
      qc.invalidateQueries({ queryKey: ["admins"] });
      onClose();
    },
    onError: (e) => message.error(e instanceof ApiError && e.code === "ADMIN_EXISTS" ? t("admins.exists") : errorText(e, t)),
  });

  return (
    <Modal
      open={!!item}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText={t("common.save")}
      cancelText={t("common.cancel")}
      confirmLoading={save.isPending}
      title={existing ? t("admins.editTitle", { name: existing.name ?? localMobile(existing.mobile) }) : t("admins.newTitle")}
      destroyOnHidden
      afterOpenChange={(open) => open && form.setFieldsValue({ name: existing?.name ?? "", mobile: localMobile(existing?.mobile), permissions: existing?.permissions ?? [] })}
    >
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
        {!existing ? (
          <>
            <Form.Item name="name" label={t("admins.name")}>
              <Input maxLength={80} />
            </Form.Item>
            <Form.Item
              name="mobile"
              label={t("admins.mobile")}
              rules={[{ required: true, pattern: /^01\d{9}$/, message: t("login.invalid") }]}
            >
              <Input style={{ direction: "ltr" }} inputMode="numeric" maxLength={11} placeholder="01xxxxxxxxx" />
            </Form.Item>
            <Alert type="warning" showIcon title={t("admins.warnMerchant")} style={{ marginBottom: 16 }} />
          </>
        ) : null}
        <Form.Item
          name="permissions"
          label={t("admins.perms")}
          rules={existing ? [] : [{ required: true, type: "array", min: 1, message: t("admins.pickOne") }]}
        >
          <Checkbox.Group style={{ display: "flex", flexDirection: "column", gap: 10 }} options={PERMISSIONS.map((p) => ({ value: p, label: t(`perms.${p}`) }))} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
