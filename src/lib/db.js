const DB_NAME = 'wa-chat-db'
const DB_VERSION = 1

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('messages')) {
        const store = db.createObjectStore('messages', { keyPath: 'id' })
        store.createIndex('roomId', 'roomId', { unique: false })
        store.createIndex('timestamp', 'timestamp', { unique: false })
      }
      if (!db.objectStoreNames.contains('rooms')) {
        db.createObjectStore('rooms', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function dbGetMessages(roomId) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('messages', 'readonly')
    const index = tx.objectStore('messages').index('roomId')
    const req = index.getAll(roomId)
    req.onsuccess = () => {
      const list = (req.result || []).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
      resolve(list)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function dbPutMessage(roomId, message) {
  const db = await openDb()
  const tx = db.transaction('messages', 'readwrite')
  tx.objectStore('messages').put({ ...message, roomId })
  await txDone(tx)
}

export async function dbPutMessages(roomId, messages) {
  if (!messages?.length) return
  const db = await openDb()
  const tx = db.transaction('messages', 'readwrite')
  const store = tx.objectStore('messages')
  messages.forEach((m) => store.put({ ...m, roomId }))
  await txDone(tx)
}

export async function dbGetRooms() {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const req = db.transaction('rooms', 'readonly').objectStore('rooms').getAll()
    req.onsuccess = () => {
      const list = (req.result || []).sort((a, b) => (b.at || 0) - (a.at || 0))
      resolve(list)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function dbPutRoom(room) {
  const db = await openDb()
  const tx = db.transaction('rooms', 'readwrite')
  const store = tx.objectStore('rooms')
  const existing = await new Promise((resolve) => {
    const req = store.get(room.id)
    req.onsuccess = () => resolve(req.result)
  })
  store.put({
    unread: 0,
    ...existing,
    ...room,
    unread: room.unread != null ? room.unread : existing?.unread || 0,
  })
  await txDone(tx)
}

export async function dbMarkRead(roomId) {
  const db = await openDb()
  const tx = db.transaction('rooms', 'readwrite')
  const store = tx.objectStore('rooms')
  const existing = await new Promise((resolve) => {
    const req = store.get(roomId)
    req.onsuccess = () => resolve(req.result)
  })
  if (existing) {
    store.put({ ...existing, unread: 0 })
  }
  await txDone(tx)
}

export async function dbGetMeta(key, fallback) {
  const db = await openDb()
  return new Promise((resolve) => {
    const req = db.transaction('meta', 'readonly').objectStore('meta').get(key)
    req.onsuccess = () => resolve(req.result?.value ?? fallback)
    req.onerror = () => resolve(fallback)
  })
}

export async function dbSetMeta(key, value) {
  const db = await openDb()
  const tx = db.transaction('meta', 'readwrite')
  tx.objectStore('meta').put({ key, value })
  await txDone(tx)
}
