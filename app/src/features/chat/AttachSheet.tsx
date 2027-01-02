import { Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { dark } from "../../theme/dark";
import { radius, shadow } from "../../theme";
import { Icon, IconName } from "../../ui/Icon";
import { Line } from "../../ui/layout";
import { Txt } from "../../ui/Txt";

export type AttachChoice = "phone" | "photo" | "camera";

const CHOICES: Record<AttachChoice, { icon: IconName; fill: string }> = {
  photo: { icon: "image", fill: "#7c4dce" },
  camera: { icon: "camera", fill: "#d23f6d" },
  phone: { icon: "mobile", fill: "#1f6fc4" },
};

/** What can go with a message: coloured circles in one row, over the thread. */
export function AttachSheet({ open, choices, hint, onClose, onPick }: {
  open: boolean;
  choices: AttachChoice[];
  hint?: string;
  onClose: () => void;
  onPick: (choice: AttachChoice) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("common.close")} />
      <View style={{ backgroundColor: dark.card, marginHorizontal: 8, marginBottom: insets.bottom + 8, borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 20, gap: 16, ...shadow.pop }}>
        <Line gap={0} style={{ justifyContent: "space-evenly" }}>
          {choices.map((choice) => (
            <Pressable key={choice} onPress={() => onPick(choice)} accessibilityRole="button" style={{ flex: 1, alignItems: "center", gap: 6 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: CHOICES[choice].fill }}>
                <Icon name={CHOICES[choice].icon} tint="#ffffff" />
              </View>
              <Txt v="caption" align="center" style={{ color: dark.ink }}>{t(`attach.${choice}`)}</Txt>
            </Pressable>
          ))}
        </Line>
        {hint ? <Txt v="caption" style={{ color: dark.muted }} align="center">{hint}</Txt> : null}
      </View>
    </Modal>
  );
}
