import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

import {
  ADMIN_PERMISSIONS,
  AdminPermission,
  USER_ROLES,
  UserRole,
} from '../common/constants';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true, collection: 'users' })
export class User {
  @Prop({ type: String, trim: true, maxlength: 80, default: null })
  name: string | null;

  /** The login identity. Stored normalised as +<country><number>. */
  @Prop({ type: String, required: true, unique: true, trim: true, maxlength: 20 })
  mobile: string;

  @Prop({ type: String, trim: true, lowercase: true, maxlength: 160, default: null })
  email: string | null;

  @Prop({ type: String, enum: USER_ROLES, default: 'user', index: true })
  role: UserRole;

  /** Only for role "admin": what a super admin granted this admin. */
  @Prop({ type: [String], enum: ADMIN_PERMISSIONS, default: [] })
  permissions: AdminPermission[];

  /** Only for role "distributor": the company whose prices this account maintains. */
  @Prop({ type: String, trim: true, maxlength: 120, default: null })
  companyName: string | null;

  @Prop({ type: Date, default: null })
  lastActiveAt: Date | null;
}

export const UserSchema = SchemaFactory.createForClass(User);
