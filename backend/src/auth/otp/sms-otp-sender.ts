import { Injectable } from '@nestjs/common';
import { OtpMessage, OtpSender } from './otp-sender.interface';

/**
 * The real SMS adapter. Deliberately not implemented: the provider is not chosen yet
 * (the stack document names a local Egyptian provider, with Twilio Verify as the
 * alternative). Implement send() against the chosen provider and set OTP_SENDER=sms.
 */
@Injectable()
export class SmsOtpSender implements OtpSender {
  readonly name = 'sms';

  async send(_message: OtpMessage): Promise<void> {
    throw new Error(
      'The SMS OTP provider is not implemented yet. Set OTP_SENDER=log for the demo, ' +
        'or implement SmsOtpSender.send() against the chosen provider.',
    );
  }
}
