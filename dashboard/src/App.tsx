import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App as AntApp, ConfigProvider } from "antd";
import arEG from "antd/locale/ar_EG";
import enUS from "antd/locale/en_US";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { createBrowserRouter, Navigate, Outlet } from "react-router";
import { RouterProvider } from "react-router/dom";

import { Shell } from "./layout/Shell";
import { Home } from "./pages/Home";
import { Login } from "./pages/Login";
import { MerchantDetail } from "./pages/merchants/MerchantDetail";
import { MerchantsList } from "./pages/merchants/MerchantsList";
import { NotFound, RequirePermission } from "./pages/Guards";
import { SupportInbox } from "./pages/support/SupportInbox";
import { Admins } from "./pages/admins/Admins";
import { Catalog } from "./pages/catalog/Catalog";
import { News } from "./pages/news/News";
import { Pricing } from "./pages/pricing/Pricing";
import { Room } from "./pages/market/Room";
import { Offers } from "./pages/market/Offers";
import { AuthProvider, useAuth } from "./state/auth";
import { theme } from "./theme";
import { Splash } from "./ui/Splash";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 15_000 } },
});

function SignedIn() {
  const { status } = useAuth();
  if (status === "loading") return <Splash />;
  if (status === "signedOut") return <Navigate to="/login" replace />;
  return <Shell />;
}

function SignedOut() {
  const { status } = useAuth();
  if (status === "loading") return <Splash />;
  if (status === "signedIn") return <Navigate to="/" replace />;
  return <Outlet />;
}

const router = createBrowserRouter([
  { element: <SignedOut />, children: [{ path: "/login", element: <Login /> }] },
  {
    path: "/",
    element: <SignedIn />,
    children: [
      { index: true, element: <Home /> },
      {
        element: <RequirePermission perm="merchant_reviews" />,
        children: [
          { path: "merchants", element: <MerchantsList /> },
          { path: "merchants/:id", element: <MerchantDetail /> },
          { path: "support", element: <SupportInbox /> },
          { path: "support/:userId", element: <SupportInbox /> },
          { path: "room", element: <Room /> },
          { path: "offers", element: <Offers /> },
        ],
      },
      {
        element: <RequirePermission perm="prices" />,
        children: [
          { path: "pricing", element: <Pricing /> },
          { path: "catalog", element: <Catalog /> },
        ],
      },
      { element: <RequirePermission perm="announcements" />, children: [{ path: "news", element: <News /> }] },
      { path: "admins", element: <Admins /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export default function App() {
  const { i18n } = useTranslation();
  const lang = i18n.language === "en" ? "en" : "ar";
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = lang === "ar" ? "سوق موبايل · لوحة التحكم" : "Souq Mobile · Dashboard";
  }, [lang]);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider theme={theme} direction={lang === "ar" ? "rtl" : "ltr"} locale={lang === "ar" ? arEG : enUS}>
        <AntApp>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </AntApp>
      </ConfigProvider>
    </QueryClientProvider>
  );
}
