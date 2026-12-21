import { MobileOutlined, TranslationOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Flex, Form, Input, Typography } from "antd";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "../api/client";
import { auth } from "../api/endpoints";
import { setLang } from "../i18n";
import { intlMobile } from "../lib/format";
import { isAdmin, useAuth } from "../state/auth";
import { colors } from "../theme";
import { errorText } from "../ui/ErrorState";

/** Sign in with the same OTP as the app. Only admin and super-admin accounts get in. */
export function Login() {
  const { t, i18n } = useTranslation();
  const { signIn } = useAuth();
  const [step, setStep] = useState<"mobile" | "code">("mobile");
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const digits = mobile.replace(/\D/g, "");
  const valid = /^01\d{9}$/.test(digits);

  async function send() {
    if (!valid) return setError(t("login.invalid"));
    setBusy(true);
    setError(null);
    try {
      await auth.requestOtp(intlMobile(digits));
      setStep("code");
      setWait(60);
    } catch (e) {
      if (e instanceof ApiError && e.code === "OTP_COOLDOWN") {
        // A code went out a moment ago and still works.
        setStep("code");
      } else setError(errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setError(null);
    try {
      const s = await auth.verifyOtp(intlMobile(digits), code.trim());
      if (!isAdmin(s.user)) {
        // Signing in with any number creates an ordinary account; never let that into the dashboard.
        auth.logout(s.refreshToken).catch(() => undefined);
        setError(t("login.notAdmin"));
        setStep("mobile");
        setCode("");
        return;
      }
      signIn(s);
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Flex style={{ minHeight: "100%", background: colors.page }} align="center" justify="center" vertical gap={16}>
      <div style={{ position: "fixed", top: 16, insetInlineEnd: 16 }}>
        <Button icon={<TranslationOutlined />} onClick={() => setLang(i18n.language === "ar" ? "en" : "ar")}>
          {t("common.lang")}
        </Button>
      </div>
      <Flex align="center" gap={12}>
        <div style={{ width: 48, height: 48, borderRadius: 12, background: colors.primary, display: "grid", placeItems: "center" }}>
          <MobileOutlined style={{ color: colors.accent, fontSize: 24 }} />
        </div>
        <div>
          <Typography.Title level={3} style={{ margin: 0 }}>{t("app.name")}</Typography.Title>
          <Typography.Text type="secondary">{t("app.sub")}</Typography.Text>
        </div>
      </Flex>
      <Card style={{ width: "min(420px, calc(100vw - 32px))" }} styles={{ body: { padding: 28 } }}>
        <Typography.Title level={4} style={{ marginTop: 0 }}>{t("login.title")}</Typography.Title>
        <Typography.Paragraph type="secondary">
          {step === "mobile" ? t("login.sub") : t("login.codeSub", { m: digits })}
        </Typography.Paragraph>
        {error ? <Alert type="error" title={error} showIcon style={{ marginBottom: 16 }} /> : null}
        {step === "mobile" ? (
          <Form layout="vertical" onFinish={send} requiredMark={false}>
            <Form.Item label={t("login.mobile")}>
              <Input
                size="large"
                style={{ direction: "ltr" }}
                inputMode="numeric"
                autoFocus
                placeholder={t("login.mobilePh")}
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value);
                  setError(null);
                }}
                maxLength={11}
              />
            </Form.Item>
            <Button type="primary" htmlType="submit" size="large" block loading={busy} disabled={!valid}>
              {t("login.send")}
            </Button>
          </Form>
        ) : (
          <Form layout="vertical" onFinish={verify} requiredMark={false}>
            <Form.Item label={t("login.code")}>
              <Input.OTP length={6} size="large" value={code} onChange={(v) => setCode(v)} autoFocus style={{ direction: "ltr" }} />
            </Form.Item>
            <Button type="primary" htmlType="submit" size="large" block loading={busy} disabled={code.length !== 6}>
              {t("login.verify")}
            </Button>
            <Flex justify="space-between" style={{ marginTop: 12 }}>
              <Button type="link" style={{ paddingInline: 0 }} onClick={() => { setStep("mobile"); setCode(""); setError(null); }}>
                {t("login.change")}
              </Button>
              <Button type="link" style={{ paddingInline: 0 }} disabled={wait > 0 || busy} onClick={send}>
                {wait > 0 ? t("login.resendIn", { s: wait }) : t("login.resend")}
              </Button>
            </Flex>
          </Form>
        )}
      </Card>
    </Flex>
  );
}
