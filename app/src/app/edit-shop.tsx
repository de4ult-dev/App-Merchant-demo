import { router } from "expo-router";
import { KeyboardAvoidingView, Platform } from "react-native";
import { useTranslation } from "react-i18next";

import { ShopForm } from "../features/ShopForm";
import { useAuth } from "../state/auth";
import { AppBar, Screen } from "../ui/kit";

/** Editing what was sent for review ("عدّل" on screen 16). Reuses the form of screen 15. */
export default function EditShop() {
  const { t } = useTranslation();
  const merchant = useAuth((s) => s.merchant);
  return (
    <Screen bg="surface">
      <AppBar sub={t("register.last")} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ShopForm existing={merchant?.merchant} onDone={() => router.back()} />
      </KeyboardAvoidingView>
    </Screen>
  );
}
