import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, HistoryOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Card, Drawer, Empty, Flex, Input, InputNumber, Select, Space, Switch, Table, Timeline, Tooltip, Typography } from "antd";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";

import { catalog, pricing } from "../../api/endpoints";
import type { MarketReference, PhoneModel, PlatformPrice } from "../../api/types";
import type { Lang } from "../../i18n";
import { ago, localMobile, when } from "../../lib/format";
import { colors } from "../../theme";
import { ErrorState, errorText } from "../../ui/ErrorState";
import { PageHeader } from "../../ui/PageHeader";

const PAGE = 20;
type StorageMarket = { storageGb: number; lowest: number | null; highest: number | null; distributors: number };
type Row = { phoneModel: PhoneModel; prices: PlatformPrice[]; market: MarketReference | null; storageMarket?: StorageMarket[] };
const money = (n: number) => n.toLocaleString("en-US");
const isModelLevel = (p: PlatformPrice) => p.colour === null && p.storageGb === null;
const variantLabel = (p: { colour: string | null; storageGb: number | null }) => [p.storageGb ? `${p.storageGb}GB` : null, p.colour].filter(Boolean).join(" · ");

/** Pricing: the platform's price per model (and per colour/storage variant), entered by admins with the prices permission. */
export function Pricing() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [brand, setBrand] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  // The home page's «لسه ملوش سعر» opens this list already filtered.
  const [params] = useSearchParams();
  const [unpriced, setUnpriced] = useState(params.get("unpriced") === "1");
  const [historyFor, setHistoryFor] = useState<PhoneModel | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      setTerm(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const brands = useQuery({ queryKey: ["catalog", "brands"], queryFn: catalog.brands, staleTime: 5 * 60_000 });
  const q = useQuery({
    queryKey: ["pricing", "board", term, brand, page, unpriced],
    queryFn: () => pricing.board({ q: term || undefined, brand, page, limit: PAGE, unpriced }),
    placeholderData: (prev) => prev,
  });
  const rows = q.data?.models ?? [];
  const priced = rows.filter((r) => r.prices.length).length;

  return (
    <>
      <PageHeader title={t("pricing.title")} sub={t("pricing.sub")} />
      <Card styles={{ body: { padding: 0 } }}>
        <Flex gap={12} wrap align="center" style={{ padding: 16, borderBottom: `1px solid ${colors.border}` }}>
          <Input allowClear prefix={<SearchOutlined />} placeholder={t("pricing.search")} value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 320, maxWidth: "100%" }} />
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
          <Flex align="center" gap={6}>
            <Switch size="small" checked={unpriced} onChange={(v) => { setUnpriced(v); setPage(1); }} id="unpriced-only" />
            <Typography.Text>{t("pricing.unpricedOnly")}</Typography.Text>
          </Flex>
          <div style={{ flex: 1 }} />
          {rows.length ? <Typography.Text type="secondary">{t("pricing.priced", { n: priced, of: rows.length })}</Typography.Text> : null}
        </Flex>
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <Table<Row>
            rowKey={(r) => r.phoneModel.id}
            loading={q.isFetching && !q.data}
            dataSource={rows}
            scroll={{ x: 1120 }}
            pagination={{ current: page, pageSize: PAGE, total: q.data?.total ?? 0, onChange: setPage, hideOnSinglePage: true, showSizeChanger: false, showTotal: (n) => t("catalog.total", { n }) }}
            expandable={{
              expandedRowRender: (r) => <Variants row={r} />,
              rowExpandable: () => true,
            }}
            columns={[
              {
                title: t("pricing.model"),
                key: "model",
                ...centred,
                width: 220,
                onHeaderCell: headerCell,
                onCell: bodyCell,
                render: (_, r) => (
                  <div dir="ltr" style={{ textAlign: "center" }}>
                    <div style={{ fontWeight: 600 }}>{r.phoneModel.brand} {r.phoneModel.model}</div>
                    <Typography.Text type="secondary" style={{ fontSize: 13 }} className="num">
                      {r.phoneModel.specs.storageOptionsGb.map((g) => `${g}GB`).join(" / ")}
                    </Typography.Text>
                  </div>
                ),
              },
              { title: t("pricing.price"), key: "price",
                ...centred, width: 300, onHeaderCell: headerCell, onCell: bodyCell, render: (_, r) => <PriceCell row={r} /> },
              { title: t("pricing.market"), key: "market",
                ...centred, width: 190, onHeaderCell: headerCell, onCell: bodyCell, render: (_, r) => <MarketCell market={r.market} /> },
              { title: t("pricing.change"), key: "change",
                ...centred, width: 150, onHeaderCell: headerCell, onCell: bodyCell, render: (_, r) => <ChangeCell price={latestOf(r.prices)} /> },
              { title: t("pricing.by"), key: "by",
                ...centred, width: 160, onHeaderCell: headerCell, onCell: bodyCell, render: (_, r) => <ByCell price={latestOf(r.prices)} /> },
              {
                key: "history",
                width: 60,
                ...centred,
                onHeaderCell: headerCell,
                onCell: bodyCell,
                render: (_, r) => (
                  <Tooltip title={t("pricing.history")}>
                    <Button type="text" icon={<HistoryOutlined />} aria-label={t("pricing.history")} onClick={() => setHistoryFor(r.phoneModel)} />
                  </Tooltip>
                ),
              },
            ]}
          />
        )}
      </Card>
      <HistoryDrawer model={historyFor} onClose={() => setHistoryFor(null)} />
    </>
  );
}

/** Save a price, asking first when it moves more than 20% (a likely typo: one zero too many or too few). */
function useSavePrice(modelId: string) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { message, modal } = App.useApp();
  const m = useMutation({
    mutationFn: (v: { sellingPrice: number; colour?: string | null; storageGb?: number | null }) => pricing.set(modelId, v),
    onSuccess: () => {
      message.success(t("pricing.saved"));
      qc.invalidateQueries({ queryKey: ["pricing"] });
    },
    onError: (e) => message.error(errorText(e, t)),
  });
  const save = (v: { sellingPrice: number; colour?: string | null; storageGb?: number | null }, current?: number) => {
    if (!Number.isFinite(v.sellingPrice) || v.sellingPrice <= 0) return message.error(t("pricing.tooLow"));
    if (current && Math.abs(v.sellingPrice - current) / current > 0.2) {
      modal.confirm({
        title: t("pricing.bigMove"),
        content: `${money(current)} → ${money(v.sellingPrice)} ${t("pricing.egp")}`,
        okText: t("pricing.save"),
        cancelText: t("common.cancel"),
        onOk: () => m.mutateAsync(v).catch(() => undefined),
      });
    } else m.mutate(v);
  };
  return { save, pending: m.isPending };
}

/** Every column reads down its own centre line, header and cell alike, in both languages. */
const headerCell = () => ({ style: { textAlign: "center" as const } });
const bodyCell = () => ({ style: { textAlign: "center" as const, verticalAlign: "middle" as const } });
/** The same for the column itself, so the header cell and the body cell agree without repeating it. */
const centred = { align: "center" as const };

/** What the rest of the market charges for this model: a reference, never the platform's own price. */
function MarketCell({ market }: { market: MarketReference | null }) {
  const { t } = useTranslation();
  if (!market || market.lowest === null) {
    return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 38 }}><Typography.Text type="secondary">{t("pricing.marketNone")}</Typography.Text></div>;
  }
  const range = market.highest !== null && market.highest !== market.lowest
    ? t("pricing.marketRange", { low: money(market.lowest), high: money(market.highest) })
    : money(market.lowest);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, minHeight: 38 }}>
      <div className="num" style={{ fontWeight: 600, direction: "ltr", textAlign: "center", lineHeight: "20px" }}>{range}</div>
      <Typography.Text type="secondary" style={{ fontSize: 12, lineHeight: "16px" }}>{t("pricing.marketCount", { n: market.distributors })}</Typography.Text>
    </div>
  );
}

/**
 * The row's last change: the model price or any version's, whichever moved last. A model priced
 * only by version used to show «—» here and «لسه ملوش سعر» in the box while merchants already saw
 * its price in the app.
 */
function latestOf(prices: PlatformPrice[]): PlatformPrice | undefined {
  return [...prices].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())[0];
}

function PriceCell({ row }: { row: Row }) {
  const { t } = useTranslation();
  const current = row.prices.find(isModelLevel);
  const [value, setValue] = useState<number | null>(current?.sellingPrice ?? null);
  const { save, pending } = useSavePrice(row.phoneModel.id);
  useEffect(() => setValue(current?.sellingPrice ?? null), [current?.sellingPrice]);
  const dirty = value !== null && value !== (current?.sellingPrice ?? null);
  const variants = row.prices.filter((p) => !isModelLevel(p));
  // What merchants see on the prices tab: the cheapest of the model price and every version's.
  const headline = row.prices.length ? Math.min(...row.prices.map((p) => p.sellingPrice)) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
      <Space.Compact>
        <InputNumber<number>
          className="num"
          value={value}
          min={1}
          step={50}
          placeholder={!current && variants.length ? t("pricing2.from", { p: money(headline!) }) : t("pricing.noPrice")}
          formatter={(v) => (v ? Number(v).toLocaleString("en-US") : "")}
          parser={(v) => Number(String(v ?? "").replace(/[^\d.]/g, ""))}
          onChange={(v) => setValue(v)}
          onPressEnter={() => dirty && value && save({ sellingPrice: value }, current?.sellingPrice)}
          addonAfter={t("pricing.egp")}
          style={{ width: 190, direction: "ltr" }}
          aria-label={t("pricing.modelPrice")}
        />
        <Button type={dirty ? "primary" : "default"} disabled={!dirty} loading={pending} onClick={() => value && save({ sellingPrice: value }, current?.sellingPrice)}>
          {current ? t("pricing.save") : t("pricing.setPrice")}
        </Button>
      </Space.Compact>
      {variants.length ? (
        <Tooltip title={t("pricing2.fromHint")}>
          <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginTop: 4 }}>
            <span style={{ background: colors.accentSoft, color: colors.onAccent, borderRadius: 999, padding: "0 8px", fontWeight: 600 }} className="num">
              {t("pricing2.from", { p: money(headline!) })}
            </span>{" "}
            + {variants.length} {t("pricing.variants")}
          </Typography.Text>
        </Tooltip>
      ) : null}
    </div>
  );
}

/** When the price last moved, and by how much when there is a previous price to compare with. */
function ChangeCell({ price }: { price?: PlatformPrice }) {
  const { i18n } = useTranslation();
  const lang = i18n.language as Lang;
  if (!price) return <Typography.Text type="secondary">—</Typography.Text>;
  const diff = price.previousPrice === null ? 0 : price.sellingPrice - price.previousPrice;
  const up = diff > 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      {diff ? (
        <span
          className="num"
          style={{
            display: "inline-flex", alignItems: "center", gap: 4, padding: "0 8px", borderRadius: 6, fontWeight: 600, direction: "ltr",
            color: up ? "#b93815" : colors.success, background: up ? "#fdece6" : colors.successSoft,
          }}
        >
          {up ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
          {up ? "+" : "−"}
          {money(Math.abs(diff))}
        </span>
      ) : null}
      <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: "nowrap" }} title={when(price.updatedAt, lang)}>{ago(price.updatedAt, lang)}</Typography.Text>
    </div>
  );
}

function ByCell({ price }: { price?: PlatformPrice }) {
  if (!price) return <Typography.Text type="secondary">—</Typography.Text>;
  return <div style={{ whiteSpace: "nowrap", textAlign: "center" }}>{price.updatedBy?.name ?? localMobile(price.updatedBy?.mobile) ?? "—"}</div>;
}

/** Prices for single variants (colour and/or storage), under the model row. */
function Variants({ row }: { row: Row }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { message } = App.useApp();
  const { save, pending } = useSavePrice(row.phoneModel.id);
  const [colour, setColour] = useState<string | null>(null);
  const [storage, setStorage] = useState<number | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const variants = row.prices.filter((p) => !isModelLevel(p));

  const remove = useMutation({
    mutationFn: (p: PlatformPrice) => pricing.remove(row.phoneModel.id, { colour: p.colour, storageGb: p.storageGb }),
    onSuccess: () => {
      message.success(t("pricing.removed"));
      qc.invalidateQueries({ queryKey: ["pricing"] });
    },
    onError: (e) => message.error(errorText(e, t)),
  });

  const existing = variants.find((v) => v.colour === colour && v.storageGb === storage);
  const storages = row.phoneModel.specs.storageOptionsGb ?? [];
  const pricedFor = (g: number) =>
    row.prices.find((p) => p.storageGb === g && p.colour === null) ?? row.prices.find((p) => p.storageGb === g);
  const marketFor = (g: number) => (row.storageMarket ?? []).find((m) => m.storageGb === g) ?? null;
  return (
    <div style={{ padding: "4px 8px" }}>
      {storages.length ? (
        <>
          <Typography.Text strong>{t("pricing.perVersion")}</Typography.Text>
          <Flex vertical gap={8} style={{ margin: "8px 0 14px" }}>
            {storages.map((g) => (
              <StorageLine
                key={g}
                storageGb={g}
                current={pricedFor(g)}
                market={marketFor(g)}
                pending={pending}
                onSave={(value) => save({ sellingPrice: value, storageGb: g }, pricedFor(g)?.sellingPrice)}
              />
            ))}
          </Flex>
        </>
      ) : null}
      <Typography.Text strong>{t("pricing.variants")}</Typography.Text>
      {variants.length ? (
        <Flex vertical gap={6} style={{ margin: "8px 0 12px" }}>
          {variants.map((v) => (
            <Flex key={`${v.colour}|${v.storageGb}`} align="center" gap={12} wrap>
              <span style={{ minWidth: 160 }}><bdi>{variantLabel(v)}</bdi></span>
              <span className="num" style={{ fontWeight: 600, minWidth: 110 }}>{money(v.sellingPrice)} {t("pricing.egp")}</span>
              <ChangeCell price={v} />
              <ByCell price={v} />
              <Button type="text" danger size="small" icon={<DeleteOutlined />} aria-label={t("pricing.removeVariant")} loading={remove.isPending} onClick={() => remove.mutate(v)} />
            </Flex>
          ))}
        </Flex>
      ) : (
        <div style={{ height: 8 }} />
      )}
      <Flex gap={8} wrap align="center">
        <Typography.Text type="secondary">{t("pricing.addVariant")}:</Typography.Text>
        <Select
          allowClear
          placeholder={t("pricing.anyStorage")}
          value={storage ?? undefined}
          onChange={(v) => setStorage(v ?? null)}
          options={row.phoneModel.specs.storageOptionsGb.map((g) => ({ value: g, label: `${g}GB` }))}
          style={{ width: 140 }}
        />
        <Select
          allowClear
          placeholder={t("pricing.anyColour")}
          value={colour ?? undefined}
          onChange={(v) => setColour(v ?? null)}
          options={row.phoneModel.colours.map((c) => ({ value: c, label: c }))}
          style={{ width: 140 }}
        />
        <InputNumber<number>
          className="num"
          value={price}
          min={1}
          step={50}
          placeholder={existing ? money(existing.sellingPrice) : t("pricing.price")}
          formatter={(v) => (v ? Number(v).toLocaleString("en-US") : "")}
          parser={(v) => Number(String(v ?? "").replace(/[^\d.]/g, ""))}
          onChange={(v) => setPrice(v)}
          style={{ width: 160, direction: "ltr" }}
        />
        <Button
          icon={<PlusOutlined />}
          disabled={!price || (colour === null && storage === null)}
          loading={pending}
          onClick={() => {
            if (!price) return;
            save({ sellingPrice: price, colour, storageGb: storage }, existing?.sellingPrice);
            setPrice(null);
          }}
        >
          {t("pricing.save")}
        </Button>
      </Flex>
    </div>
  );
}

/** One storage version of a phone: its own price box, its own save, and the market for that version. */
function StorageLine({ storageGb, current, market, pending, onSave }: {
  storageGb: number;
  current?: PlatformPrice;
  market: StorageMarket | null;
  pending: boolean;
  onSave: (value: number) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState<number | null>(current?.sellingPrice ?? null);
  useEffect(() => setValue(current?.sellingPrice ?? null), [current?.sellingPrice]);
  const dirty = value !== null && value !== (current?.sellingPrice ?? null);
  const range = market && market.lowest !== null
    ? market.highest !== null && market.highest !== market.lowest
      ? t("pricing.marketRange", { low: money(market.lowest), high: money(market.highest) })
      : money(market.lowest)
    : t("pricing.marketNone");
  return (
    <Flex align="center" gap={12} wrap>
      <span className="num" style={{ minWidth: 76, fontWeight: 600, direction: "ltr" }}>{storageGb}GB</span>
      <Space.Compact>
        <InputNumber<number>
          className="num"
          value={value}
          min={1}
          step={50}
          placeholder={t("pricing.noPrice")}
          formatter={(v) => (v ? Number(v).toLocaleString("en-US") : "")}
          parser={(v) => Number(String(v ?? "").replace(/[^\d.]/g, ""))}
          onChange={(v) => setValue(v)}
          onPressEnter={() => dirty && value && onSave(value)}
          addonAfter={t("pricing.egp")}
          style={{ width: 180, direction: "ltr" }}
          aria-label={`${storageGb}GB ${t("pricing.price")}`}
        />
        <Button type={dirty ? "primary" : "default"} disabled={!dirty} loading={pending} onClick={() => value && onSave(value)}>
          {current ? t("pricing.save") : t("pricing.setPrice")}
        </Button>
      </Space.Compact>
      <span className="num" style={{ minWidth: 150, color: colors.inkMuted, direction: "ltr" }}>{range}</span>
      <ChangeCell price={current} />
    </Flex>
  );
}

function HistoryDrawer({ model, onClose }: { model: PhoneModel | null; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const q = useQuery({ queryKey: ["pricing", "history", model?.id], queryFn: () => pricing.history(model!.id), enabled: !!model });
  return (
    <Drawer
      open={!!model}
      onClose={onClose}
      size={460}
      placement={lang === "ar" ? "left" : "right"}
      title={model ? <span dir="ltr">{t("pricing.history")} · {model.brand} {model.model}</span> : null}
      destroyOnHidden
    >
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data && !q.data.changes.length ? <Empty description={t("pricing.noHistory")} /> : null}
      <Timeline
        items={(q.data?.changes ?? []).map((c) => {
          const up = c.previousPrice !== null && c.price > c.previousPrice;
          return {
            color: c.previousPrice === null ? "blue" : up ? "red" : "green",
            children: (
              <div>
                <div className="num" style={{ fontWeight: 600 }}>
                  {c.previousPrice !== null ? <span style={{ color: colors.inkMuted, textDecoration: "line-through", marginInlineEnd: 8 }}>{money(c.previousPrice)}</span> : null}
                  {money(c.price)} {t("pricing.egp")}
                </div>
                {c.colour || c.storageGb ? <div><bdi>{variantLabel(c)}</bdi></div> : null}
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  {when(c.recordedAt, lang)} · {c.changedBy?.name ?? localMobile(c.changedBy?.mobile)}
                </Typography.Text>
              </div>
            ),
          };
        })}
      />
    </Drawer>
  );
}
