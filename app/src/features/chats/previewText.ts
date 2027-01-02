import type { IconName } from "../../ui/Icon";

/** Turns a last-message preview marker into display text. */
export function previewText(preview: string | null | undefined, t: (key: string) => string) {
  if (!preview) return "";
  if (preview === "[image]") return t("chats.photo");
  if (preview === "[voice]") return t("chats.voice");
  if (preview === "[file]") return t("chats.file");
  return preview;
}

/** The small icon before a photo, a voice note or a file. */
export function previewIcon(preview: string | null | undefined): IconName | null {
  if (preview === "[image]") return "camera";
  if (preview === "[voice]") return "mic";
  if (preview === "[file]") return "file";
  return null;
}
