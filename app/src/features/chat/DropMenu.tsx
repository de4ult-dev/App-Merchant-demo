import { ReactNode } from "react";
import { Modal, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";

import { useIsRTL } from "../../state/settings";
import { radius, shadow } from "../../theme";
import { dark } from "../../theme/dark";
import { Icon } from "../../ui/Icon";
import { Line } from "../../ui/layout";
import { Press } from "../../ui/Press";
import { Txt } from "../../ui/Txt";
import { afterClose } from "./afterClose";
import { MenuAction } from "./MessageMenu";

/** The menu that drops from a header's three dots, over the screen as it is. */
export function DropMenu({ open, actions, onClose }: {
  open: boolean;
  actions: (MenuAction & { end?: ReactNode })[];
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const rtl = useIsRTL();
  const { t } = useTranslation();
  if (!open) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Press style={{ flex: 1 }} onPress={onClose} accessibilityLabel={t("common.close")} />
      <View
        style={{
          position: "absolute", top: insets.top + 54, [rtl ? "left" : "right"]: 8, width: 232, paddingVertical: 6, overflow: "hidden",
          backgroundColor: dark.sunken, borderRadius: radius.lg, borderWidth: 1, borderColor: dark.raised, ...shadow.pop,
        }}
      >
        {actions.map((a) => (
          <Press
            key={a.label}
            onPress={() => { onClose(); afterClose(a.run); }}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            style={({ pressed }) => ({ backgroundColor: pressed ? dark.raised : "transparent" })}
          >
            <Line gap={12} style={{ height: 48, paddingHorizontal: 16 }}>
              <Icon name={a.icon} size={19} tint={a.danger ? dark.danger : dark.muted} />
              <Txt v="label" style={{ flex: 1, color: a.danger ? dark.danger : dark.ink }}>{a.label}</Txt>
              {a.end}
            </Line>
          </Press>
        ))}
      </View>
    </Modal>
  );
}
