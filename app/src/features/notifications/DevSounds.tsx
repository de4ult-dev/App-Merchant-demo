import * as Notifications from "expo-notifications";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { useTranslation } from "react-i18next";

import { colors, radius } from "../../theme";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";
import { ensureChannels, raiseLocal } from "./local";

/**
 * Development only: hear both notification sounds without needing someone to message him.
 *
 * It fires one notification on the followed channel and, a second later, one on the other, so the
 * two tones can be compared in the shade. Gated on __DEV__ at the call site, so a release build
 * never renders it. If notifications were never allowed it asks for the permission and says so
 * instead of quietly doing nothing.
 */
export function DevSoundsRow() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  async function fire() {
    if (busy) return;
    setBusy(true);
    try {
      await ensureChannels();
      const current = await Notifications.getPermissionsAsync();
      const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
      if (!granted) {
        Alert.alert(t("devSounds.denied"), t("devSounds.deniedBody"));
        return;
      }
      await raiseLocal({ title: t("devSounds.followedTitle"), body: t("devSounds.followedBody"), followed: true, data: { dev: true } });
      setTimeout(() => {
        void raiseLocal({ title: t("devSounds.otherTitle"), body: t("devSounds.otherBody"), followed: false, data: { dev: true } });
      }, 1000);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ marginHorizontal: 16, marginTop: 24 }}>
      <Pressable
        onPress={() => void fire()}
        accessibilityRole="button"
        accessibilityLabel={t("devSounds.title")}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors["surface-sunken"], borderWidth: 1, borderColor: colors.border }}
      >
        <Icon name="bell" size={20} color="primary" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="label" weight={600}>{t("devSounds.title")}</Txt>
          <Txt v="caption" color="ink-muted">{t("devSounds.body")}</Txt>
        </View>
      </Pressable>
    </View>
  );
}
