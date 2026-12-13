import { io } from 'socket.io-client'

export const SERVER_URL = 'https://chattingappserver-production-1d7ffaf1.up.railway.app'

export function connectSocket() {
  return io(SERVER_URL, {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
  })
}

const SIGNAL_TYPES = new Set([
  'call-offer',
  'call-answer',
  'ice-candidate',
  'call-hangup',
  'call-reject',
])

export function isSignalMessage(msg) {
  return SIGNAL_TYPES.has(msg?.type)
}

export function normalizeIncoming(payload) {
  if (payload == null) return null
  let data = payload
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data)
    } catch {
      return { type: 'text', content: data }
    }
  }
  if (data && typeof data === 'object' && 'message' in data && ('roomId' in data || 'whom' in data)) {
    return normalizeIncoming(data.message)
  }
  if (typeof data === 'string') {
    return { type: 'text', content: data }
  }
  return data
}

export const RECEIVE_EVENTS = ['receive', 'message', 'send', 'chat', 'newMessage', 'msg']
