import type React from "react";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";

import { ApiError } from "../api/client";
import { auth } from "../api/endpoints";
import { deviceId } from "../api/tokens";
import { prettyMobile } from "../lib/format";
import { homeFor, useAuth } from "../state/auth";
import { colors, radius } from "../theme";
import { fontFamily } from "../theme/type";
import { AppBar, Button, Screen } from "../ui/kit";
import { Txt } from "../ui/Txt";

const LENGTH = 6;

/** Screen 14 · OTP: six boxes, a resend timer, and "change number" back to 13. */
export default function Otp() {
  const { t } = useTranslation();
  const mobile = useAuth((s) => s.pendingMobile);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(60);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  useEffect(() => {
    if (!mobile) router.replace("/login");
  }, [mobile]);

  async function verify(value = code) {
    if (!mobile || value.length !== LENGTH) return;
    setBusy(true);
    setError(null);
    try {
      const res = await auth.verifyOtp(mobile, value, await deviceId());
      await useAuth.getState().signIn(res.accessToken, res.refreshToken, res.user);
      router.replace(homeFor(useAuth.getState().merchant));
    } catch (e) {
      const c = e instanceof ApiError ? e.code : "";
      setError(c === "OTP_EXPIRED" ? t("otp.expired") : c === "OTP_TOO_MANY_ATTEMPTS" ? t("otp.tooMany") : e instanceof ApiError && e.status === 0 ? t("common.network") : t("otp.wrong"));
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!mobile) return;
    setError(null);
    try {
      const r = await auth.requestOtp(mobile);
      setLeft(r.resendAfterSeconds ?? 60);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Screen bg="surface">
      <AppBar onBack={() => router.replace("/login")} />
      <View style={{ flex: 1, padding: 24, gap: 20 }}>
        <View style={{ gap: 8 }}>
          <Txt v="title-lg">{t("otp.title")}</Txt>
          <Txt v="body" color="ink-muted">{t("otp.sub")}</Txt>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Txt v="body" weight={600} ltr>{mobile ? prettyMobile(mobile) : ""}</Txt>
            <Pressable onPress={() => router.replace("/login")}><Txt v="label" weight={600} color="primary">{t("otp.change")}</Txt></Pressable>
          </View>
        </View>

        {/* One hidden input drives six boxes; digits stay left-to-right in both languages. */}
        <Pressable onPress={() => input.current?.focus()} style={{ flexDirection: "row", direction: "ltr", gap: 8, justifyContent: "center" }}>
          {Array.from({ length: LENGTH }).map((_, i) => {
            const active = i === code.length;
            return (
              <View key={i} style={{ width: 46, height: 56, borderRadius: radius.md, borderWidth: active ? 2 : 1, borderColor: error ? colors.danger : active ? colors.focus : colors["border-strong"], alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }}>
                <Txt v="price" ltr align="center">{code[i] ?? ""}</Txt>
              </View>
            );
          })}
        </Pressable>
        <TextInput
          ref={input}
          value={code}
          onChangeText={(v) => {
            const d = v.replace(/\D/g, "").slice(0, LENGTH);
            setCode(d);
            setError(null);
            if (d.length === LENGTH) verify(d);
          }}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          autoFocus
          maxLength={LENGTH}
          style={{ position: "absolute", opacity: 0, width: 1, height: 1, fontFamily: fontFamily[400] }}
        />
        {error ? <Txt v="body-sm" color="danger" align="center">{error}</Txt> : null}

        <View style={{ alignItems: "center" }}>
          {left > 0 ? (
            <Txt v="body-sm" color="ink-muted">{t("otp.resendIn", { s: left })}</Txt>
          ) : (
            <Pressable onPress={resend}><Txt v="label" weight={600} color="primary">{t("otp.resend")}</Txt></Pressable>
          )}
        </View>
        {__DEV__ ? <Txt v="caption" color="ink-subtle" align="center">{t("otp.demo")}</Txt> : null}
        <View style={{ flex: 1 }} />
        <Button label={t("otp.verify")} onPress={() => verify()} loading={busy} disabled={code.length !== LENGTH} full />
      </View>
    </Screen>
  );
}
