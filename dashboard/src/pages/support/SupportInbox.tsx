import {
  ArrowLeftOutlined, ArrowRightOutlined, AudioOutlined, CloseOutlined, DeleteOutlined, MessageOutlined, PictureOutlined,
  SearchOutlined, SendOutlined, ShopOutlined, StopOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Badge, Button, Card, Empty, Flex, Grid, Input, List, Popconfirm, Spin, Tooltip, Typography } from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";

import { support } from "../../api/endpoints";
import type { SupportMessage } from "../../api/types";
import type { Lang } from "../../i18n";
import { ago, localMobile, toLatin, when } from "../../lib/format";
import { colors } from "../../theme";
import { AuthAvatar } from "../../ui/AuthAvatar";
import { ErrorState, errorText } from "../../ui/ErrorState";
import { useFillHeight } from "../../layout/Shell";
import { AuthAudio } from "../../ui/market";
import { ProtectedImage } from "../../ui/ProtectedImage";

/** Four per message, the same ceiling the backend keeps. */
const MAX_FILES = 4;
const MAX_IMAGE = 12 * 1024 * 1024;
const MAX_AUDIO = 10 * 1024 * 1024;

type Pending = { key: string; kind: "image" | "audio"; preview?: string };

/**
 * Support inbox: one row per merchant who wrote (screen 30 on their side), and the reply box.
 * The page is a column that fills the window: the list scrolls on its own, the thread takes the
 * rest, and only the messages inside it scroll, so the reply box never leaves the screen.
 */
export function SupportInbox() {
  // This is the one page that takes the window: the list and the thread fill it, nothing else scrolls.
  useFillHeight();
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
    return all.filter((x) => (x.name ?? "").toLowerCase().includes(s) || (x.shopName ?? "").toLowerCase().includes(s) || (digits.length >= 3 && (x.mobile ?? "").includes(digits)));
  }, [threads.data, search]);

  const current = threads.data?.threads.find((x) => x.userId === userId);
  // On a phone-sized screen show one pane at a time.
  const wide = Boolean(screens.md);
  const showList = wide || !userId;
  const showThread = wide || !!userId;

  return (
    // No title block: the inbox starts at the panes, which take the window from the first pixel.
    <Flex vertical style={{ flex: 1, minHeight: 0 }}>
      <Flex gap={16} align="stretch" style={{ flex: 1, minHeight: 0 }}>
        {showList ? (
          <Card
            style={{
              flex: wide ? `0 0 ${screens.xl ? 360 : 300}px` : 1, minWidth: 0, minHeight: 0,
              display: "flex", flexDirection: "column",
            }}
            styles={{ body: { padding: 0, flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } }}
          >
            <div style={{ padding: 12, borderBottom: `1px solid ${colors.border}`, flexShrink: 0 }}>
              <Input allowClear prefix={<SearchOutlined />} placeholder={t("support.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {threads.isError ? (
              <ErrorState error={threads.error} onRetry={() => threads.refetch()} />
            ) : (
              <div style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
                <List
                  loading={threads.isLoading}
                  dataSource={list}
                  split={false}
                  locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("support.empty")} style={{ marginTop: 40 }} /> }}
                  renderItem={(x) => {
                    const awaiting = x.lastFrom === "merchant";
                    const active = x.userId === userId;
                    return (
                      <List.Item
                        onClick={() => nav(`/support/${x.userId}`)}
                        style={{
                          cursor: "pointer", padding: "10px 14px", margin: 0,
                          background: active ? colors.primarySoft : undefined,
                          borderInlineStart: `3px solid ${active ? colors.primary : "transparent"}`,
                        }}
                      >
                        <List.Item.Meta
                          avatar={
                            <Badge dot={awaiting} color={colors.accent} offset={[-2, 34]}>
                              <AuthAvatar url={x.logo} size={42} />
                            </Badge>
                          }
                          title={
                            <Flex justify="space-between" gap={8}>
                              <span style={{ fontWeight: awaiting ? 700 : 500 }}>{x.shopName ?? x.name ?? localMobile(x.mobile)}</span>
                              <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: "nowrap" }}>{ago(x.lastAt, lang)}</Typography.Text>
                            </Flex>
                          }
                          description={
                            <Typography.Text type="secondary" ellipsis style={{ display: "block", maxWidth: "100%" }}>
                              {x.lastFrom === "support" ? `${t("support.you")}: ` : ""}
                              {x.lastMessage || t("support.file")}
                            </Typography.Text>
                          }
                        />
                      </List.Item>
                    );
                  }}
                />
              </div>
            )}
          </Card>
        ) : null}

        {showThread ? (
          <Card
            style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}
            styles={{ body: { padding: 0, flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } }}
          >
            {userId ? (
              <Thread
                key={userId}
                userId={userId}
                merchantId={current?.merchantId ?? null}
                title={current?.shopName ?? current?.name ?? localMobile(current?.mobile) ?? ""}
                mobile={current?.mobile ?? null}
                logo={current?.logo ?? null}
                onBack={wide ? undefined : () => nav("/support")}
                lang={lang}
              />
            ) : (
              <Flex align="center" justify="center" style={{ flex: 1 }}>
                <Empty description={t("support.pick")} />
              </Flex>
            )}
          </Card>
        ) : null}
      </Flex>
    </Flex>
  );
}

function Thread({ userId, merchantId, title, mobile, logo, onBack, lang }: {
  userId: string; merchantId: string | null; title: string; mobile: string | null; logo: string | null; onBack?: () => void; lang: Lang;
}) {
  const nav = useNavigate();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { message } = App.useApp();
  const q = useQuery({ queryKey: ["support", "thread", userId], queryFn: () => support.thread(userId), refetchInterval: 15_000 });
  const scroll = useRef<HTMLDivElement>(null);
  const [replyTo, setReplyTo] = useState<SupportMessage | null>(null);

  const messages = q.data?.messages ?? [];

  // New messages land at the bottom, where the reader already is.
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [messages.length]);

  const remove = useMutation({
    mutationFn: (messageId: string) => support.remove(userId, messageId),
    onSuccess: (_res, messageId) => {
      qc.setQueryData<{ count: number; messages: SupportMessage[] }>(["support", "thread", userId], (d) =>
        d ? { count: d.count, messages: d.messages.map((m) => (m.id === messageId ? { ...m, deleted: true, deletedAt: new Date().toISOString(), body: "", attachments: [] } : m)) } : d,
      );
      qc.invalidateQueries({ queryKey: ["support", "threads"] });
    },
    onError: (e) => message.error(errorText(e, t)),
  });

  return (
    <>
      <Flex align="center" gap={10} style={{ padding: "10px 16px", borderBottom: `1px solid ${colors.border}`, flexShrink: 0 }}>
        {onBack ? <Button type="text" icon={lang === "ar" ? <ArrowLeftOutlined /> : <ArrowRightOutlined />} onClick={onBack} aria-label={t("common.back")} /> : null}
        <AuthAvatar url={logo} size={40} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title || t("common.none")}</div>
          {mobile ? (
            <Typography.Text type="secondary" style={{ fontSize: 13 }} dir="ltr">{localMobile(mobile)}</Typography.Text>
          ) : null}
        </div>
        {merchantId ? <Button icon={<ShopOutlined />} onClick={() => nav(`/merchants/${merchantId}`)}>{t("support.openMerchant")}</Button> : null}
      </Flex>

      <div ref={scroll} style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 16, background: colors.page }}>
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
        {q.isLoading ? <Flex justify="center" style={{ padding: 24 }}><Spin /></Flex> : null}
        {messages.map((m) => (
          <Bubble
            key={m.id}
            m={m}
            shopName={title}
            lang={lang}
            onReply={() => setReplyTo(m)}
            onDelete={() => remove.mutate(m.id)}
            deleting={remove.isPending && remove.variables === m.id}
          />
        ))}
      </div>

      <Composer userId={userId} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} />
    </>
  );
}

function Bubble({ m, shopName, lang, onReply, onDelete, deleting }: {
  m: SupportMessage; shopName: string; lang: Lang; onReply: () => void; onDelete: () => void; deleting: boolean;
}) {
  const { t } = useTranslation();
  const mine = m.from === "support";
  const who = mine ? t("support.you") : shopName || t("support.merchantSaid");

  return (
    <Flex justify={mine ? "flex-end" : "flex-start"} style={{ marginBottom: 10 }}>
      <div
        style={{
          maxWidth: "78%", minWidth: 150, padding: "8px 12px", borderRadius: 16,
          background: mine ? colors.bubbleIn : colors.surface, boxShadow: "0 1px 1px rgba(15,27,45,0.06)",
        }}
      >
        <Flex align="center" justify="space-between" gap={8} style={{ marginBottom: 2 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: mine ? colors.primary : colors.inkMuted }}>{who}</span>
          <Flex gap={0} align="center">
            {!m.deleted ? (
              <Tooltip title={t("support.reply")}>
                <Button type="text" size="small" icon={<MessageOutlined />} onClick={onReply} aria-label={t("support.reply")} />
              </Tooltip>
            ) : null}
            {/* Only the admin's own words: the merchant's messages stay where they are. */}
            {mine && !m.deleted ? (
              <Popconfirm
                title={t("support.deleteConfirm")}
                okText={t("support.delete")}
                cancelText={t("common.cancel")}
                okButtonProps={{ danger: true }}
                onConfirm={onDelete}
              >
                <Button type="text" size="small" danger loading={deleting} icon={<DeleteOutlined />} aria-label={t("support.delete")} />
              </Popconfirm>
            ) : null}
          </Flex>
        </Flex>

        {m.replyTo ? (
          <div style={{ borderInlineStart: `3px solid ${colors.primary}`, background: colors.primarySoft, borderRadius: 8, padding: "4px 10px", marginBottom: 6 }}>
            <Typography.Text strong style={{ fontSize: 12, color: colors.primary }}>
              {t("support.quoteFrom", { name: m.replyTo.from === "support" ? t("support.you") : shopName || t("support.merchantSaid") })}
            </Typography.Text>
            <Typography.Paragraph dir="auto" type="secondary" ellipsis={{ rows: 2 }} style={{ margin: 0, fontSize: 13 }}>
              {m.replyTo.deleted ? t("support.deleted") : m.replyTo.body || t("support.file")}
            </Typography.Paragraph>
          </div>
        ) : null}

        {m.deleted ? (
          <Typography.Text type="secondary" italic>{t("support.deleted")}</Typography.Text>
        ) : (
          <>
            {(m.attachments ?? []).map((a) =>
              a.kind === "audio" ? (
                <div key={a.key} style={{ marginBottom: 4 }}><AuthAudio url={a.url} /></div>
              ) : (
                <div key={a.key} style={{ marginBottom: 6, maxWidth: 260 }}>
                  <ProtectedImage url={a.url} height={180} alt={t("support.image")} />
                </div>
              ),
            )}
            {m.body ? (
              <Typography.Paragraph dir="auto" style={{ margin: 0, whiteSpace: "pre-wrap", textAlign: "start" }}>{m.body}</Typography.Paragraph>
            ) : null}
          </>
        )}

        <Tooltip title={when(m.createdAt, lang)}>
          <Typography.Text type="secondary" className="num" style={{ fontSize: 12, display: "block", marginTop: 2, textAlign: "end" }} dir="ltr">
            {toLatin(new Date(m.createdAt).toLocaleTimeString(lang === "ar" ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit" }))}
          </Typography.Text>
        </Tooltip>
      </div>
    </Flex>
  );
}

/** The reply box: words, up to four files, a voice note recorded here, and the quote it answers. */
function Composer({ userId, replyTo, onCancelReply }: { userId: string; replyTo: SupportMessage | null; onCancelReply: () => void }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(0);
  const [recording, setRecording] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const send = useMutation({
    mutationFn: (v: { body: string; keys: string[] }) =>
      support.reply(userId, v.body, v.keys.length ? v.keys : undefined, replyTo?.id),
    onSuccess: (res) => {
      qc.setQueryData<{ count: number; messages: SupportMessage[] }>(["support", "thread", userId], (d) => ({
        count: (d?.count ?? 0) + 1,
        messages: [...(d?.messages ?? []), res.message],
      }));
      qc.invalidateQueries({ queryKey: ["support", "threads"] });
      setText("");
      files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
      setFiles([]);
      onCancelReply();
    },
    onError: (e) => message.error(why(e)),
  });

  /**
   * A server older than 0006 refuses an attachment-only message as "Invalid request input", and
   * has no attachment routes at all. Say that, instead of passing the raw message on.
   */
  const why = (e: unknown) => {
    const err = e as { status?: number; code?: string } | null;
    if (err && (err.status === 404 || err.status === 501 || err.code === "VALIDATION_ERROR")) return t("support.staleBackend");
    return errorText(e, t);
  };

  const upload = async (file: Blob, name: string, kind: "image" | "audio") => {
    if (files.length + 1 > MAX_FILES) {
      message.error(t("support.tooMany", { n: MAX_FILES }));
      return;
    }
    setBusy((n) => n + 1);
    try {
      const res = kind === "image" ? await support.uploadImage(file, name) : await support.uploadAudio(file, name);
      setFiles((cur) => [...cur, { key: res.attachment.key, kind, preview: kind === "image" ? URL.createObjectURL(file) : undefined }]);
    } catch (e) {
      message.error(why(e));
    } finally {
      setBusy((n) => n - 1);
    }
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      message.error(t("support.imageOnly"));
      return;
    }
    if (file.size > MAX_IMAGE) {
      message.error(t("support.imageTooBig", { n: 12 }));
      return;
    }
    void upload(file, file.name || "image.png", "image");
  };

  const startRecording = async () => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      message.error(t("support.noMic"));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunks.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size) chunks.current.push(e.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunks.current, { type: mr.mimeType || "audio/webm" });
        if (blob.size > MAX_AUDIO) message.error(t("support.audioTooBig", { n: 10 }));
        else if (blob.size) void upload(blob, `voice.${blob.type.includes("ogg") ? "ogg" : "webm"}`, "audio");
      };
      recorder.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      message.error(t("support.noMic"));
    }
  };

  const stopRecording = () => {
    recorder.current?.stop();
    recorder.current = null;
    setRecording(false);
  };

  const ready = (text.trim() || files.length > 0) && !busy && !send.isPending;

  const submit = () => {
    if (!ready) return;
    send.mutate({ body: text.trim(), keys: files.map((f) => f.key) });
  };

  return (
    <div style={{ borderTop: `1px solid ${colors.border}`, padding: 12, flexShrink: 0, background: colors.surface }}>
      {replyTo ? (
        <Flex align="center" gap={8} style={{ background: colors.primarySoft, borderRadius: 10, padding: "4px 10px", marginBottom: 8 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Typography.Text strong style={{ fontSize: 12, color: colors.primary }}>
              {t("support.quoteFrom", { name: replyTo.from === "support" ? t("support.you") : t("support.merchantSaid") })}
            </Typography.Text>
            <Typography.Text type="secondary" ellipsis style={{ display: "block", fontSize: 13 }}>
              {replyTo.body || t("support.file")}
            </Typography.Text>
          </div>
          <Button type="text" size="small" icon={<CloseOutlined />} onClick={onCancelReply} aria-label={t("common.cancel")} />
        </Flex>
      ) : null}

      {files.length || busy ? (
        <Flex gap={8} wrap style={{ marginBottom: 8 }}>
          {files.map((f) => (
            <Flex key={f.key} align="center" gap={6} style={{ background: colors.sunken, borderRadius: 10, padding: 4, paddingInlineEnd: 8 }}>
              {f.kind === "image" && f.preview ? (
                <img src={f.preview} alt={t("support.image")} style={{ width: 36, height: 36, objectFit: "cover", borderRadius: 6 }} />
              ) : (
                <Flex align="center" justify="center" style={{ width: 36, height: 36, borderRadius: 6, background: colors.primarySoft, color: colors.primary }}>
                  <AudioOutlined />
                </Flex>
              )}
              <Typography.Text style={{ fontSize: 12 }}>{f.kind === "audio" ? t("support.voice") : t("support.image")}</Typography.Text>
              <Button
                type="text" size="small" icon={<CloseOutlined />} aria-label={t("support.removeFile")}
                onClick={() => {
                  if (f.preview) URL.revokeObjectURL(f.preview);
                  setFiles((cur) => cur.filter((x) => x.key !== f.key));
                }}
              />
            </Flex>
          ))}
          {busy ? <Flex align="center" gap={6}><Spin size="small" /><Typography.Text type="secondary" style={{ fontSize: 12 }}>{t("support.uploading")}</Typography.Text></Flex> : null}
        </Flex>
      ) : null}

      <Flex gap={8} align="flex-end">
        <input
          ref={picker}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Tooltip title={t("support.attach")}>
          <Button icon={<PictureOutlined />} onClick={() => picker.current?.click()} disabled={files.length >= MAX_FILES} aria-label={t("support.attach")} />
        </Tooltip>
        <Tooltip title={recording ? t("support.stopRecord") : t("support.record")}>
          <Button
            danger={recording}
            icon={recording ? <StopOutlined /> : <AudioOutlined />}
            onClick={recording ? stopRecording : startRecording}
            disabled={files.length >= MAX_FILES}
            aria-label={recording ? t("support.stopRecord") : t("support.record")}
          />
        </Tooltip>
        <Input.TextArea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={recording ? t("support.recording") : t("support.replyPh")}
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
        <Button
          type="primary"
          icon={<SendOutlined style={{ transform: document.documentElement.dir === "rtl" ? "scaleX(-1)" : undefined }} />}
          onClick={submit}
          loading={send.isPending}
          disabled={!ready}
        >
          {t("common.send")}
        </Button>
      </Flex>
    </div>
  );
}
