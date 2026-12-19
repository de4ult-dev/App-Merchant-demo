import { badRequest } from '../common/api-error';

/** A voice note is stored as the phone recorded it; there is nothing to convert it to. */
export const ACCEPTED_AUDIO: readonly string[] = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mp4a-latm',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/aac',
  'audio/x-aac',
];

/** The container the bytes actually hold, whatever the client called them. */
export type AudioContainer = 'webm' | 'ogg' | 'mp4' | 'wav' | 'mp3' | null;

export function sniffAudio(buffer: Buffer): AudioContainer {
  if (startsWith(buffer, [0x1a, 0x45, 0xdf, 0xa3])) return 'webm';
  if (ascii(buffer, 'OggS')) return 'ogg';
  // MP4, M4A and 3GP are a chain of boxes: 4-byte size, 4-byte type. 'ftyp' is normally first, but
  // some encoders put a free/skip box ahead of it, so walk the first few boxes instead of trusting
  // offset 4 - and walk them properly, so a file that merely contains the letters "ftyp" is not
  // mistaken for one.
  let box = 0;
  for (let i = 0; i < 6 && box + 8 <= buffer.length; i += 1) {
    const size = buffer.readUInt32BE(box);
    const type = buffer.subarray(box + 4, box + 8).toString('latin1');
    if (type === 'ftyp') return 'mp4';
    if (!['free', 'skip', 'wide', 'moov', 'mdat', 'styp'].includes(type) || size < 8) break;
    box += size;
  }
  if (ascii(buffer, 'RIFF')) return 'wav';
  if (ascii(buffer, 'ID3') || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) return 'mp3';
  return null;
}

/** One canonical type per container, so the stored key always keeps a playable extension. */
export function canonicalAudioMime(declared: string, container: AudioContainer): string {
  switch (container) {
    case 'mp4':
      return 'audio/mp4';
    case 'webm':
      return 'audio/webm';
    case 'ogg':
      return 'audio/ogg';
    case 'wav':
      return 'audio/wav';
    case 'mp3':
      return 'audio/mpeg';
    default:
      return declared || 'application/octet-stream';
  }
}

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
  const container = sniffAudio(buffer);
  // The bytes decide. The declaration only has to not contradict them: a phone may call the same
  // m4a audio/mp4, audio/m4a, audio/x-m4a or nothing at all, and none of those should matter.
  const declaredIsAudio =
    declared === '' || declared === 'application/octet-stream' || ACCEPTED_AUDIO.includes(declared);
  if (!container || !declaredIsAudio) {
    throw badRequest(
      'AUDIO_TYPE_NOT_SUPPORTED',
      'الصوت لازم يكون webm أو ogg أو mp4 أو mp3 أو wav',
      [
        {
          field: 'file',
          message: `received ${declared || 'nothing'}, bytes look like ${container ?? 'no audio container'}`,
        },
      ],
    );
  }
}
