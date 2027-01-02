import { useState } from "react";
import { Alert } from "react-native";
import { useTranslation } from "react-i18next";

import { Button } from "../../ui/kit";
import { Line } from "../../ui/layout";
import { ensurePermission, raiseLocal } from "./local";

/** Raises a real notification with either sound, so the merchant hears them and knows they arrive. */
export function SoundTest() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  async function play(important: boolean) {
    setBusy(true);
    try {
      if (!(await ensurePermission())) {
        Alert.alert(t("soundTest.denied"), t("soundTest.deniedBody"));
        return;
      }
      const kind = important ? "important" : "ordinary";
      await raiseLocal({ title: t(`soundTest.${kind}`), body: t(`soundTest.${kind}Body`), important });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Line gap={10} style={{ padding: 16 }}>
      <Button kind="secondary" size="sm" label={t("soundTest.important")} disabled={busy} onPress={() => { void play(true); }} />
      <Button kind="secondary" size="sm" label={t("soundTest.ordinary")} disabled={busy} onPress={() => { void play(false); }} />
    </Line>
  );
}
