/**
 * The API shapes, in one place. Everything a client reads is built here, so the
 * anonymous-offer rules cannot leak the merchant through some other endpoint.
 */

export function idOf(value: any): string | null {
  if (!value) return null;
  if (value._id) return String(value._id);
  return String(value);
}

export function userBrief(user: any): { id: string | null; name: string | null; role: string | null } | null {
  if (!user) return null;
  return { id: idOf(user), name: user.name ?? null, role: user.role ?? null };
}

export function serializeRequest(request: any, extras: Record<string, unknown> = {}) {
  const buyerDoc = request.buyer && request.buyer.name !== undefined ? request.buyer : null;
  return {
    id: idOf(request),
    buyer: buyerDoc ? userBrief(buyerDoc) : { id: idOf(request.buyer), name: null, role: null },
    brand: request.brand ?? null,
    model: request.model ?? null,
    storage: request.storage ?? null,
    condition: request.condition ?? null,
    quantity: request.quantity ?? 1,
    priceHint: request.priceHint ?? null,
    currency: request.currency ?? null,
    notes: request.notes ?? null,
    status: request.status,
    winningOffer: idOf(request.winningOffer),
    closedAt: request.closedAt ?? null,
    cancelledAt: request.cancelledAt ?? null,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
    ...extras,
  };
}

/**
 * A public offer. The merchant's identity appears only when revealTrader is set:
 * for admins, and for the request owner on the offer they picked.
 */
export function serializeOffer(offer: any, options: { viewerId?: string; revealTrader?: boolean } = {}) {
  const { viewerId, revealTrader = false } = options;
  const merchantId = idOf(offer.merchant);
  const data: Record<string, unknown> = {
    id: idOf(offer),
    request: idOf(offer.request),
    merchantAlias: offer.merchantAlias,
    price: offer.price,
    currency: offer.currency,
    condition: offer.condition,
    warranty: offer.warranty ?? null,
    deliveryTimeDays: offer.deliveryTimeDays ?? null,
    notes: offer.notes ?? null,
    status: offer.status,
    isMine: Boolean(viewerId && merchantId && merchantId === String(viewerId)),
    pickedAt: offer.pickedAt ?? null,
    createdAt: offer.createdAt,
    updatedAt: offer.updatedAt,
  };
  if (revealTrader && offer.merchant && offer.merchant.name !== undefined) {
    data.merchant = {
      id: merchantId,
      name: offer.merchant.name ?? null,
      mobile: offer.merchant.mobile ?? null,
      email: offer.merchant.email ?? null,
      shopNameAr: offer.merchant.shopNameAr ?? null,
      shopNameEn: offer.merchant.shopNameEn ?? null,
    };
  }
  return data;
}

/**
 * The message a reply answers: enough for a quote strip, never the whole thread. `replyTo` is
 * either a populated document or a bare id; an id alone means it was not populated.
 */
export function serializeReply(message: any) {
  if (!message || !message._id) return null;
  const firstAttachment = (message.attachments ?? [])[0];
  return {
    id: idOf(message),
    sender: message.sender && message.sender.name !== undefined ? userBrief(message.sender) : null,
    body: message.body ?? '',
    attachmentKind: firstAttachment
      ? String(firstAttachment.mimeType ?? '').startsWith('audio/')
        ? 'audio'
        : 'image'
      : null,
  };
}

export function serializeMessage(message: any, urlFor?: (key: string) => string) {
  // A message deleted for both sides keeps its place in the thread as a marker: the reader
  // sees that something was here and that it was removed, not a hole in the conversation.
  const deleted = Boolean(message.deletedForEveryone);
  return {
    id: idOf(message),
    chat: idOf(message.chat),
    sender: userBrief(message.sender),
    deleted,
    deletedAt: message.deletedAt ?? null,
    body: deleted ? '' : message.body ?? '',
    // A message written before attachments existed has no such field: it reads as an empty list.
    attachments: deleted
      ? []
      : (Array.isArray(message.attachments) ? message.attachments : []).map((attachment: any) => ({
          key: attachment.key,
          url: urlFor ? urlFor(attachment.key) : null,
          mimeType: attachment.mimeType,
          size: attachment.size,
          kind: String(attachment.mimeType ?? '').startsWith('audio/') ? 'audio' : 'image',
        })),
    replyTo: serializeReply(message.replyTo),
    createdAt: message.createdAt,
    deliveredAt: message.deliveredAt ?? null,
    readAt: message.readAt ?? null,
  };
}

/** Whose the newest message is, and how far it got. */
export type LastMessageState = { sender: unknown; deliveredAt: Date | null; readAt: Date | null };

export function serializeChat(
  chat: any,
  options: { viewerId?: string; unreadCount?: number; lastMessage?: LastMessageState } = {},
) {
  const { viewerId } = options;
  const participants = (chat.participants ?? []).map((participant: any) =>
    participant && participant.name !== undefined
      ? userBrief(participant)
      : { id: idOf(participant), name: null, role: null },
  );
  const counterpart = viewerId
    ? participants.find((participant: any) => participant.id !== String(viewerId)) ?? null
    : null;

  const request = chat.request && chat.request.brand !== undefined ? chat.request : null;

  return {
    id: idOf(chat),
    kind: chat.kind ?? null,
    participants,
    counterpart,
    pinned: viewerId ? (chat.pinnedBy ?? []).some((id: any) => String(id) === String(viewerId)) : false,
    muted: viewerId ? (chat.mutedBy ?? []).some((id: any) => String(id) === String(viewerId)) : false,
    request: request
      ? {
          id: idOf(request),
          brand: request.brand ?? null,
          model: request.model ?? null,
          storage: request.storage ?? null,
          condition: request.condition ?? null,
          quantity: request.quantity ?? 1,
          status: request.status,
        }
      : { id: idOf(chat.request) },
    offer: idOf(chat.offer),
    post:
      chat.post && chat.post.brand !== undefined
        ? {
            id: idOf(chat.post),
            brand: chat.post.brand ?? null,
            model: chat.post.model ?? null,
            price: chat.post.price ?? null,
            currency: chat.post.currency ?? null,
            status: chat.post.status ?? null,
          }
        : idOf(chat.post),
    lastMessage: chat.lastMessageAt
      ? {
          preview: chat.lastMessagePreview ?? null,
          at: chat.lastMessageAt,
          ...(options.lastMessage && {
            mine: String(options.lastMessage.sender) === String(viewerId),
            deliveredAt: options.lastMessage.deliveredAt ?? null,
            readAt: options.lastMessage.readAt ?? null,
          }),
        }
      : null,
    unreadCount: options.unreadCount ?? 0,
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
  };
}
