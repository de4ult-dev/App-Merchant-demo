import { Injectable, Logger } from '@nestjs/common';
import { OtpMessage, OtpSender } from './otp-sender.interface';

/**
 * Development sender: writes the fixed test code to the server log.
 * No SMS is sent and nothing is charged.
 */
@Injectable()
export class LogOtpSender implements OtpSender {
  readonly name = 'log';
  private readonly logger = new Logger('OtpSender');

  async send({ mobile, code, ttlSeconds }: OtpMessage): Promise<void> {
    this.logger.log(
      `login code for ${mobile} is ${code} (valid ${ttlSeconds}s, not sent by SMS)`,
    );
  }
}
