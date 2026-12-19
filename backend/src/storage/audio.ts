import { badRequest } from '../common/api-error';

/** A voice note is stored as the phone recorded it; there is nothing to convert it to. */
export const ACCEPTED_AUDIO: readonly string[] = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
];

/** The ceiling for one voice note. */
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

export interface UploadedAudio {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname?: string;
}

const startsWith = (buffer: Buffer, bytes: number[]) =>
  buffer.length >= bytes.length && bytes.every((byte, index) => buffer[index] === byte);

const ascii = (buffer: Buffer, text: string) =>
  buffer.length >= text.length && buffer.slice(0, text.length).toString('latin1') === text;

/**
 * A voice note is checked by its container, not only by the type the client claims: an
 * audio field that actually carries a picture is refused, the same way the image path
 * refuses a file that is not an image.
 */
export function assertAcceptedAudio(buffer: Buffer, mimeType: string): void {
  if (!buffer || buffer.length === 0) {
    throw badRequest('AUDIO_EMPTY', 'The audio file is empty', [
      { field: 'file', message: 'a file is required' },
    ]);
  }
  if (buffer.length > MAX_AUDIO_BYTES) {
    throw badRequest('AUDIO_TOO_LARGE', 'A voice note is limited to 10 MB', [
      { field: 'file', message: `the file is ${buffer.length} bytes` },
    ]);
  }

  const declared = (mimeType ?? '').toLowerCase();
  const isWebm = startsWith(buffer, [0x1a, 0x45, 0xdf, 0xa3]);
  const isOgg = ascii(buffer, 'OggS');
  // An MP4/M4A starts with a 4-byte box size and then the 'ftyp' brand, so 'ftyp' is at offset 4.
  // Reading it at offset 0 meant a real m4a - what an Android recorder writes - never matched, and
  // every voice note from a phone was refused as an unsupported type.
  const isMp4 = buffer.length >= 8 && ascii(buffer.subarray(4), 'ftyp');
  const isWav = ascii(buffer, 'RIFF');
  const isMp3 = ascii(buffer, 'ID3') || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0);

  const looksAudio = isWebm || isOgg || isMp4 || isWav || isMp3;
  if (!ACCEPTED_AUDIO.includes(declared) || !looksAudio) {
    throw badRequest(
      'AUDIO_TYPE_NOT_SUPPORTED',
      'الصوت لازم يكون webm أو ogg أو mp4 أو mp3 أو wav',
      [{ field: 'file', message: `received ${declared || 'unknown'}` }],
    );
  }
}
