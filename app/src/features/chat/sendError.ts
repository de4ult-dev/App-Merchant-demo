import type { TFunction } from "i18next";

import { ApiError, apiHost, errorTag } from "../../api/client";
import { SendError } from "./useThread";

/** Why a message did not go, with the code that names the fault in a screenshot. */
export function sendErrorText(error: unknown, t: TFunction): string {
  const { stage, reason, draft } = error instanceof SendError ? error : { stage: "send", reason: error, draft: undefined };
  const code = reason instanceof ApiError ? reason.code : "";
  if (code === "NO_CONNECTION" || code === "TIMEOUT") return t("chat.noConnection");
  const why = code === "RECORDING_EMPTY" ? "chat.recordingEmpty"
    : code === "FILE_TOO_LARGE" || (reason instanceof ApiError && reason.status === 413) ? "chat.imageTooBig"
    : stage === "upload" ? (draft?.audio ? "chat.voiceFailed" : "chat.imageFailed")
    : "chat.sendFailed";
  return `${t(why)} (${errorTag(reason)} · ${apiHost()})`;
}
