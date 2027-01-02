import { Modal, View } from "react-native";

import { dark } from "../../theme/dark";
import { radius, shadow } from "../../theme";
import { Icon, IconName } from "../../ui/Icon";
import { Line } from "../../ui/layout";
import { Txt } from "../../ui/Txt";
import { afterClose } from "./afterClose";
import { Press } from "../../ui/Press";

export interface MenuAction {
  icon: IconName;
  label: string;
  run: () => void;
  danger?: boolean;
}

/** What a long press on a message or a chat opens: the thing itself, then what can be done with it. */
export function MessageMenu({ open, name, text, actions, onClose }: {
  open: boolean;
  name: string;
  text: string;
  actions: MenuAction[];
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Press style={{ flex: 1, backgroundColor: dark.scrim, justifyContent: "center", padding: 32, gap: 10 }} onPress={onClose}>
        <View style={{ backgroundColor: dark.bubbleIn, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, ...shadow.pop }}>
          {name ? <Txt v="caption" weight={600} style={{ color: dark.action }}>{name}</Txt> : null}
          <Txt v="body" numberOfLines={4} style={{ color: dark.ink }}>{text}</Txt>
        </View>
        <View style={{ backgroundColor: dark.card, borderRadius: radius.lg, overflow: "hidden", ...shadow.pop }}>
          {actions.map((a, i) => (
            <Press
              key={a.label}
              onPress={() => { onClose(); afterClose(a.run); }}
              accessibilityRole="button"
              style={({ pressed }) => ({ backgroundColor: pressed ? dark.sunken : dark.card })}
            >
              <Line gap={12} style={{ height: 50, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderTopColor: dark.border }}>
                <Icon name={a.icon} size={20} tint={a.danger ? dark.danger : dark.muted} />
                <Txt v="body" style={{ flex: 1, color: a.danger ? dark.danger : dark.ink }}>{a.label}</Txt>
              </Line>
            </Press>
          ))}
        </View>
      </Press>
    </Modal>
  );
}
