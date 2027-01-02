import { Platform } from "react-native";

/** iOS drops a dialog or picker opened while a modal is still closing, so the action waits for it. */
export function afterClose(run: () => void) {
  if (Platform.OS === "ios") setTimeout(run, 350);
  else run();
}
