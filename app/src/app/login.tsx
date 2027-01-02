import { push } from "../lib/nav";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";

import { ApiError } from "../api/client";
import { auth } from "../api/endpoints";
import { useAuth } from "../state/auth";
import { colors, radius } from "../theme";
import { fontFamily } from "../theme/type";
import { Button, Screen } from "../ui/kit";
import { LangToggle } from "../ui/LangToggle";
import { AppMark } from "../ui/AppMark";
import { Txt } from "../ui/Txt";
import { Note, useBottomSpace } from "../ui/layout";

/** Login: one screen for sign in and sign up; the backend knows if the number is new. */
export default function Login() {
  const bottom = useBottomSpace();
  const { t } = useTranslation();
  const [mobile, setMobile] = useState(useAuth.getState().pendingMobile?.replace(/^\+20/, "0") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const digits = mobile.replace(/\D/g, "");
  const valid = /^01\d{9}$/.test(digits);

  async function send() {
    if (!valid) return setError(t("login.invalid"));
    setBusy(true);
    setError(null);
    try {
      await auth.requestOtp(digits);
      useAuth.getState().setPendingMobile(digits);
      push("/otp");
    } catch (e) {
      if (e instanceof ApiError && e.code === "OTP_COOLDOWN") {
        // A code was sent a moment ago: it still works, go enter it.
        useAuth.getState().setPendingMobile(digits);
        push("/otp");
      } else setError(e instanceof ApiError && e.status === 0 ? t("common.network") : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, gap: 24, paddingBottom: bottom }} keyboardShouldPersistTaps="handled">
          <LangToggle />
          <View style={{ gap: 8, marginTop: 24 }}>
            <AppMark />
            <Txt v="title-lg">{t("login.title")}</Txt>
            <Txt v="body" color="ink-muted">{t("login.sub")}</Txt>
          </View>
          <View style={{ gap: 6 }}>
            <Txt v="label">{t("login.mobile")}</Txt>
            {/* The number field is always left-to-right: +20 then the number. */}
            <View style={{ flexDirection: "row", direction: "ltr", height: 52, borderRadius: radius.md, borderWidth: error ? 2 : 1, borderColor: error ? colors.danger : colors["border-strong"], overflow: "hidden" }}>
              <View style={{ paddingHorizontal: 14, justifyContent: "center", backgroundColor: colors["surface-sunken"], borderRightWidth: 1, borderRightColor: colors.border }}>
                <Txt v="body" weight={500} ltr>+20</Txt>
              </View>
              <TextInput
                value={mobile}
                onChangeText={(v) => { setMobile(v); setError(null); }}
                placeholder={t("login.mobilePh")}
                placeholderTextColor={colors["ink-subtle"]}
                keyboardType="phone-pad"
                maxLength={13}
                autoFocus
                onSubmitEditing={send}
                style={{ flex: 1, paddingHorizontal: 14, fontFamily: fontFamily[500], fontSize: 18, color: colors.ink, textAlign: "left", writingDirection: "ltr" }}
              />
            </View>
            {error ? <Txt v="caption" color="danger">{error}</Txt> : null}
          </View>
          <View style={{ flex: 1 }} />
          {/*: who the market is for, said before the first tap, not after a rejection. */}
          <Note>{t("login.merchantsOnly")}</Note>
          <Button label={t("login.send")} onPress={send} loading={busy} disabled={!valid} full />
          <Txt v="caption" color="ink-muted" align="center">{t("login.terms")}</Txt>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
