import type { PhoneModel } from "../api/types";
import { ltr } from "../lib/format";

/** Spec rows for details (02) and compare (03), in a fixed order; empty ones are dropped. */
export function specRows(m: PhoneModel, t: (k: string) => string): [string, string][] {
  const s = m.specs;
  const rows: [string, string | null][] = [
    [t("phone.screen"), s.screen],
    [t("phone.chipset"), s.chipset],
    [t("phone.ram"), s.ramGb ? ltr(`${s.ramGb} GB`) : null],
    [t("phone.storageOptions"), s.storageOptionsGb.length ? ltr(s.storageOptionsGb.join(" / ") + " GB") : null],
    [t("phone.battery"), s.batteryMah ? ltr(`${s.batteryMah} mAh`) : null],
    // The camera reads "48 + 12 + 12 ميجا". Without the isolate the Arabic paragraph takes the
    // plus signs as separators and prints the lenses backwards ("12 + 12 + 48 ميجا"), which is the
    // one spec that was left raw here.
    [t("phone.camera"), s.mainCamera ? ltr(s.mainCamera) : null],
    [t("phone.os"), s.os],
    [t("phone.network"), s.network],
    [t("phone.release"), m.releaseYear ? String(m.releaseYear) : null],
  ];
  return rows.filter((r): r is [string, string] => !!r[1]);
}
