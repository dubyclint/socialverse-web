// types/chat.ts
export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed'

export interface MessageReaction {
  emoji: string
  count: number
  /** Whether the viewer is one of the reactors. */
  reacted: boolean
}

export interface QuotedMessage {
  id: string
  senderId: string
  content: string
  senderName?: string
  deleted?: boolean
  /** Megolm ciphertext of an end-to-end encrypted quote. */
  e2ee?: string
}

export interface ChatMessage {
  id: string
  chatId: string
  senderId: string
  senderName: string
  senderAvatar?: string
  /** Set when the message was sent on behalf of a Page. */
  senderPageId?: string
  senderVerified?: boolean
  senderVerifiedType?: string | null
  content: string
  /** Megolm ciphertext (JSON) when the message is end-to-end encrypted; `content` holds the decrypted text. */
  e2ee?: string
  /** Decryption state of an encrypted message. */
  e2eeState?: 'pending' | 'ok' | 'failed'
  /** Decryption keys of end-to-end encrypted attachments (from the decrypted message, never from the server). */
  e2eeFiles?: import('~/utils/e2ee-file').E2eeFile[]
  timestamp: number
  messageType?: 'text' | 'image' | 'video' | 'audio' | 'file' | 'system' | 'gift' | 'contact'
  gift?: { name: string, quantity: number }
  forwarded?: boolean
  status?: MessageStatus
  /** Client-side id of an optimistic message, echoed back by the server. */
  tempId?: string
  attachments?: string[]
  replyTo?: QuotedMessage
  reactions?: MessageReaction[]
  editedAt?: string
  expiresAt?: string
  /** View Once photo/video: the file is only reachable through /api/chat/view-once/:id/open. */
  viewOnce?: { kind: 'image' | 'video', openedByMe?: boolean, openedCount?: number, burned?: boolean }
  deleted?: boolean
  isEdited?: boolean
  isDeleted?: boolean
  translatedText?: string
  translatedLang?: string
}

export interface User {
  id: string
  username: string
  avatar?: string
  isOnline?: boolean
}

export interface TypingUser {
  userId: string
  username: string
  isTyping: boolean
  chatId: string
  activity?: 'typing' | 'recording'
}

export interface Chat {
  id: string
  /** Page conversation: the Page this chat belongs to. */
  pageId?: string
  pageHandle?: string
  isVerified?: boolean
  verifiedType?: string | null
  title?: string
  name?: string
  avatar?: string
  lastMessage?: string
  lastMessageTime?: number
  unreadCount?: number
  isPinned?: boolean
  /** Per-chat disappearing messages; 0 = off. */
  disappearingSeconds?: number
  isMuted?: boolean
  isGroup?: boolean
  type?: 'direct' | 'group'
  /** The other participant of a direct chat. */
  userId?: string
  username?: string
  participantCount?: number
  /** Other members of a group chat (excludes the viewer). */
  members?: ChatMember[]
}

export interface ChatMember {
  userId: string
  name: string
  avatar?: string
}

export interface Translation {
  id: string
  messageId: string
  language: string
  text: string
}

export interface Gift {
  id: string
  senderId: string
  recipientId: string
  amount: number
  type?: string
}
