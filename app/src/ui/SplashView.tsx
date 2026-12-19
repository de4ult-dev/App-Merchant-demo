import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";

import { colors } from "../theme";
import { AppMark } from "./AppMark";
import { Txt } from "./Txt";

/** Screen 12 · Splash, shown while the saved session is checked. */
export function SplashView() {
  const { t } = useTranslation();
  return (
    <View style={{ flex: 1, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", gap: 16 }}>
      <AppMark size={88} />
      <Txt v="hero" color="on-primary" align="center">سوق موبايل</Txt>
      <Txt v="body" color="on-primary-muted" align="center">{t("splash.tagline")}</Txt>
      <ActivityIndicator color={colors["on-primary"]} style={{ marginTop: 24 }} />
    </View>
  );
}
