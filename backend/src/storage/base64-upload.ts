import { badRequest } from '../common/api-error';

/** The JSON body a phone sends when it cannot build a multipart request. */
export interface Base64UploadBody {
  /** The file as base64, or a `data:` URL that already carries its type. */
  data?: string;
  mimeType?: string;
  name?: string;
}

export interface DecodedUpload {
  buffer: Buffer;
  mimetype: string;
  originalname?: string;
}

/**
 * A React Native upload dies as a network error before it leaves the phone for some
 * `content://` files: the multipart part never gets built. The same bytes as base64 in a plain
 * JSON body go through the transport the app already uses for every other request, so both
 * upload routes accept either shape. The bytes are validated exactly the same way afterwards.
 */
export function decodeBase64Upload(
  body: Base64UploadBody | undefined,
  maxBytes: number,
): DecodedUpload {
  const raw = typeof body?.data === 'string' ? body.data.trim() : '';
  if (!raw) {
    throw badRequest('FILE_REQUIRED', 'Attach the file in the "data" field', [
      { field: 'data', message: 'base64 data is required' },
    ]);
  }

  // "data:image/jpeg;base64,..." is what FileReader and expo-image-picker produce.
  let mimetype = body?.mimeType ?? '';
  let payload = raw;
  const dataUrl = /^data:([^;,]+)?(?:;[^,]*)?;base64,(.*)$/s.exec(raw);
  if (dataUrl) {
    mimetype = mimetype || dataUrl[1] || '';
    payload = dataUrl[2];
  }

  const buffer = Buffer.from(payload, 'base64');
  if (!buffer.length) {
    throw badRequest('FILE_EMPTY', 'The file is empty', [
      { field: 'data', message: 'the decoded file has no bytes' },
    ]);
  }
  if (buffer.length > maxBytes) {
    throw badRequest(
      'FILE_TOO_LARGE',
      `The file is larger than ${Math.round(maxBytes / (1024 * 1024))} MB`,
      [{ field: 'data', message: `${buffer.length} bytes` }],
    );
  }

  return {
    buffer,
    mimetype: mimetype || 'application/octet-stream',
    originalname: body?.name,
  };
}
