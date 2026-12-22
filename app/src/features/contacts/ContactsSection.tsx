import { Pressable, View } from "react-native";
import { useTranslation } from "react-i18next";

import { push } from "../../lib/nav";
import { colors, radius } from "../../theme";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Txt";

/**
 * The way into the address book from Messages: one row that opens the contacts screen.
 *
 * Nothing about his contacts is read or drawn here — the list, its search and its permission
 * states live on that screen, and a chat still only appears in this list once he has sent a
 * message from it.
 */
export function ContactsSection() {
  const { t } = useTranslation();
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
      <Pressable
        onPress={() => push("/contacts")}
        accessibilityRole="button"
        accessibilityLabel={t("contacts.title")}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}
      >
        <Icon name="user" size={20} color="primary" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="label" weight={600}>{t("contacts.title")}</Txt>
          <Txt v="caption" color="ink-muted">{t("contacts.openBody")}</Txt>
        </View>
        <Icon name="chevron-start" size={16} color="ink-muted" />
      </Pressable>
    </View>
  );
}
