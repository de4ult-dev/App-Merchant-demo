import { Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { colors, radius, shadow } from "../../theme";
import { Icon, IconName } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

export type AttachChoice = "phone" | "photo" | "camera";

/** The room's "+" sheet: share a phone from the catalog, a photo, or the camera. */
export function AttachSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (choice: AttachChoice) => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const items: { choice: AttachChoice; icon: IconName; label: string }[] = [
    { choice: "phone", icon: "mobile", label: t("attach.phone") },
    { choice: "photo", icon: "image", label: t("attach.photo") },
    { choice: "camera", icon: "camera", label: t("attach.camera") },
  ];
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityLabel={t("common.close")} />
      <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: 16, paddingBottom: insets.bottom + 16, gap: 16, ...shadow.sheet }}>
        <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: colors["border-strong"] }} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 16 }}>
          {items.map((item) => (
            <Pressable key={item.choice} onPress={() => onPick(item.choice)} accessibilityRole="button" style={{ width: "33.33%", alignItems: "center", gap: 6 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: colors["surface-sunken"] }}>
                <Icon name={item.icon} color="ink" />
              </View>
              <Txt v="caption" align="center">{item.label}</Txt>
            </Pressable>
          ))}
        </View>
        <Txt v="caption" color="ink-muted" align="center">{t("attach.chatHint")}</Txt>
      </View>
    </Modal>
  );
}
