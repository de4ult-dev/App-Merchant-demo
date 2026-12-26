import { SetMetadata } from '@nestjs/common';

export const STRICT_LIMIT_KEY = 'strictLimit';

/**
 * Puts a route under the "strict" rate limit (THROTTLE_OTP_PER_MINUTE per IP) on top of the
 * default one. For routes that send SMS or can be used to guess codes or enumerate numbers.
 */
export const StrictLimit = () => SetMetadata(STRICT_LIMIT_KEY, true);
