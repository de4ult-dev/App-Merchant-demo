import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, AutoComplete, Button, Card, Col, Divider, Drawer, Flex, Form, Input, InputNumber, Row, Select, Space, Table, Tag, Typography } from "antd";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/client";
import { catalog } from "../../api/endpoints";
import type { PhoneModel, PhoneModelInput } from "../../api/types";
import type { Lang } from "../../i18n";
import { ago, when } from "../../lib/format";
import { colors } from "../../theme";
import { ErrorState, errorText } from "../../ui/ErrorState";
import { PageHeader } from "../../ui/PageHeader";

const PAGE = 20;
type FormValues = {
  brand: string; model: string; aliases: string[]; releaseYear: number | null; colours: string[];
  storageOptionsGb: string[]; ramGb: number | null; screen: string; chipset: string; batteryMah: number | null;
  mainCamera: string; os: string; network: string;
};

/** The phone catalog: every model merchants can list and the price tab can show. */
export function Catalog() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const qc = useQueryClient();
  const { message, modal } = App.useApp();
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [brand, setBrand] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<PhoneModel | "new" | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      setTerm(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const brands = useQuery({ queryKey: ["catalog", "brands"], queryFn: catalog.brands, staleTime: 5 * 60_000 });
  const q = useQuery({
    queryKey: ["catalog", "list", term, brand, page],
    queryFn: () => catalog.list({ q: term || undefined, brand, page, limit: PAGE }),
    placeholderData: (prev) => prev,
  });

  const remove = useMutation({
    mutationFn: (id: string) => catalog.remove(id),
    onSuccess: () => {
      message.success(t("catalog.deleted"));
      qc.invalidateQueries({ queryKey: ["catalog"] });
      qc.invalidateQueries({ queryKey: ["pricing"] });
    },
    onError: (e) => message.error(errorText(e, t)),
  });

  const confirmDelete = (m: PhoneModel) =>
    modal.confirm({
      title: t("catalog.deleteConfirm", { name: `${m.brand} ${m.model}` }),
      content: t("catalog.deleteWarn"),
      okText: t("catalog.delete"),
      okButtonProps: { danger: true },
      cancelText: t("common.cancel"),
      onOk: () => remove.mutateAsync(m.id).catch(() => undefined),
    });

  return (
    <>
      <PageHeader
        title={t("catalog.title")}
        sub={t("catalog.sub")}
        extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing("new")}>{t("catalog.add")}</Button>}
      />
      <Card styles={{ body: { padding: 0 } }}>
        <Flex gap={12} wrap style={{ padding: 16, borderBottom: `1px solid ${colors.border}` }}>
          <Input allowClear prefix={<SearchOutlined />} placeholder={t("catalog.search")} value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 340, maxWidth: "100%" }} />
          <Select
            allowClear
            placeholder={t("catalog.allBrands")}
            value={brand}
            onChange={(v) => {
              setBrand(v);
              setPage(1);
            }}
            options={(brands.data ?? []).map((b) => ({ value: b, label: b }))}
            style={{ width: 200 }}
          />
        </Flex>
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <Table<PhoneModel>
            rowKey="id"
            loading={q.isFetching && !q.data}
            dataSource={q.data?.phoneModels ?? []}
            scroll={{ x: 900 }}
            pagination={{ current: page, pageSize: PAGE, total: q.data?.total ?? 0, onChange: setPage, hideOnSinglePage: true, showSizeChanger: false, showTotal: (n) => t("catalog.total", { n }) }}
            columns={[
              {
                title: t("catalog.model"),
                key: "model",
                render: (_, m) => (
                  <div dir="ltr" style={{ textAlign: "start" }}>
                    <div style={{ fontWeight: 600 }}>{m.brand} {m.model}</div>
                    {m.aliases.length ? <Typography.Text type="secondary" style={{ fontSize: 13 }}><bdi>{m.aliases.join("، ")}</bdi></Typography.Text> : null}
                  </div>
                ),
              },
              { title: t("catalog.storage"), key: "storage", render: (_, m) => <span className="num">{m.specs.storageOptionsGb.join(" / ") || t("common.none")}</span> },
              {
                title: t("catalog.colours"),
                key: "colours",
                render: (_, m) => (m.colours.length ? <Space size={4} wrap>{m.colours.map((c) => <Tag key={c} style={{ marginInlineEnd: 0 }}>{c}</Tag>)}</Space> : t("common.none")),
              },
              { title: t("catalog.year"), key: "year", render: (_, m) => <span className="num">{m.releaseYear ?? t("common.none")}</span> },
              { title: t("catalog.updated"), key: "updated", render: (_, m) => <span title={when(m.updatedAt, lang)}>{ago(m.updatedAt, lang)}</span> },
              {
                key: "actions",
                width: 110,
                render: (_, m) => (
                  <Space>
                    <Button type="text" icon={<EditOutlined />} aria-label={t("catalog.edit")} onClick={() => setEditing(m)} />
                    <Button type="text" danger icon={<DeleteOutlined />} aria-label={t("catalog.delete")} onClick={() => confirmDelete(m)} />
                  </Space>
                ),
              },
            ]}
            onRow={(m) => ({ onDoubleClick: () => setEditing(m) })}
          />
        )}
      </Card>
      <ModelDrawer model={editing} brands={brands.data ?? []} onClose={() => setEditing(null)} />
    </>
  );
}

function toForm(m: PhoneModel | null): FormValues {
  return {
    brand: m?.brand ?? "", model: m?.model ?? "", aliases: m?.aliases ?? [], releaseYear: m?.releaseYear ?? null, colours: m?.colours ?? [],
    storageOptionsGb: (m?.specs.storageOptionsGb ?? []).map(String), ramGb: m?.specs.ramGb ?? null, screen: m?.specs.screen ?? "",
    chipset: m?.specs.chipset ?? "", batteryMah: m?.specs.batteryMah ?? null, mainCamera: m?.specs.mainCamera ?? "", os: m?.specs.os ?? "",
    network: m?.specs.network ?? "",
  };
}

function fromForm(v: FormValues): PhoneModelInput {
  const text = (s: string) => (s?.trim() ? s.trim() : null);
  return {
    brand: v.brand.trim(),
    model: v.model.trim(),
    aliases: (v.aliases ?? []).map((a) => a.trim()).filter(Boolean),
    // Empty numbers are left out rather than sent as null, which the API's number checks may reject.
    releaseYear: v.releaseYear ?? undefined,
    colours: (v.colours ?? []).map((c) => c.trim()).filter(Boolean),
    specs: {
      storageOptionsGb: [...new Set((v.storageOptionsGb ?? []).map((x) => parseInt(String(x), 10)).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b),
      ramGb: v.ramGb ?? undefined,
      screen: text(v.screen), chipset: text(v.chipset), batteryMah: v.batteryMah ?? undefined, mainCamera: text(v.mainCamera), os: text(v.os), network: text(v.network),
    },
  };
}

function ModelDrawer({ model, brands, onClose }: { model: PhoneModel | "new" | null; brands: string[]; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const { message } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  const existing = model && model !== "new" ? model : null;

  useEffect(() => {
    if (model) form.setFieldsValue(toForm(existing));
  }, [model, existing, form]);

  const save = useMutation({
    mutationFn: (v: FormValues) => (existing ? catalog.update(existing.id, fromForm(v)) : catalog.create(fromForm(v))),
    onSuccess: () => {
      message.success(t("catalog.saved"));
      qc.invalidateQueries({ queryKey: ["catalog"] });
      qc.invalidateQueries({ queryKey: ["pricing"] });
      onClose();
    },
    onError: (e) => message.error(e instanceof ApiError && e.code === "PHONE_MODEL_EXISTS" ? t("catalog.exists") : errorText(e, t)),
  });

  const req = [{ required: true, whitespace: true, message: t("catalog.required") }];
  return (
    <Drawer
      open={!!model}
      onClose={onClose}
      size={560}
      placement={i18n.language === "ar" ? "left" : "right"}
      title={existing ? t("catalog.editTitle", { name: `${existing.brand} ${existing.model}` }) : t("catalog.newTitle")}
      destroyOnHidden
      extra={
        <Button type="primary" loading={save.isPending} onClick={() => form.submit()}>
          {t("common.save")}
        </Button>
      }
    >
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
        <Typography.Text strong>{t("catalog.basics")}</Typography.Text>
        <Row gutter={12} style={{ marginTop: 12 }}>
          <Col span={12}>
            <Form.Item name="brand" label={t("catalog.brand")} rules={req}>
              <AutoComplete options={brands.map((b) => ({ value: b }))} filterOption={(input, o) => String(o?.value).toLowerCase().includes(input.toLowerCase())}>
                <Input style={{ direction: "ltr" }} placeholder="Samsung" />
              </AutoComplete>
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="model" label={t("catalog.model")} rules={req}>
              <Input style={{ direction: "ltr" }} placeholder="Galaxy A56" />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="aliases" label={t("catalog.aliases")} extra={t("catalog.aliasesHelp")}>
          <Select mode="tags" open={false} suffixIcon={null} tokenSeparators={[",", "،"]} />
        </Form.Item>
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="releaseYear" label={t("catalog.year")}>
              <InputNumber min={2000} max={2100} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="storageOptionsGb" label={t("catalog.storage")} extra={t("catalog.storageHelp")}>
              <Select mode="tags" open={false} suffixIcon={null} tokenSeparators={[",", " ", "/"]} placeholder="128, 256" />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="colours" label={t("catalog.colours")} extra={t("catalog.coloursHelp")}>
          <Select mode="tags" open={false} suffixIcon={null} tokenSeparators={[",", "،"]} placeholder="كحلي، أبيض" />
        </Form.Item>
        <Divider />
        <Typography.Text strong>{t("catalog.specs")}</Typography.Text>
        <Row gutter={12} style={{ marginTop: 12 }}>
          <Col span={12}><Form.Item name="ramGb" label={t("catalog.ram")}><InputNumber min={1} max={64} style={{ width: "100%" }} /></Form.Item></Col>
          <Col span={12}><Form.Item name="batteryMah" label={t("catalog.battery")}><InputNumber min={500} max={20000} style={{ width: "100%" }} /></Form.Item></Col>
          <Col span={24}><Form.Item name="screen" label={t("catalog.screen")}><Input style={{ direction: "ltr" }} placeholder='6.6" AMOLED, 120Hz' /></Form.Item></Col>
          <Col span={12}><Form.Item name="chipset" label={t("catalog.chipset")}><Input style={{ direction: "ltr" }} placeholder="Exynos 1580" /></Form.Item></Col>
          <Col span={12}><Form.Item name="mainCamera" label={t("catalog.camera")}><Input style={{ direction: "ltr" }} placeholder="50MP + 12MP + 5MP" /></Form.Item></Col>
          <Col span={12}><Form.Item name="os" label={t("catalog.os")}><Input style={{ direction: "ltr" }} placeholder="Android 15" /></Form.Item></Col>
          <Col span={12}><Form.Item name="network" label={t("catalog.network")}><Input style={{ direction: "ltr" }} placeholder="5G" /></Form.Item></Col>
        </Row>
      </Form>
    </Drawer>
  );
}
