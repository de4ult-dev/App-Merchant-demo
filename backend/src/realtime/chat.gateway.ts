import {
  ConnectedSocket,
  OnGatewayDisconnect,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Server, Socket } from 'socket.io';

import { AppConfig } from '../config/app-config';
import { User, UserDocument } from '../schemas/user.schema';
import { DeviceSession, DeviceSessionDocument } from '../schemas/device-session.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { SessionEvents } from '../common/session-events';
import { ChatsService } from '../chats/chats.service';
import { GroupsService, MERCHANT_GROUP } from '../groups/groups.service';
import { FeedService, audiencesFor } from '../feed/feed.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PresenceService } from '../presence/presence.service';
import { BoardEvents } from './board-events';
import { StatsEvents } from './stats-events';
import { AuthUser } from '../common/decorators/current-user.decorator';

const roomFor = (chatId: string) => `chat:${chatId}`;
/** The dashboard's Home socket: one room, one event. */
const ADMIN_STATS_ROOM = 'admin:stats';
const groupRoom = (groupId: string) => `group:${groupId}`;
const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

interface SocketUser {
  id: string;
  name: string | null;
  role: string;
}

/**
 * Private chat over Socket.io, on the same port and with the same access token as the
 * REST API. The sender of a message always comes from the socket's own token; anything
 * the client puts in a "sender" field is ignored.
 */
@WebSocketGateway({ transports: ['websocket', 'polling'] })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;

  constructor(
    private readonly config: AppConfig,
    private readonly jwt: JwtService,
    private readonly chats: ChatsService,
    private readonly groups: GroupsService,
    private readonly feed: FeedService,
    private readonly notifications: NotificationsService,
    private readonly presence: PresenceService,
    private readonly statsEvents: StatsEvents,
    private readonly boardEvents: BoardEvents,
    private readonly sessionEvents: SessionEvents,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(DeviceSession.name) private readonly sessions: Model<DeviceSessionDocument>,
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
  ) {}

  afterInit(server: Server): void {
    server.use(async (socket, next) => {
      try {
        const fromAuth = (socket.handshake.auth ?? {}) as { token?: string };
        const token = fromAuth.token ?? (socket.handshake.query?.token as string | undefined);
        if (!token) return next(new Error('MISSING_TOKEN'));

        const payload = await this.jwt.verifyAsync(token, {
          secret: this.config.jwt.accessSecret,
        });
        if (payload.typ !== 'access') return next(new Error('INVALID_TOKEN'));

        if (!payload.sid) return next(new Error('INVALID_TOKEN'));
        const [user, session] = await Promise.all([
          this.users.findById(payload.sub).lean(),
          this.sessions.findOne({ _id: payload.sid, user: payload.sub }).select('revokedAt').lean(),
        ]);
        if (!user) return next(new Error('USER_NOT_FOUND'));
        if (!session || session.revokedAt) return next(new Error('SESSION_REVOKED'));

        socket.data.sessionId = String(payload.sid);
        socket.data.user = {
          id: String(user._id),
          name: user.name ?? null,
          role: user.role,
        } satisfies SocketUser;
        return next();
      } catch (error) {
        if ((error as Error)?.name === 'TokenExpiredError') return next(new Error('TOKEN_EXPIRED'));
        return next(new Error('INVALID_TOKEN'));
      }
    });

    // The dashboard's Home listens for this one event: a number that feeds it changed.
    this.statsEvents.setPublisher(() => {
      this.server.to(ADMIN_STATS_ROOM).emit('admin:stats', { at: new Date().toISOString() });
    });

    // An offer appears, changes or closes in the room on every phone at once.
    this.boardEvents.setPublisher(() => {
      this.server.to(groupRoom(MERCHANT_GROUP)).emit('market:changed');
    });

    // A signed-out device loses its sockets at once, not when its token runs out.
    this.sessionEvents.onRevoked(({ userId, sessionId }) => {
      this.server.in(sessionId ? `session:${sessionId}` : `user:${userId}`).disconnectSockets(true);
    });

    // REST sends are pushed into the same rooms through this hook.
    this.chats.setPublisher((chatId, payload) => {
      if (payload.messageDeleted) {
        this.server.to(roomFor(chatId)).emit('chat:message:deleted', payload.messageDeleted);
        return;
      }
      if (payload.read) {
        this.server.to(roomFor(chatId)).emit('chat:read', payload.read);
        return;
      }
      if (payload.delivered) {
        this.server.to(roomFor(chatId)).emit('chat:delivered', payload.delivered);
        return;
      }
      this.server.to(roomFor(chatId)).emit('chat:message', payload);
    });
    this.groups.setPublisher((groupId, payload) => {
      if ((payload as any).messageDeleted) {
        this.server.to(groupRoom(groupId)).emit('group:message:deleted', (payload as any).messageDeleted);
        return;
      }
      this.server.to(groupRoom(groupId)).emit('group:message', payload);
    });
    this.feed.setPublisher((audience, payload) => {
      this.server.to(`feed:${audience}`).emit('feed:announcement', payload);
    });
    // Every signed-in socket sits in its own room, which is where a notification lands.
    this.notifications.setPublisher((recipientId, payload) => {
      this.server.to(`user:${recipientId}`).emit('notification:new', payload);
    });
  }

  async handleConnection(socket: Socket): Promise<void> {
    const user = socket.data.user as SocketUser | undefined;
    if (!user) return;

    let merchantStatus: string | null = null;
    if (user.role === 'merchant') {
      const profile = await this.profiles.findOne({ user: user.id }).select('status').lean();
      merchantStatus = profile?.status ?? null;
    }
    await socket.join([`user:${user.id}`, `session:${socket.data.sessionId}`]);
    // An admin socket also joins the stats room, which is the only thing the dashboard listens to.
    // It is not a merchant connection: presence counts merchants for the market's "connected now",
    // so the dashboard never inflates that number by being open.
    if (user.role === 'admin' || user.role === 'super_admin') await socket.join(ADMIN_STATS_ROOM);
    this.presence.add(user.id, user.role);
    if (user.role === 'merchant') this.statsEvents.bump();
    socket.emit('session', { userId: user.id, role: user.role, merchantStatus });
  }

  handleDisconnect(socket: Socket): void {
    const user = socket.data.user as SocketUser | undefined;
    if (!user) return;
    this.presence.remove(user.id);
    if (user.role === 'merchant') this.statsEvents.bump();
  }

  @SubscribeMessage('chat:join')
  async onJoin(@ConnectedSocket() socket: Socket, @MessageBody() payload: { chatId?: string }) {
    const chatId = String(payload?.chatId ?? '');
    if (!OBJECT_ID.test(chatId)) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'chatId is not a valid id' } };
    }
    const user = socket.data.user as SocketUser;
    if (await this.chats.isParticipant(chatId, user.id)) {
      // Joining the room means the thread is open on his phone, so the other side's messages
      // have arrived: two ticks. Storing a message never does this.
      await this.chats.markDelivered(user.id, chatId).catch(() => undefined);
    }
    if (!(await this.chats.isParticipant(chatId, user.id))) {
      const exists = await this.chats.getForUser(chatId, user.id).catch(() => null);
      return {
        ok: false,
        error: exists
          ? { code: 'BAD_REQUEST', message: 'Could not join this chat' }
          : { code: 'NOT_A_PARTICIPANT', message: 'You are not a participant in this chat' },
      };
    }
    await socket.join(roomFor(chatId));
    return { ok: true, chatId };
  }

  @SubscribeMessage('chat:leave')
  async onLeave(@ConnectedSocket() socket: Socket, @MessageBody() payload: { chatId?: string }) {
    const chatId = String(payload?.chatId ?? '');
    if (OBJECT_ID.test(chatId)) await socket.leave(roomFor(chatId));
    return undefined;
  }

  @SubscribeMessage('chat:message')
  async onMessage(
    @ConnectedSocket() socket: Socket,
    @MessageBody()
    payload: {
      chatId?: string;
      body?: string;
      clientId?: string;
      attachments?: string[];
      replyTo?: string;
    },
  ) {
    const user = socket.data.user as SocketUser;
    const chatId = String(payload?.chatId ?? '');
    if (!OBJECT_ID.test(chatId)) {
      return { ok: false, error: { code: 'BAD_REQUEST', message: 'chatId is not a valid id' } };
    }

    try {
      // Join only after send() has checked this user is in the chat: joining first let anyone
      // listen to any chat by sending one message that failed.
      const { payload: messagePayload } = await this.chats.send(
        chatId,
        user.id,
        String(payload?.body ?? ''),
        Array.isArray(payload?.attachments) ? payload.attachments : undefined,
        typeof payload?.replyTo === 'string' ? payload.replyTo : undefined,
      );
      await socket.join(roomFor(chatId));
      return {
        ok: true,
        clientId: payload?.clientId ?? null,
        message: (messagePayload as { message: unknown }).message,
      };
    } catch (error: any) {
      return {
        ok: false,
        error: { code: error?.code ?? 'BAD_REQUEST', message: error?.message ?? 'Could not send' },
      };
    }
  }

  @SubscribeMessage('feed:join')
  async onFeedJoin(@ConnectedSocket() socket: Socket) {
    const user = await this.current(socket);
    const rooms = audiencesFor(user.role).map((audience) => `feed:${audience}`);
    for (const room of rooms) await socket.join(room);
    return { ok: true, audiences: audiencesFor(user.role) };
  }

  @SubscribeMessage('feed:leave')
  async onFeedLeave(@ConnectedSocket() socket: Socket) {
    for (const room of socket.rooms) {
      if (room.startsWith('feed:')) await socket.leave(room);
    }
    return undefined;
  }

  @SubscribeMessage('group:join')
  async onGroupJoin(@ConnectedSocket() socket: Socket) {
    const user = await this.current(socket);
    try {
      await this.groups.assertCanRead(this.asAuthUser(user));
      await socket.join(groupRoom(MERCHANT_GROUP));
      return { ok: true, groupId: MERCHANT_GROUP };
    } catch (error: any) {
      return {
        ok: false,
        error: { code: error?.code ?? 'FORBIDDEN_ROLE', message: error?.message ?? 'Not allowed' },
      };
    }
  }

  @SubscribeMessage('group:leave')
  async onGroupLeave(@ConnectedSocket() socket: Socket) {
    await socket.leave(groupRoom(MERCHANT_GROUP));
    return undefined;
  }

  @SubscribeMessage('group:message')
  async onGroupMessage(
    @ConnectedSocket() socket: Socket,
    @MessageBody()
    payload: { body?: string; clientId?: string; attachments?: string[]; replyTo?: string },
  ) {
    const user = await this.current(socket);
    try {
      // Same rule as private chats: the room is joined only once send() has allowed this user.
      const { message } = await this.groups.send(
        this.asAuthUser(user),
        String(payload?.body ?? ''),
        Array.isArray(payload?.attachments) ? payload.attachments : undefined,
        typeof payload?.replyTo === 'string' ? payload.replyTo : undefined,
      );
      await socket.join(groupRoom(MERCHANT_GROUP));
      return { ok: true, clientId: payload?.clientId ?? null, message };
    } catch (error: any) {
      return {
        ok: false,
        error: { code: error?.code ?? 'BAD_REQUEST', message: error?.message ?? 'Could not send' },
      };
    }
  }

  @SubscribeMessage('group:typing')
  async onGroupTyping(@ConnectedSocket() socket: Socket) {
    const user = socket.data.user as SocketUser;
    // Only someone already in the room (who passed group:join) may say they're typing in it.
    if (!socket.rooms.has(groupRoom(MERCHANT_GROUP))) return undefined;
    socket.to(groupRoom(MERCHANT_GROUP)).emit('group:typing', {
      groupId: MERCHANT_GROUP,
      userId: user.id,
      name: user.name,
    });
    return undefined;
  }

  /** Re-reads the user: the role can change while the socket is open (e.g. after approval). */
  private async current(socket: Socket): Promise<SocketUser> {
    const cached = socket.data.user as SocketUser;
    const fresh = await this.users.findById(cached.id).select('name role').lean();
    if (!fresh) {
      // The account is gone: drop the connection and give this last call no privileges.
      socket.disconnect(true);
      return { id: cached.id, name: cached.name, role: 'user' };
    }
    const user = { id: cached.id, name: fresh.name ?? null, role: fresh.role } satisfies SocketUser;
    socket.data.user = user;
    return user;
  }

  private asAuthUser(user: SocketUser): AuthUser {
    return {
      id: user.id,
      role: user.role as AuthUser['role'],
      permissions: [],
      name: user.name,
      mobile: '',
      email: null,
    };
  }

  @SubscribeMessage('chat:typing')
  async onTyping(@ConnectedSocket() socket: Socket, @MessageBody() payload: { chatId?: string }) {
    const chatId = String(payload?.chatId ?? '');
    if (!OBJECT_ID.test(chatId)) return undefined;
    const user = socket.data.user as SocketUser;
    if (!socket.rooms.has(roomFor(chatId))) return undefined;
    socket.to(roomFor(chatId)).emit('chat:typing', {
      chatId,
      userId: user.id,
      name: user.name,
    });
    return undefined;
  }
}
