import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

import { DEVICE_PLATFORMS, DevicePlatform } from '../common/constants';

export type DeviceSessionDocument = HydratedDocument<DeviceSession>;

/**
 * One signed-in device. It holds the hash of the refresh token, so a device can be
 * listed (the data document wants "phones signed in, for push notifications") and
 * revoked on its own.
 */
@Schema({ timestamps: true, collection: 'device_sessions' })
export class DeviceSession {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  user: Types.ObjectId;

  @Prop({ type: String, required: true, maxlength: 120 })
  deviceId: string;

  @Prop({ type: String, trim: true, maxlength: 120, default: null })
  label: string | null;

  @Prop({ type: String, enum: DEVICE_PLATFORMS, default: 'unknown' })
  platform: DevicePlatform;

  @Prop({ type: String, default: null })
  pushToken: string | null;

  @Prop({ type: String, required: true, select: false })
  refreshTokenHash: string;

  @Prop({ type: Date, default: null })
  lastActiveAt: Date | null;

  @Prop({ type: Date, default: null })
  revokedAt: Date | null;

  @Prop({ type: String, default: null })
  ip: string | null;
}

export const DeviceSessionSchema = SchemaFactory.createForClass(DeviceSession);
DeviceSessionSchema.index({ user: 1, deviceId: 1 }, { unique: true });
