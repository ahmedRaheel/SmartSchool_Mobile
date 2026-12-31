import type { Actor } from './workspace';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (v: unknown): v is string => typeof v === 'string' && uuid.test(v) && v !== '00000000-0000-0000-0000-000000000000';
const record = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Invalid communication response.');
  return v as Record<string, unknown>;
};
const str = (v: unknown): string => typeof v === 'string' ? v : '';
const count = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) throw new Error('Invalid communication response.');
  return v;
};
const rows = (v: unknown): unknown[] => {
  if (!Array.isArray(v)) throw new Error('Invalid communication response.');
  return v;
};
export function canCommunicate(actor: Actor): boolean {
  return id(actor.tenantId) && id(actor.userId) && !actor.mustChangePassword && !actor.isImpersonated;
}
export function notificationPath(actor: Actor, suffix = '', page = 1): string {
  if (!canCommunicate(actor) || !Number.isSafeInteger(page) || page < 1) throw new Error('School account scope is required.');
  if (suffix && suffix !== '/unread-count' && suffix !== '/read-all' && !/^\/[0-9a-f-]{36}\/read$/i.test(suffix)) throw new Error('Invalid notification action.');
  return '/communication/notification' + suffix + '?tenantId=' + actor.tenantId + '&recipientUserId=' + actor.userId +
    (suffix ? '' : '&page=' + page + '&pageSize=25');
}
export function conversationPath(conversationId: string, operation: 'messages' | 'read'): string {
  if (!id(conversationId)) throw new Error('Invalid conversation.');
  return '/communication/chat/conversations/' + conversationId + '/' + operation;
}
export type Notification = { id: string; title: string; message: string; isRead: boolean; occurredAt: string };
export type NotificationPage = { items: Notification[]; totalCount: number };
export function parseNotifications(value: unknown, actor: Actor): NotificationPage {
  const page = record(value);
  const items = rows(page.items).map(item => {
    const r = record(item);
    if (!id(r.id) || r.tenantId !== actor.tenantId || r.recipientUserId !== actor.userId ||
        typeof r.isRead !== 'boolean' || typeof r.title !== 'string' || typeof r.message !== 'string') throw new Error('Invalid notification scope.');
    return {id:r.id,title:r.title,message:r.message,isRead:r.isRead,occurredAt:str(r.occurredAt)};
  });
  return {items,totalCount:count(page.totalCount)};
}
export function parseUnread(value: unknown, actor: Actor): number {
  const r = record(value);
  if (r.tenantId !== actor.tenantId || r.recipientUserId !== actor.userId) throw new Error('Invalid notification scope.');
  return count(r.unreadCount);
}
export type Conversation = { id: string; title: string; lastMessage: string; unreadCount: number; isClosed: boolean };
export function parseConversations(value: unknown, actor: Actor): Conversation[] {
  return rows(value).map(item => {
    const r=record(item);
    if (!id(r.conversationId) || r.tenantId !== actor.tenantId || typeof r.title !== 'string' || typeof r.isClosed !== 'boolean') throw new Error('Invalid conversation scope.');
    return {id:r.conversationId,title:r.title,lastMessage:str(r.lastMessage),unreadCount:count(r.unreadCount),isClosed:r.isClosed};
  });
}
export type Message = { id: string; sender: string; mine: boolean; message: string; sentAt: string };
export function parseMessages(value: unknown, actor: Actor, conversationId: string): Message[] {
  return rows(value).map(item => {
    const r=record(item);
    if (!id(r.messageId) || !id(r.senderUserId) || r.tenantId !== actor.tenantId || r.conversationId !== conversationId || typeof r.message !== 'string') throw new Error('Invalid message scope.');
    return {id:r.messageId,sender:str(r.senderDisplayName)||'School member',mine:r.senderUserId===actor.userId,message:r.message,sentAt:str(r.sentAt)};
  });
}
export function messageBody(draft: string): { message: string } {
  const message=draft.trim();
  if (!message || message.length>5000) throw new Error('Enter a message of 1–5000 characters.');
  return {message};
}
