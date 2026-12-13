import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createId, getOrCreateUserId } from '../lib/ids'
import { connectSocket, isSignalMessage, normalizeIncoming, RECEIVE_EVENTS } from '../lib/socket'

const ROOMS_KEY = 'wa.recentRooms'

function loadRooms() {
  try {
    return JSON.parse(localStorage.getItem(ROOMS_KEY) || '[]')
  } catch {
    return []
  }
}

function saveRooms(rooms) {
  localStorage.setItem(ROOMS_KEY, JSON.stringify(rooms.slice(0, 30)))
}

function messagesKey(roomId) {
  return `wa.messages.${roomId}`
}

function loadMessages(roomId) {
  try {
    return JSON.parse(localStorage.getItem(messagesKey(roomId)) || '[]')
  } catch {
    return []
  }
}

function saveMessages(roomId, messages) {
  localStorage.setItem(messagesKey(roomId), JSON.stringify(messages.slice(-400)))
}

export function useChat({ userName, roomId }) {
  const userId = useMemo(() => getOrCreateUserId(), [])
  const socketRef = useRef(null)
  const [status, setStatus] = useState('connecting')
  const [messages, setMessages] = useState(() => loadMessages(roomId))
  const [recentRooms, setRecentRooms] = useState(loadRooms)
  const signalHandlerRef = useRef(() => {})

  const upsertRoom = useCallback((id, preview) => {
    setRecentRooms((prev) => {
      const next = [
        { id, preview, at: Date.now() },
        ...prev.filter((r) => r.id !== id),
      ]
      saveRooms(next)
      return next
    })
  }, [])

  const appendMessage = useCallback(
    (msg) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev
        const next = [...prev, msg]
        saveMessages(roomId, next)
        return next
      })
      const preview =
        msg.type === 'text'
          ? msg.content
          : msg.type === 'image'
            ? 'Photo'
            : msg.type === 'video'
              ? 'Video'
              : msg.type === 'audio'
                ? 'Audio'
                : msg.type
      upsertRoom(roomId, preview)
    },
    [roomId, upsertRoom],
  )

  const sendPayload = useCallback(
    (message) => {
      const socket = socketRef.current
      if (!socket) return
      socket.emit('send', { roomId, whom: roomId, message })
    },
    [roomId],
  )

  const sendChat = useCallback(
    (partial) => {
      const message = {
        id: createId(),
        senderId: userId,
        senderName: userName,
        timestamp: Date.now(),
        status: 'sent',
        ...partial,
      }
      appendMessage(message)
      sendPayload(message)
      return message
    },
    [appendMessage, sendPayload, userId, userName],
  )

  const sendSignal = useCallback(
    (type, content) => {
      sendPayload({
        id: createId(),
        senderId: userId,
        senderName: userName,
        timestamp: Date.now(),
        type,
        content,
      })
    },
    [sendPayload, userId, userName],
  )

  const setOnSignal = useCallback((fn) => {
    signalHandlerRef.current = fn
  }, [])

  useEffect(() => {
    setMessages(loadMessages(roomId))
    upsertRoom(roomId, 'Joined chat')
  }, [roomId, upsertRoom])

  useEffect(() => {
    const socket = connectSocket()
    socketRef.current = socket

    const handleIncoming = (payload) => {
      const msg = normalizeIncoming(payload)
      if (!msg || typeof msg !== 'object') return
      if (msg.senderId === userId) return
      if (isSignalMessage(msg)) {
        signalHandlerRef.current?.(msg)
        return
      }
      if (!msg.type) msg.type = 'text'
      if (msg.content == null) return
      if (!msg.id) msg.id = createId()
      if (!msg.timestamp) msg.timestamp = Date.now()
      appendMessage(msg)
    }

    socket.on('connect', () => {
      setStatus('online')
      socket.emit('join', roomId)
    })
    socket.on('disconnect', () => setStatus('offline'))
    socket.on('connect_error', () => setStatus('offline'))

    RECEIVE_EVENTS.forEach((ev) => socket.on(ev, handleIncoming))
    socket.onAny((event, ...args) => {
      if (RECEIVE_EVENTS.includes(event)) return
      if (['join', 'leave', 'send', 'ping', 'pong'].includes(event)) return
      handleIncoming(args[0])
    })

    if (socket.connected) {
      setStatus('online')
      socket.emit('join', roomId)
    }

    return () => {
      socket.emit('leave', roomId)
      socket.removeAllListeners()
      socket.disconnect()
      socketRef.current = null
    }
  }, [appendMessage, roomId, userId])

  return {
    userId,
    status,
    messages,
    recentRooms,
    sendChat,
    sendSignal,
    setOnSignal,
    socketRef,
  }
}
