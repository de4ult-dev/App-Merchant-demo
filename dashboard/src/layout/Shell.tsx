import {
  AppstoreOutlined, MobileOutlined, DollarOutlined, HomeOutlined, LogoutOutlined, MenuOutlined, MessageOutlined, ReadOutlined,
  ShopOutlined, TeamOutlined, TranslationOutlined, UserOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Avatar, Badge, Button, Drawer, Dropdown, Flex, Grid, Layout, Menu, Tag, Typography } from "antd";
import type { MenuProps } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router";

import { merchants, support } from "../api/endpoints";
import { setLang } from "../i18n";
import { localMobile } from "../lib/format";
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

  const soon = (key: string, icon: React.ReactNode, label: string) => ({
    key,
    icon,
    disabled: true,
    label: (
      <Flex justify="space-between" align="center" gap={8}>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>
        <Tag style={{ marginInlineEnd: 0, fontSize: 11, background: colors.primaryTile, color: colors.onPrimaryMuted, borderColor: "transparent" }}>
          {t("nav.soon")}
        </Tag>
      </Flex>
    ),
  });

  const items: MenuProps["items"] = [
    { key: "/", icon: <HomeOutlined />, label: t("nav.home") },
    ...(reviews
      ? [
          {
            key: "/merchants",
            icon: <ShopOutlined />,
            label: (
              <Flex justify="space-between" align="center">
                {t("nav.merchants")}
                <Badge count={pending.data?.total ?? 0} color={colors.accent} style={{ color: colors.onAccent, boxShadow: "none" }} />
              </Flex>
            ),
          },
          {
            key: "/support",
            icon: <MessageOutlined />,
            label: (
              <Flex justify="space-between" align="center">
                {t("nav.support")}
                <Badge count={awaiting} color={colors.accent} style={{ color: colors.onAccent, boxShadow: "none" }} />
              </Flex>
            ),
          },
        ]
      : []),
    { type: "divider" },
    soon("catalog", <AppstoreOutlined />, i18n.language === "ar" ? "كتالوج الموبايلات" : "Phone catalog"),
    soon("prices", <DollarOutlined />, i18n.language === "ar" ? "أسعار الموزعين" : "Distributor prices"),
    soon("news", <ReadOutlined />, i18n.language === "ar" ? "الأخبار" : "News"),
    soon("admins", <TeamOutlined />, i18n.language === "ar" ? "الأدمنز والصلاحيات" : "Admins & permissions"),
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
        <Layout.Content style={{ padding: narrow ? 16 : 28, maxWidth: 1400, width: "100%", marginInline: "auto" }}>
          <Outlet />
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
