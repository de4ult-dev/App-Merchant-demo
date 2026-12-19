import { Pressable } from "react-native";

import { useSettings } from "../state/settings";
import { colors, radius } from "../theme";
import { Icon } from "./Icon";
import { Txt } from "./Txt";

/** The small "English / عربي" switch on the login screen (screen 31 will be the full sheet). */
export function LangToggle() {
  const lang = useSettings((s) => s.lang);
  const setLang = useSettings((s) => s.setLang);
  return (
    <Pressable
      onPress={() => setLang(lang === "ar" ? "en" : "ar")}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignSelf: "flex-start" }}
    >
      <Icon name="globe" size={16} color="ink-muted" />
      <Txt v="label" weight={500} color="ink">{lang === "ar" ? "English" : "عربي"}</Txt>
    </Pressable>
  );
}
