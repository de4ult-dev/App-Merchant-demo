import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";

import { colors } from "../theme";
import { AppMark } from "./AppMark";
import { Txt } from "./Txt";

/** Splash, shown while the saved session is checked. */
export function SplashView() {
  const { t } = useTranslation();
  return (
    <View style={{ flex: 1, backgroundColor: colors["surface-page"], alignItems: "center", justifyContent: "center", gap: 16 }}>
      <AppMark size={88} />
      <Txt v="hero" align="center">سوق موبايل</Txt>
      <Txt v="body" color="ink-muted" align="center">{t("splash.tagline")}</Txt>
      <ActivityIndicator accessibilityLabel={t("chat.connecting")} color={colors.primary} style={{ marginTop: 24 }} />
    </View>
  );
}
