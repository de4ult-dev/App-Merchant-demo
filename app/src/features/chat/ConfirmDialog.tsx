import { Modal, View } from "react-native";
import { useTranslation } from "react-i18next";

import { dark } from "../../theme/dark";
import { radius, shadow } from "../../theme";
import { Line } from "../../ui/layout";
import { Txt } from "../../ui/Txt";
import { Press } from "../../ui/Press";

export interface Confirm {
  title: string;
  body: string;
  action: string;
  run: () => void;
}

/** Asks before something is deleted. Our own dialog, because Alert shows nothing on the web copy. */
export function ConfirmDialog({ ask, onClose }: { ask: Confirm | null; onClose: () => void }) {
  const { t } = useTranslation();
  if (!ask) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Press style={{ flex: 1, backgroundColor: dark.scrim, justifyContent: "center", padding: 32 }} onPress={onClose}>
        <Press accessibilityViewIsModal style={{ backgroundColor: dark.card, borderRadius: radius.lg, padding: 20, gap: 8, ...shadow.pop }}>
          <Txt v="title" style={{ color: dark.ink }}>{ask.title}</Txt>
          <Txt v="body-sm" style={{ color: dark.muted }}>{ask.body}</Txt>
          <Line gap={8} style={{ justifyContent: "flex-end", marginTop: 8 }}>
            <DialogButton label={t("common.cancel")} ink={dark.muted} onPress={onClose} />
            <DialogButton label={ask.action} ink={dark.danger} onPress={() => { onClose(); ask.run(); }} />
          </Line>
        </Press>
      </Press>
    </Modal>
  );
}

function DialogButton({ label, ink, onPress }: { label: string; ink: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ minWidth: 72, height: 44, paddingHorizontal: 14, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? dark.sunken : "transparent" })}>
      <View><Txt v="label" weight={600} style={{ color: ink }}>{label}</Txt></View>
    </Press>
  );
}
