export interface TripMember {
  id: number
  username: string
  avatar_url?: string | null
}

export interface ChatReaction {
  emoji: string
  count: number
  users: { user_id: number; username: string }[]
}

export interface CollabAiAction {
  tool: string
  label: string
  success: boolean
  detail?: string
}

export interface CollabChatMessage {
  id: number
  user_id: number
  username: string
  user_avatar?: string | null
  text: string
  created_at: string
  visibility?: 'team' | 'private'
  source?: 'human' | 'ai'
  reply_to?: number | null
  reply_text?: string | null
  reply_username?: string | null
  reactions?: ChatReaction[]
  ai_actions?: CollabAiAction[]
  _deleted?: boolean
}

export type ChatView = 'team' | 'private'

export interface ViewBucket {
  messages: CollabChatMessage[]
  hasMore: boolean
  loaded: boolean
}
