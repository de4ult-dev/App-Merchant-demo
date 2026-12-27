/**
 * What a support message looks like on the way in, whatever the server sent.
 *
 * The dashboard used to trust the response: `m.attachments.map(...)` crashed the whole page when
 * the field was missing, which is what a message written before attachments existed looks like if
 * the API in front of it is older than the patch. Every support read goes through here, so the
 * screens only ever see the shape they expect: an array for attachments, an object or an explicit
 * null for the quote, a boolean for the delete marker.
 */

const isoOrEmpty = (value) => (typeof value === 'string' ? value : '');

/** @returns {import('./types').SupportMessage} */
export function normalizeSupportMessage(raw) {
  const m = raw ?? {};
  const deleted = Boolean(m.deleted);
  return {
    id: String(m.id ?? ''),
    from: m.from === 'support' ? 'support' : 'merchant',
    body: typeof m.body === 'string' ? m.body : '',
    createdAt: isoOrEmpty(m.createdAt),
    deleted,
    deletedAt: typeof m.deletedAt === 'string' ? m.deletedAt : null,
    attachments: Array.isArray(m.attachments)
      ? m.attachments
          .filter((a) => a && a.key)
          .map((a) => ({
            key: String(a.key),
            url: String(a.url ?? ''),
            mimeType: String(a.mimeType ?? ''),
            size: Number(a.size ?? 0),
            kind: a.kind === 'audio' ? 'audio' : 'image',
          }))
      : [],
    replyTo:
      m.replyTo && typeof m.replyTo === 'object'
        ? {
            id: String(m.replyTo.id ?? ''),
            from: m.replyTo.from === 'support' ? 'support' : 'merchant',
            body: typeof m.replyTo.body === 'string' ? m.replyTo.body : '',
            deleted: Boolean(m.replyTo.deleted),
          }
        : null,
  };
}

/** @returns {import('./types').SupportThread} */
export function normalizeSupportThread(raw) {
  const x = raw ?? {};
  return {
    userId: String(x.userId ?? ''),
    name: typeof x.name === 'string' ? x.name : null,
    mobile: typeof x.mobile === 'string' ? x.mobile : null,
    logo: typeof x.logo === 'string' ? x.logo : null,
    merchantId: typeof x.merchantId === 'string' ? x.merchantId : null,
    shopName: typeof x.shopName === 'string' ? x.shopName : null,
    merchantStatus: x.merchantStatus ?? null,
    lastMessage: typeof x.lastMessage === 'string' ? x.lastMessage : '',
    lastFrom: x.lastFrom === 'support' ? 'support' : 'merchant',
    lastAt: isoOrEmpty(x.lastAt),
    messageCount: Number(x.messageCount ?? 0),
  };
}

/** @returns {{ count: number, threads: import('./types').SupportThread[] }} */
export function normalizeSupportThreads(raw) {
  const d = raw ?? {};
  return {
    count: Number(d.count ?? 0),
    threads: Array.isArray(d.threads) ? d.threads.map(normalizeSupportThread) : [],
  };
}

/** @returns {{ count: number, messages: import('./types').SupportMessage[] }} */
export function normalizeSupportThreadPage(raw) {
  const d = raw ?? {};
  return {
    count: Number(d.count ?? 0),
    messages: Array.isArray(d.messages) ? d.messages.map(normalizeSupportMessage) : [],
  };
}
