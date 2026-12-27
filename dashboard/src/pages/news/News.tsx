import { DeleteOutlined, EditOutlined, PictureOutlined, PlusOutlined, SendOutlined, StarFilled, StarOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Card, Col, Drawer, Flex, Form, Input, Row, Segmented, Select, Space, Table, Tag, Tooltip, Typography, Upload } from "antd";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { API_URL } from "../../api/client";
import { catalog, news } from "../../api/endpoints";
import type { Announcement, AnnouncementInput, NewsAudience, NewsCategory } from "../../api/types";
import { NEWS_CATEGORIES } from "../../api/types";
import type { Lang } from "../../i18n";
import { ago, when } from "../../lib/format";
import { colors } from "../../theme";
import { ErrorState, errorText } from "../../ui/ErrorState";
import { PageHeader } from "../../ui/PageHeader";
import { ProtectedImage } from "../../ui/ProtectedImage";

type Filter = "all" | "draft" | "published";
const PAGE = 20;
const coverUrl = (key: string) => `${API_URL}/api/files/${key}`;

/** News: write, publish, edit and delete what merchants read on the news tab (screens 08, 09). */
export function News() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const qc = useQueryClient();
  const { message, modal } = App.useApp();
  const [status, setStatus] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Announcement | "new" | null>(null);

  const q = useQuery({ queryKey: ["news", status, page], queryFn: () => news.list({ status, page, limit: PAGE }), placeholderData: (p) => p });
  const done = (key: string) => () => {
    message.success(t(key));
    qc.invalidateQueries({ queryKey: ["news"] });
  };
  const publish = useMutation({ mutationFn: news.publish, onSuccess: done("news.publishedOk"), onError: (e) => message.error(errorText(e, t)) });
  // The app shows one announcement in its header: the one starred here, until it is changed.
  const pin = useMutation({
    mutationFn: (v: { id: string; on: boolean }) => (v.on ? news.feature(v.id) : news.unfeature(v.id)),
    onSuccess: (_res, v) => {
      qc.invalidateQueries({ queryKey: ["news"] });
      message.success(v.on ? t("news.pinned") : t("news.unpinned"));
    },
    onError: (e) => message.error(errorText(e, t)),
  });

  const remove = useMutation({ mutationFn: news.remove, onSuccess: done("news.deleted"), onError: (e) => message.error(errorText(e, t)) });

  return (
    <>
      <PageHeader title={t("news.title")} sub={t("news.sub")} extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing("new")}>{t("news.write")}</Button>} />
      <Card styles={{ body: { padding: 0 } }}>
        <div style={{ padding: 16, borderBottom: `1px solid ${colors.border}` }}>
          <Segmented<Filter>
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={(["all", "draft", "published"] as Filter[]).map((f) => ({ value: f, label: t(`news.${f}`) }))}
          />
        </div>
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <Table<Announcement>
            rowKey="id"
            loading={q.isFetching && !q.data}
            dataSource={q.data?.announcements ?? []}
            locale={{ emptyText: t("news.none") }}
            scroll={{ x: 860 }}
            pagination={{ current: page, pageSize: PAGE, total: q.data?.total ?? 0, onChange: setPage, hideOnSinglePage: true, showSizeChanger: false }}
            onRow={(a) => ({ onDoubleClick: () => setEditing(a) })}
            columns={[
              {
                title: t("news.titleLabel"),
                key: "title",
                render: (_, a) => (
                  <Flex gap={12} align="center">
                    <div style={{ width: 64, flexShrink: 0 }}>
                      {a.coverKey ? <ProtectedImage url={coverUrl(a.coverKey)} height={44} alt="" /> : <CoverPlaceholder category={a.category} />}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600 }}>
                        {a.title}
                        {a.featured ? <Tag color="gold" style={{ marginInlineStart: 8 }}>{t("news.inHeader")}</Tag> : null}
                      </div>
                      <Typography.Text type="secondary" ellipsis style={{ fontSize: 13, maxWidth: 420, display: "block" }}>{a.body}</Typography.Text>
                    </div>
                  </Flex>
                ),
              },
              { title: t("news.category"), key: "cat", render: (_, a) => <Tag style={{ marginInlineEnd: 0 }}>{t(`news.${a.category}`)}</Tag> },
              {
                title: t("merchants.status"),
                key: "status",
                render: (_, a) =>
                  a.status === "published" ? (
                    <Tag color="success" style={{ marginInlineEnd: 0 }}>{t("news.published")}</Tag>
                  ) : (
                    <Tag style={{ marginInlineEnd: 0, background: colors.accentSoft, borderColor: "transparent", color: colors.onAccent }}>{t("news.draft")}</Tag>
                  ),
              },
              {
                title: t("pricing.when"),
                key: "when",
                render: (_, a) => {
                  const at = a.publishedAt ?? a.updatedAt;
                  return <span title={when(at, lang)}>{ago(at, lang)}</span>;
                },
              },
              {
                key: "header",
                width: 64,
                title: t("news.headerCol"),
                render: (_, a) =>
                  a.status === "published" ? (
                    <Tooltip title={a.featured ? t("news.unpinHeader") : t("news.pinHeader")}>
                      <Button
                        size="small"
                        type={a.featured ? "primary" : "text"}
                        loading={pin.isPending && pin.variables?.id === a.id}
                        icon={a.featured ? <StarFilled /> : <StarOutlined />}
                        aria-label={a.featured ? t("news.unpinHeader") : t("news.pinHeader")}
                        onClick={() => pin.mutate({ id: a.id, on: !a.featured })}
                      />
                    </Tooltip>
                  ) : null,
              },
              {
                key: "actions",
                width: 200,
                render: (_, a) => (
                  <Space>
                    {a.status === "draft" ? (
                      <Button
                        size="small"
                        type="primary"
                        icon={<SendOutlined style={{ transform: lang === "ar" ? "scaleX(-1)" : undefined }} />}
                        onClick={() =>
                          modal.confirm({
                            title: t("news.publishConfirm", { t: a.title }),
                            okText: t("news.publish"),
                            cancelText: t("common.cancel"),
                            onOk: () => publish.mutateAsync(a.id).catch(() => undefined),
                          })
                        }
                      >
                        {t("news.publish")}
                      </Button>
                    ) : null}
                    <Button size="small" type="text" icon={<EditOutlined />} aria-label={t("news.edit")} onClick={() => setEditing(a)} />
                    <Button
                      size="small"
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label={t("news.delete")}
                      onClick={() =>
                        modal.confirm({
                          title: t("news.deleteConfirm", { t: a.title }),
                          okText: t("news.delete"),
                          okButtonProps: { danger: true },
                          cancelText: t("common.cancel"),
                          onOk: () => remove.mutateAsync(a.id).catch(() => undefined),
                        })
                      }
                    />
                  </Space>
                ),
              },
            ]}
          />
        )}
      </Card>
      <Editor item={editing} onClose={() => setEditing(null)} />
    </>
  );
}

const TINT: Record<NewsCategory, string> = { releases: "#E6EDF7", market: "#FDF3D7", rules: "#ECEEF2", tips: "#E3F3EE" };
function CoverPlaceholder({ category, height = 44 }: { category: NewsCategory; height?: number }) {
  return (
    <div style={{ height, borderRadius: 8, background: TINT[category], display: "grid", placeItems: "center", color: colors.inkSubtle }}>
      <PictureOutlined />
    </div>
  );
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

type Values = { title: string; body: string; category: NewsCategory; audience: NewsAudience; models: string[] };

function Editor({ item, onClose }: { item: Announcement | "new" | null; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const existing = item && item !== "new" ? item : null;
  const [coverKey, setCoverKey] = useState<string | null>(null);
  // Reset the cover when the editor opens for another item.
  const [openedFor, setOpenedFor] = useState(item);
  if (openedFor !== item) {
    setOpenedFor(item);
    setCoverKey(existing?.coverKey ?? null);
  }
  const [uploading, setUploading] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const watched = Form.useWatch([], form) as Values | undefined;

  useEffect(() => {
    if (!item) return;
    form.setFieldsValue({
      title: existing?.title ?? "",
      body: existing?.body ?? "",
      category: existing?.category ?? "market",
      audience: existing?.audience ?? "all",
      models: existing?.models ?? [],
    });
  }, [item, existing, form]);

  const models = useQuery({
    queryKey: ["catalog", "pick", modelSearch],
    queryFn: () => catalog.list({ q: modelSearch || undefined, page: 1, limit: 20 }),
    enabled: !!item,
  });

  const save = useMutation({
    mutationFn: async ({ v, publishNow }: { v: Values; publishNow: boolean }) => {
      const body: AnnouncementInput = { ...v, title: v.title.trim(), body: v.body.trim(), // An empty key takes a removed cover off an existing story.
        coverKey: coverKey ?? (existing?.coverKey ? "" : undefined) };
      const saved = existing ? await news.update(existing.id, body) : await news.create(body);
      if (publishNow && saved.announcement.status !== "published") await news.publish(saved.announcement.id);
      return publishNow;
    },
    onSuccess: (published) => {
      message.success(t(published ? "news.publishedOk" : "news.saved"));
      qc.invalidateQueries({ queryKey: ["news"] });
      onClose();
    },
    onError: (e) => message.error(errorText(e, t)),
  });

  const submit = (publishNow: boolean) => form.validateFields().then((v) => save.mutate({ v, publishNow }));
  const req = [{ required: true, whitespace: true, message: t("catalog.required") }];
  const isPublished = existing?.status === "published";

  return (
    <Drawer
      open={!!item}
      onClose={onClose}
      size={880}
      placement={i18n.language === "ar" ? "left" : "right"}
      title={existing ? t("news.editTitle") : t("news.newTitle")}
      destroyOnHidden
      extra={
        <Space>
          {!isPublished ? <Button onClick={() => submit(false)} loading={save.isPending}>{t("news.saveDraft")}</Button> : null}
          <Button type="primary" onClick={() => submit(!isPublished)} loading={save.isPending}>
            {isPublished ? t("common.save") : t("news.publishNow")}
          </Button>
        </Space>
      }
    >
      <Row gutter={24}>
        <Col xs={24} lg={14}>
          <Form form={form} layout="vertical" requiredMark={false}>
            <Form.Item name="title" label={t("news.titleLabel")} rules={req}>
              <Input maxLength={160} showCount />
            </Form.Item>
            <Row gutter={12}>
              <Col span={12}>
                <Form.Item name="category" label={t("news.category")}>
                  <Select options={NEWS_CATEGORIES.map((c) => ({ value: c, label: t(`news.${c}`) }))} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="audience" label={t("news.audience")}>
                  <Select options={(["all", "merchants", "users"] as NewsAudience[]).map((a) => ({ value: a, label: t(`news.aud_${a}`) }))} />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item label={t("news.cover")} extra={t("news.coverHelp")}>
              <Flex gap={12} align="center">
                {coverKey ? (
                  <div style={{ width: 160 }}><ProtectedImage key={coverKey} url={coverUrl(coverKey)} height={90} alt="" /></div>
                ) : null}
                <Upload
                  accept="image/*"
                  showUploadList={false}
                  beforeUpload={async (file) => {
                    setUploading(true);
                    try {
                      const data = await readAsBase64(file);
                      const res = await news.cover(data, file.type || "image/jpeg", file.name);
                      setCoverKey(res.key);
                    } catch (e) {
                      message.error(errorText(e, t));
                    } finally {
                      setUploading(false);
                    }
                    return false;
                  }}
                >
                  <Button icon={<PictureOutlined />} loading={uploading}>{t("news.upload")}</Button>
                </Upload>
                {coverKey ? <Button type="link" danger onClick={() => setCoverKey(null)}>{t("news.removeCover")}</Button> : null}
              </Flex>
            </Form.Item>
            <Form.Item name="body" label={t("news.bodyLabel")} extra={t("news.bodyHelp")} rules={req}>
              <Input.TextArea autoSize={{ minRows: 8, maxRows: 20 }} maxLength={5000} showCount />
            </Form.Item>
            <Form.Item name="models" label={t("news.models")} extra={t("news.modelsHelp")}>
              <Select
                mode="multiple"
                showSearch
                filterOption={false}
                onSearch={setModelSearch}
                loading={models.isFetching}
                options={(models.data?.phoneModels ?? []).map((m) => ({ value: m.id, label: `${m.brand} ${m.model}` }))}
                maxCount={6}
              />
            </Form.Item>
          </Form>
        </Col>
        <Col xs={24} lg={10}>
          <Typography.Text type="secondary">{t("news.preview")}</Typography.Text>
          <Card style={{ marginTop: 8, overflow: "hidden" }} styles={{ body: { padding: 0 } }}>
            {coverKey ? (
              <ProtectedImage key={`p-${coverKey}`} url={coverUrl(coverKey)} height={150} alt="" />
            ) : (
              <CoverPlaceholder category={watched?.category ?? "market"} height={150} />
            )}
            <div style={{ padding: 16 }}>
              <Tag style={{ marginInlineEnd: 0 }}>{t(`news.${watched?.category ?? "market"}`)}</Tag>
              <Typography.Title level={5} style={{ margin: "8px 0 4px" }}>{watched?.title || "—"}</Typography.Title>
              {(watched?.body ?? "").split(/\n{2,}/).filter(Boolean).slice(0, 3).map((p, i) => (
                <Typography.Paragraph key={i} style={{ marginBottom: 8, color: colors.inkMuted }} ellipsis={{ rows: 3 }}>{p}</Typography.Paragraph>
              ))}
            </div>
          </Card>
        </Col>
      </Row>
    </Drawer>
  );
}
