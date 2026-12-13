import { SERVER_URL } from './socket'

function asList(data) {
  if (!data) return []
  if (Array.isArray(data)) return data
  if (Array.isArray(data.messages)) return data.messages
  if (Array.isArray(data.data)) return data.data
  if (Array.isArray(data.history)) return data.history
  return []
}

function normalizeStored(raw, fallbackRoom) {
  if (!raw || typeof raw !== 'object') return null
  const content = raw.content ?? raw.message ?? raw.text ?? raw.body
  if (content == null && !raw.type) return null
  return {
    id: raw.id || raw._id || raw.messageId,
    senderId: raw.senderId || raw.sender?._id || raw.sender || raw.from,
    senderName: raw.senderName || raw.sender?.name || raw.sender?.username || raw.name || 'User',
    timestamp: new Date(raw.timestamp || raw.createdAt || raw.time || Date.now()).getTime(),
    type: raw.type || 'text',
    content: content ?? '',
    name: raw.name || raw.fileName,
    status: raw.status || 'sent',
    roomId: raw.roomId || raw.room || fallbackRoom,
  }
}

export async function fetchRoomHistory(roomId) {
  const paths = [
    `/messages/${encodeURIComponent(roomId)}`,
    `/api/messages/${encodeURIComponent(roomId)}`,
    `/api/v1/chat/history?roomName=${encodeURIComponent(roomId)}`,
    `/history/${encodeURIComponent(roomId)}`,
    `/chat/${encodeURIComponent(roomId)}/messages`,
  ]

  for (const path of paths) {
    try {
      const res = await fetch(`${SERVER_URL}${path}`, {
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) continue
      const data = await res.json()
      const list = asList(data)
        .map((item) => normalizeStored(item, roomId))
        .filter(Boolean)
      if (list.length) return list
    } catch {
      /* Railway server may not expose REST history */
    }
  }
  return []
}

export function requestSocketHistory(socket, roomId) {
  if (!socket) return
  ;['history', 'getHistory', 'fetchMessages', 'getMessages'].forEach((ev) => {
    socket.emit(ev, { roomId, whom: roomId })
    socket.emit(ev, roomId)
  })
}

export { normalizeStored, asList }
