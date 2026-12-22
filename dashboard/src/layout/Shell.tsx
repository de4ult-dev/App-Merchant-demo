import {
  AppstoreOutlined, MobileOutlined, DollarOutlined, HomeOutlined, LogoutOutlined, MenuOutlined, MessageOutlined, ReadOutlined,
  ShopOutlined, TeamOutlined, TranslationOutlined, UserOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Avatar, Badge, Button, Drawer, Dropdown, Flex, Grid, Layout, Menu, Typography } from "antd";
import type { MenuProps } from "antd";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router";

import { merchants, support } from "../api/endpoints";
import { setLang } from "../i18n";
import { localMobile } from "../lib/format";
import { pageAfterSwipe } from "../lib/swipe";
import { useAuth } from "../state/auth";
import { colors } from "../theme";

const SIDER_W = 276;

/** The frame every page sits in: navy side menu, a slim top bar, the page in the middle. */
export function Shell() {
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const loc = useLocation();
  const { user, can, signOut } = useAuth();
  const screens = Grid.useBreakpoint();
  const narrow = !screens.lg;
  const [open, setOpen] = useState(false);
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
  // The same order the menu is built in, minus what this admin cannot open.
  const order = [
    "/",
    ...(reviews ? ["/merchants", "/support"] : []),
    ...(can("prices") ? ["/pricing", "/catalog"] : []),
    ...(can("announcements") ? ["/news"] : []),
    ...(user?.role === "super_admin" ? ["/admins"] : []),
  ];
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: React.TouchEvent) => {
    const point = event.touches[0];
    touch.current = point ? { x: point.clientX, y: point.clientY } : null;
  };
  const onTouchEnd = (event: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    const point = event.changedTouches[0];
    if (!start || !point) return;
    const dx = point.clientX - start.x;
    const dy = point.clientY - start.y;
    // A swipe is mostly horizontal; a scroll is not.
    if (Math.abs(dy) > Math.abs(dx)) return;
    const target = pageAfterSwipe(order, loc.pathname, dx, i18n.language === "ar" ? "ar" : "en");
    if (target) nav(target);
  };

  const items: MenuProps["items"] = [
    { key: "/", icon: <HomeOutlined />, label: t("nav.home") },
    ...(reviews
      ? [
          { key: "/merchants", icon: <ShopOutlined />, label: row(t("nav.merchants"), pending.data?.total) },
          { key: "/support", icon: <MessageOutlined />, label: row(t("nav.support"), awaiting) },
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
    <Layout style={{ minHeight: "100%" }}>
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
        {/* The page itself is the swipe surface: a horizontal drag moves to the page next to
            this one in the menu, in the direction the reader's language runs. */}
        <Layout.Content
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          style={{ padding: narrow ? 16 : 28, maxWidth: 1400, width: "100%", marginInline: "auto" }}
        >
          <Outlet />
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
