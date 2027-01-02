import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";
import { Platform } from "react-native";

import type { PickedImage } from "../api/endpoints";

/** A chat photo does not need to be 12 megapixels: 1600 on the long edge, JPEG at 0.8. */
const LONG_EDGE = 1600;
const QUALITY = 0.8;

/**
 * Shrink a picked photo before it is uploaded, and hand back its bytes as base64 while we are in
 * there. A modern phone photo is 4-10 MB; this lands it around a few hundred KB, which is what makes
 * sending one feel instant instead of waiting on a bar.
 */
export async function preparePhoto(img: PickedImage): Promise<PickedImage> {
  if (Platform.OS === "web") return img;
  // Already the right size, with its bytes in hand.
  if (img.base64 && img.type === "image/jpeg" && img.width && img.height && Math.max(img.width, img.height) <= LONG_EDGE) return img;
  try {
    const wide = (img.width ?? 0) >= (img.height ?? 0);
    const actions: ImageManipulator.Action[] = [];
    if ((img.width ?? 0) > LONG_EDGE || (img.height ?? 0) > LONG_EDGE) {
      actions.push(wide ? { resize: { width: LONG_EDGE } } : { resize: { height: LONG_EDGE } });
    }
    const out = await ImageManipulator.manipulateAsync(img.uri, actions, {
      compress: QUALITY,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    });
    return {
      uri: out.uri,
      name: `${img.name.replace(/\.[^.]+$/, "")}.jpg`,
      type: "image/jpeg",
      base64: out.base64 ?? img.base64 ?? null,
      width: out.width,
      height: out.height,
    };
  } catch {
    // If the resize fails, send what we were given rather than losing the photo.
    return img;
  }
}

/** The recorded note's bytes as base64, for the JSON upload path. */
export async function readBase64(uri: string): Promise<string | null> {
  if (Platform.OS === "web") return null;
  try {
    return await FileSystem.readAsStringAsync(uri, { encoding: "base64" });
  } catch {
    return null;
  }
}
