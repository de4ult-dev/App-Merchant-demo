import { back } from "../lib/nav";
import { KeyboardAvoidingView, Platform } from "react-native";
import { useTranslation } from "react-i18next";

import { ShopForm } from "../features/ShopForm";
import { useAuth } from "../state/auth";
import { AppBar, Screen } from "../ui/kit";

/** Edit the shop details sent for review; reuses the registration form. */
export default function EditShop() {
  const { t } = useTranslation();
  const merchant = useAuth((s) => s.merchant);
  return (
    <Screen bg="surface">
      <AppBar sub={t("register.last")} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ShopForm existing={merchant?.merchant} onDone={() => back()} />
      </KeyboardAvoidingView>
    </Screen>
  );
}
