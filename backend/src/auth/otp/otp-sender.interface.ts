export interface OtpMessage {
  mobile: string;
  code: string;
  ttlSeconds: number;
}

/**
 * How a login code reaches the phone. The demo writes it to the log; a real SMS
 * provider plugs in here without touching the OTP service.
 */
export interface OtpSender {
  readonly name: string;
  send(message: OtpMessage): Promise<void>;
}

export const OTP_SENDER = 'OTP_SENDER';
