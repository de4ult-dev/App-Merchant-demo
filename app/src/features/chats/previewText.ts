/** Turns a last-message preview marker into display text. */
export function previewText(preview: string | null | undefined, t: (key: string) => string) {
  if (!preview) return "";
  if (preview === "[image]") return `📷 ${t("chats.photo")}`;
  if (preview === "[voice]") return `🎤 ${t("chats.voice")}`;
  if (preview === "[file]") return t("chats.file");
  return preview;
}
