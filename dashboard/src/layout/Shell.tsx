import {
  AppstoreOutlined, CommentOutlined, MobileOutlined, TagsOutlined, DollarOutlined, HomeOutlined, LogoutOutlined, MenuOutlined, MessageOutlined, ReadOutlined,
  ShopOutlined, TeamOutlined, TranslationOutlined, UserOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Avatar, Badge, Button, Drawer, Dropdown, Flex, Grid, Layout, Menu, Typography } from "antd";
import type { MenuProps } from "antd";
import { createContext, useContext, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router";

import { merchants, support } from "../api/endpoints";
import { setLang } from "../i18n";
import { localMobile } from "../lib/format";
import { useAuth } from "../state/auth";
import { colors } from "../theme";

const SIDER_W = 276;

/**
 * A page that has to fill the window - the support inbox - calls useFillHeight(). The layout then
 * gives the content area a fixed height it can fill, and only that page scrolls inside the layout.
 * Every other page stays in normal document flow, where the window scrolls as it always did.
 */
const FillContext = createContext<((fill: boolean) => void) | null>(null);

export function useFillHeight() {
  const setFill = useContext(FillContext);
  useLayoutEffect(() => {
    if (!setFill) return;
    setFill(true);
    return () => setFill(false);
  }, [setFill]);
}

/** Page shell: navy side menu, top bar, content. */
export function Shell() {
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const loc = useLocation();
  const { user, can, signOut } = useAuth();
  const screens = Grid.useBreakpoint();
  const narrow = !screens.lg;
  const [open, setOpen] = useState(false);
  const [fill, setFill] = useState(false);
  const reviews = can("merchant_reviews");

  // Badges: how many sign-ups wait, how many support threads still need an answer.
  const pending = useQuery({
    queryKey: ["merchants", "count", "under_review"],
    queryFn: () => merchants.list({ status: "under_review", page: 1, limit: 1 }),
    enabled: reviews,
    refetchInterval: 60_000,
  });
  const threads = useQuery({ queryKey: ["support", "threads"], queryFn: support.threads, enabled: reviews, refetchInterval: 30_000 });
  const awaiting = threads.data?.threads.filter((x) => x.lastFrom === "merchant").length ?? 0;

  const badge = (n: number) => <Badge count={n} color={colors.accent} style={{ color: colors.onAccent, boxShadow: "none" }} />;
  const row = (label: string, n?: number) => (
    <Flex justify="space-between" align="center" gap={8}>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>
      {n ? badge(n) : null}
    </Flex>
  );

  // Each admin sees only the areas they're responsible for; the super admin sees all of them.
  const items: MenuProps["items"] = [
    { key: "/", icon: <HomeOutlined />, label: t("nav.home") },
    ...(reviews
      ? [
          { key: "/merchants", icon: <ShopOutlined />, label: row(t("nav.merchants"), pending.data?.total) },
          { key: "/support", icon: <MessageOutlined />, label: row(t("nav.support"), awaiting) },
          {
            type: "group" as const,
            label: <span style={{ color: colors.onPrimaryMuted, fontSize: 12, opacity: 0.8 }}>{t("nav.marketSection")}</span>,
            children: [
              { key: "/room", icon: <CommentOutlined />, label: t("nav.room") },
              { key: "/offers", icon: <TagsOutlined />, label: t("nav.offers") },
            ],
          },
        ]
      : []),
    ...(can("prices")
      ? [
          { key: "/pricing", icon: <DollarOutlined />, label: t("nav.pricing") },
          { key: "/catalog", icon: <AppstoreOutlined />, label: t("nav.catalog") },
        ]
      : []),
    ...(can("announcements") ? [{ key: "/news", icon: <ReadOutlined />, label: t("nav.news") }] : []),
    ...(user?.role === "super_admin" ? [{ type: "divider" as const }, { key: "/admins", icon: <TeamOutlined />, label: t("nav.admins") }] : []),
  ];

  const selected = "/" + (loc.pathname.split("/")[1] ?? "");
  const menu = (
    <>
      <Flex align="center" gap={12} style={{ padding: "20px 20px 16px" }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, background: colors.accent, display: "grid", placeItems: "center" }}>
          <MobileOutlined style={{ color: colors.onAccent, fontSize: 20 }} />
        </div>
        <div>
          <Typography.Text strong style={{ color: "#fff", fontSize: 17, display: "block", lineHeight: "24px" }}>
            {t("app.name")}
          </Typography.Text>
          <Typography.Text style={{ color: colors.onPrimaryMuted, fontSize: 13 }}>{t("app.sub")}</Typography.Text>
        </div>
      </Flex>
      <Menu
        theme="dark"
        mode="inline"
        selectedKeys={[selected]}
        items={items}
        onClick={({ key }) => {
          nav(key);
          setOpen(false);
        }}
        style={{ borderInlineEnd: 0, padding: "0 8px" }}
      />
    </>
  );

  const roleLabel = user?.role === "super_admin" ? t("roles.super_admin") : t("roles.admin");

  return (
    <Layout style={fill ? { height: "100dvh" } : { minHeight: "100%" }}>
      {narrow ? (
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          placement={i18n.language === "ar" ? "right" : "left"}
          size={SIDER_W}
          closable={false}
          styles={{ body: { padding: 0, background: colors.primary } }}
        >
          {menu}
        </Drawer>
      ) : (
        <Layout.Sider width={SIDER_W} style={{ position: "sticky", top: 0, height: "100vh", overflow: "auto" }}>
          {menu}
        </Layout.Sider>
      )}
      <Layout>
        <Layout.Header
          style={{
            display: "flex", alignItems: "center", gap: 12, padding: "0 24px", height: 64,
            borderBottom: `1px solid ${colors.border}`, position: "sticky", top: 0, zIndex: 10,
          }}
        >
          {narrow ? <Button type="text" icon={<MenuOutlined />} onClick={() => setOpen(true)} aria-label="menu" /> : null}
          <div style={{ flex: 1 }} />
          <Button icon={<TranslationOutlined />} onClick={() => setLang(i18n.language === "ar" ? "en" : "ar")}>
            {t("common.lang")}
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                {
                  key: "who",
                  disabled: true,
                  label: (
                    <div style={{ color: colors.ink }}>
                      <div style={{ fontWeight: 600 }}>{user?.name ?? localMobile(user?.mobile)}</div>
                      <div style={{ color: colors.inkMuted, fontSize: 13 }}>
                        {roleLabel} · <span dir="ltr">{localMobile(user?.mobile)}</span>
                      </div>
                    </div>
                  ),
                },
                { type: "divider" },
                { key: "out", icon: <LogoutOutlined />, danger: true, label: t("common.signOut"), onClick: signOut },
              ],
            }}
          >
            <Button type="text" style={{ height: 44, paddingInline: 8 }}>
              <Flex align="center" gap={8}>
                <Avatar style={{ background: colors.primarySoft, color: colors.primary }} icon={<UserOutlined />} />
                {screens.md ? <span>{user?.name ?? localMobile(user?.mobile)}</span> : null}
              </Flex>
            </Button>
          </Dropdown>
        </Layout.Header>
        <Layout.Content
          style={{
            // A page that fills the window takes the height it is given, and keeps a normal gap
            // under it: the conversation ends just above the bottom edge, not against it.
            padding: fill ? (narrow ? "16px 16px 12px" : "28px 28px 16px") : narrow ? 16 : 28,
            maxWidth: 1400, width: "100%", marginInline: "auto",
            ...(fill ? { display: "flex", flexDirection: "column", minHeight: 0, overflow: "auto" } : null),
          }}
        >
          <FillContext.Provider value={setFill}>
            <Outlet />
          </FillContext.Provider>
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
