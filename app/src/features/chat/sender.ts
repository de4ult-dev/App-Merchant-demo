import { colors } from "../../theme";

const SENDER_COLOURS = ["sender-1", "sender-2", "sender-3", "sender-4"] as const;

/** Each merchant gets one of the four sender colours, the same every time. */
export function senderColour(id: string | null | undefined) {
  let h = 0;
  for (const ch of id ?? "") h = (h * 31 + ch.charCodeAt(0)) | 0;
  return SENDER_COLOURS[Math.abs(h) % SENDER_COLOURS.length];
}

/** The colour itself, for a style. */
export function senderInk(id: string | null | undefined) {
  return colors[senderColour(id)];
}
