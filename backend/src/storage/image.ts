import sharp, { Metadata, Sharp } from 'sharp';
import decodeHeic from 'heic-decode';

import { badRequest } from '../common/api-error';

/** Every stored picture is WebP, whatever the client sent. */
export const WEBP_MIME = 'image/webp';

/** Quality 82 keeps a phone photo visually clean and still a fraction of the original. */
export const WEBP_QUALITY = 82;

/** A 40 megapixel ceiling: bigger than any phone camera, small enough to bound the work. */
export const MAX_IMAGE_PIXELS = 40_000_000;

const ACCEPTED: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

/**
 * The brands a HEIF container can carry. `heic`, `heix`, `hevc` and `hevx` hold HEVC pictures,
 * which is what an iPhone writes; `mif1` and `msf1` are the generic image and sequence brands.
 */
const HEIF_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'];

/** The multipart file the upload routes hand over, narrowed to what this module needs. */
export interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname?: string;
}

export interface PreparedImage {
  buffer: Buffer;
  mimeType: string;
  width: number;
  height: number;
}

/**
 * True when the bytes are a HEIF container, read from the `ftyp` box at the head of the file.
 * Clients are unreliable here: a Windows browser often sends `application/octet-stream` for a
 * `.heic`, so the bytes decide, not the declared type.
 */
export function looksLikeHeif(buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  if (buffer.toString('ascii', 4, 8) !== 'ftyp') return false;
  const brand = buffer.toString('ascii', 8, 12);
  return HEIF_BRANDS.includes(brand);
}

/**
 * The type gate, kept in front of any decoding: the declared type has to be one we accept, or the
 * bytes have to be a HEIF container the client labelled with something unhelpful.
 */
export function assertAcceptedImage(buffer: Buffer, mimeType: string): void {
  if (ACCEPTED.includes(mimeType)) return;
  if (looksLikeHeif(buffer)) return;
  throw badRequest(
    'UNSUPPORTED_FILE_TYPE',
    'Only JPEG, PNG, WebP, HEIC or HEIF images are accepted',
    [{ field: 'file', message: `unsupported type: ${mimeType}` }],
  );
}

/**
 * Turns an uploaded picture into WebP.
 *
 * The type and size checks run before this, so a wrong type or an oversized upload never reaches
 * the decoder. A file whose type looks right but whose bytes are not an image is refused here with
 * `INVALID_IMAGE` rather than being stored as a broken picture.
 *
 * HEIC is special. The prebuilt libvips that ships with sharp leaves the HEVC decoder out, so it
 * reads a HEIC's header and then fails on the pixels ("Support for this compression format has not
 * been built in: HEVC"). A HEIF container is therefore decoded by a WebAssembly HEIF decoder and
 * reaches sharp as raw pixels, which is the one path that works on every platform. The output is
 * the same WebP as every other picture.
 */
export async function toWebp(buffer: Buffer, mimeType: string): Promise<PreparedImage> {
  assertAcceptedImage(buffer, mimeType);

  const heif = looksLikeHeif(buffer) || mimeType === 'image/heic' || mimeType === 'image/heif';
  if (heif) return encodeToWebp(await openWithWasm(buffer), true);

  return encodeToWebp(sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS }));
}

/** Decodes a HEIF container with the WebAssembly decoder and hands sharp the raw pixels. */
async function openWithWasm(buffer: Buffer): Promise<Sharp> {
  let decoded: { width: number; height: number; data: Uint8ClampedArray | Buffer };
  try {
    decoded = await decodeHeic({ buffer });
  } catch (error) {
    throw invalidImage(error);
  }
  if (!decoded.width || !decoded.height) throw invalidImage('the HEIF container held no picture');
  if (decoded.width * decoded.height > MAX_IMAGE_PIXELS) {
    throw badRequest('IMAGE_TOO_LARGE', 'That image has too many pixels to store', [
      { field: 'file', message: `${decoded.width}x${decoded.height} is over the pixel limit` },
    ]);
  }
  // heic-decode hands back RGBA, which is what sharp wants for raw input.
  return sharp(Buffer.from(decoded.data), {
    raw: { width: decoded.width, height: decoded.height, channels: 4 },
    limitInputPixels: MAX_IMAGE_PIXELS,
  });
}

/**
 * @param raw the source is already decoded pixels from the WebAssembly HEIF decoder, so there is no
 *   container format left to check: the decoder producing a picture is the proof.
 */
async function encodeToWebp(source: Sharp, raw = false): Promise<PreparedImage> {
  let metadata: Metadata;
  try {
    metadata = await source.metadata();
  } catch (error) {
    throw invalidImage(error);
  }

  const format = metadata.format;
  if (!raw && (!format || !(ACCEPTED.includes(`image/${format}`) || format === 'heif'))) {
    throw badRequest('INVALID_IMAGE', 'That file is not a JPEG, PNG, WebP, HEIC or HEIF image', [
      { field: 'file', message: `decoded as ${format ?? 'nothing'}` },
    ]);
  }
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (width * height > MAX_IMAGE_PIXELS) {
    throw badRequest('IMAGE_TOO_LARGE', 'That image has too many pixels to store', [
      { field: 'file', message: `${width}x${height} is over the ${MAX_IMAGE_PIXELS} pixel limit` },
    ]);
  }

  try {
    // rotate() applies the EXIF orientation first, so a phone photo is not stored sideways; the
    // WebP encoder keeps the alpha channel, so a transparent PNG stays transparent.
    const encoded = await source
      .rotate()
      .webp({ quality: WEBP_QUALITY, alphaQuality: 100, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    return {
      buffer: encoded.data,
      mimeType: WEBP_MIME,
      width: encoded.info.width,
      height: encoded.info.height,
    };
  } catch (error) {
    throw invalidImage(error);
  }
}

function invalidImage(error: unknown) {
  const detail = error instanceof Error ? error.message : String(error);
  return badRequest('INVALID_IMAGE', 'That file is not a readable image', [
    { field: 'file', message: detail },
  ]);
}
