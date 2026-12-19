import { router } from "expo-router";
import { KeyboardAvoidingView, Platform } from "react-native";
import { useTranslation } from "react-i18next";

import { ShopForm } from "../features/ShopForm";
import { useAuth } from "../state/auth";
import { AppBar, Screen } from "../ui/kit";

/** Screens 15 / 15b · Register shop (or trade without one). */
export default function Register() {
  const { t } = useTranslation();
  return (
    <Screen bg="surface">
      <AppBar sub={t("register.last")} onBack={() => useAuth.getState().signOut()} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ShopForm onDone={() => router.replace("/review")} />
      </KeyboardAvoidingView>
    </Screen>
  );
}
