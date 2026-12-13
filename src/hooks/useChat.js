import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { dbGetMessages, dbGetRooms, dbMarkRead, dbPutMessage, dbPutMessages, dbPutRoom } from '../lib/db'
import { asList, fetchRoomHistory, normalizeStored, requestSocketHistory } from '../lib/history'
import { createId, getOrCreateUserId } from '../lib/ids'
import { connectSocket, isSignalMessage, normalizeIncoming, RECEIVE_EVENTS } from '../lib/socket'

const ROOMS_KEY = 'wa.recentRooms'

function messagesKey(roomId) {
  return `wa.messages.${roomId}`
}

function loadRoomsLs() {
  try {
    return JSON.parse(localStorage.getItem(ROOMS_KEY) || '[]')
  } catch {
    return []
  }
}

function saveRoomsLs(rooms) {
  localStorage.setItem(ROOMS_KEY, JSON.stringify(rooms.slice(0, 40)))
}

function loadMessagesLs(roomId) {
  try {
    return JSON.parse(localStorage.getItem(messagesKey(roomId)) || '[]')
  } catch {
    return []
  }
}

function saveMessagesLs(roomId, messages) {
  try {
    const slim = messages.slice(-250).map((m) => {
      if ((m.type === 'image' || m.type === 'video' || m.type === 'audio') && String(m.content).length > 40000) {
        return { ...m, content: '', pendingMedia: true }
      }
      return m
    })
    localStorage.setItem(messagesKey(roomId), JSON.stringify(slim))
  } catch {
    /* quota — IndexedDB remains source of truth */
  }
}

function previewOf(msg) {
  if (!msg) return ''
  if (msg.type === 'text') return msg.content
  if (msg.type === 'image') return 'Photo'
  if (msg.type === 'video') return 'Video'
  if (msg.type === 'audio') return 'Audio'
  return msg.type || ''
}

function mergeById(existing, incoming) {
  const map = new Map()
  existing.forEach((m) => map.set(m.id, m))
  incoming.forEach((m) => {
    if (!m?.id) return
    const prev = map.get(m.id)
    map.set(m.id, prev ? { ...prev, ...m } : m)
  })
  return [...map.values()].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
}

export function useChat({ userName, roomId }) {
  const userId = useMemo(() => getOrCreateUserId(), [])
  const socketRef = useRef(null)
  const roomRef = useRef(roomId)
  const [status, setStatus] = useState('connecting')
  const [messages, setMessages] = useState(() => loadMessagesLs(roomId).filter((m) => !m.pendingMedia))
  const [recentRooms, setRecentRooms] = useState(loadRoomsLs)
  const [historyReady, setHistoryReady] = useState(false)
  const signalHandlerRef = useRef(() => {})

  useEffect(() => {
    roomRef.current = roomId
  }, [roomId])

  const persistRooms = useCallback((rooms) => {
    saveRoomsLs(rooms)
    rooms.forEach((r) => dbPutRoom(r).catch(() => {}))
  }, [])

  const upsertRoom = useCallback(
    (id, preview, { unreadDelta = 0, resetUnread = false } = {}) => {
      setRecentRooms((prev) => {
        const current = prev.find((r) => r.id === id)
        const unread = resetUnread ? 0 : Math.max(0, (current?.unread || 0) + unreadDelta)
        const next = [
          {
            id,
            preview: preview ?? current?.preview ?? '',
            at: Date.now(),
            unread,
          },
          ...prev.filter((r) => r.id !== id),
        ]
        persistRooms(next)
        return next
      })
    },
    [persistRooms],
  )

  const persistMessage = useCallback((rid, msg) => {
    dbPutMessage(rid, msg).catch(() => {})
  }, [])

  const appendMessage = useCallback(
    (msg, { fromSelf = false, targetRoom } = {}) => {
      const rid = targetRoom || roomRef.current
      const isActive = rid === roomRef.current
      persistMessage(rid, msg)

      if (isActive) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev
          const next = mergeById(prev, [msg])
          saveMessagesLs(rid, next)
          return next
        })
      } else {
        dbGetMessages(rid)
          .then((list) => saveMessagesLs(rid, mergeById(list, [msg])))
          .catch(() => {})
      }

      upsertRoom(rid, previewOf(msg), {
        unreadDelta: fromSelf || isActive ? 0 : 1,
        resetUnread: isActive,
      })
    },
    [persistMessage, upsertRoom],
  )

  const sendPayload = useCallback((message) => {
    const socket = socketRef.current
    const rid = roomRef.current
    if (!socket) return
    socket.emit('send', { roomId: rid, whom: rid, message })
  }, [])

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
      appendMessage(message, { fromSelf: true })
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

  const markRoomRead = useCallback(
    (id) => {
      dbMarkRead(id).catch(() => {})
      setRecentRooms((prev) => {
        const next = prev.map((r) => (r.id === id ? { ...r, unread: 0 } : r))
        saveRoomsLs(next)
        return next
      })
    },
    [],
  )

  useEffect(() => {
    let cancelled = false
    setHistoryReady(false)

    async function hydrate() {
      const [idbMsgs, idbRooms, apiMsgs] = await Promise.all([
        dbGetMessages(roomId).catch(() => []),
        dbGetRooms().catch(() => []),
        fetchRoomHistory(roomId).catch(() => []),
      ])
      const lsMsgs = loadMessagesLs(roomId).filter((m) => !m.pendingMedia)
      const lsRooms = loadRoomsLs()
      const mergedMsgs = mergeById(lsMsgs, mergeById(idbMsgs, apiMsgs))
      if (!cancelled) {
        setMessages(mergedMsgs)
        saveMessagesLs(roomId, mergedMsgs)
        if (mergedMsgs.length) dbPutMessages(roomId, mergedMsgs).catch(() => {})
        const roomsMap = new Map()
        ;[...lsRooms, ...idbRooms].forEach((r) => roomsMap.set(r.id, { unread: 0, ...roomsMap.get(r.id), ...r }))
        if (!roomsMap.has(roomId)) {
          roomsMap.set(roomId, {
            id: roomId,
            preview: previewOf(mergedMsgs[mergedMsgs.length - 1]) || 'Chat started',
            at: Date.now(),
            unread: 0,
          })
        }
        const rooms = [...roomsMap.values()].sort((a, b) => (b.at || 0) - (a.at || 0))
        setRecentRooms(rooms)
        persistRooms(rooms)
        markRoomRead(roomId)
        setHistoryReady(true)
      }
    }

    hydrate()
    return () => {
      cancelled = true
    }
  }, [markRoomRead, persistRooms, roomId])

  useEffect(() => {
    const socket = connectSocket()
    socketRef.current = socket

    const ingestChat = (msg, targetRoom) => {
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
      appendMessage(msg, { targetRoom })
    }

    const handleIncoming = (payload, hintRoom) => {
      const msg = normalizeIncoming(payload)
      ingestChat(msg, hintRoom)
    }

    const handleHistoryPayload = (payload) => {
      const list = asList(payload)
        .map((item) => normalizeStored(item, roomRef.current) || normalizeIncoming(item))
        .filter(Boolean)
        .filter((m) => m && !isSignalMessage(m) && m.content != null)
      if (!list.length) return
      list.forEach((m) => {
        if (!m.id) m.id = createId()
        if (!m.timestamp) m.timestamp = Date.now()
      })
      setMessages((prev) => {
        const next = mergeById(prev, list)
        saveMessagesLs(roomRef.current, next)
        dbPutMessages(roomRef.current, next).catch(() => {})
        return next
      })
    }

    socket.on('connect', () => {
      setStatus('online')
      socket.emit('join', roomId)
      requestSocketHistory(socket, roomId)
    })
    socket.on('disconnect', () => setStatus('offline'))
    socket.on('connect_error', () => setStatus('offline'))

    RECEIVE_EVENTS.forEach((ev) => socket.on(ev, handleIncoming))
    ;['history', 'messages', 'chatHistory', 'roomHistory'].forEach((ev) => socket.on(ev, handleHistoryPayload))

    socket.onAny((event, ...args) => {
      if (RECEIVE_EVENTS.includes(event)) return
      if (['history', 'messages', 'chatHistory', 'roomHistory'].includes(event)) return
      if (['join', 'leave', 'send', 'ping', 'pong'].includes(event)) return
      handleIncoming(args[0])
    })

    if (socket.connected) {
      setStatus('online')
      socket.emit('join', roomId)
      requestSocketHistory(socket, roomId)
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
    historyReady,
    sendChat,
    sendSignal,
    setOnSignal,
    markRoomRead,
    socketRef,
  }
}
