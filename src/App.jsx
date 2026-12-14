import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { avatarHue, formatDay, formatTime, initials } from './lib/ids'
import { blobToFile, encodeMedia } from './lib/media'
import { useCall } from './hooks/useCall'
import { useChat } from './hooks/useChat'
import './App.css'

const NAME_KEY = 'wa.userName'
const ROOM_KEY = 'wa.lastRoom'

function Icon({ d, size = 24 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
      <path d={d} />
    </svg>
  )
}

const ICONS = {
  search: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  attach:
    'M16.5 6.75v10.58c0 2.09-1.53 3.95-3.61 4.15A3.875 3.875 0 018.75 17.5V7.12A2.62 2.62 0 0111.38 4.5c1.4 0 2.54 1.14 2.54 2.54v9.54c0 .76-.62 1.38-1.38 1.38s-1.37-.62-1.37-1.38V7.12h-1.5v9.46a2.88 2.88 0 005.75.08V6.75c0-2.21-1.79-4-4-4s-4 1.79-4 4v10.83c0 2.9 2.35 5.25 5.25 5.25s5.25-2.35 5.25-5.25V6.75h-1.5z',
  send: 'M2.01 21L23 12 2.01 3 2 10l15 2-15 2z',
  mic: 'M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.49 6-3.31 6-6.72h-1.7z',
  call: 'M20.01 15.38c-1.23 0-2.42-.2-3.53-.56a.977.977 0 00-1.01.24l-1.57 1.97c-2.83-1.35-5.48-3.9-6.89-6.83l1.95-1.66c.27-.28.35-.67.24-1.02-.37-1.11-.56-2.3-.56-3.53 0-.54-.45-.99-.99-.99H4.19C3.65 3 3 3.24 3 3.99 3 13.28 10.73 21 20.01 21c.71 0 .99-.63.99-1.18v-3.45c0-.54-.45-.99-.99-.99z',
  video:
    'M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z',
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  mute: 'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3 3 4.27 6.73 8H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.21 2.64-.77 3.74-1.58L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z',
  camOff:
    'M21 6.5l-4 4V7c0-.55-.45-1-1-1H9.82L21 17.18V6.5zM3.27 2 2 3.27 4.73 6H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z',
  end: 'M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 01-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28-.79-.74-1.69-1.36-2.67-1.85-.33-.16-.56-.5-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z',
  emoji:
    'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z',
  image:
    'M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z',
  more: 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
  down: 'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z',
}

function Avatar({ name, seed, size = 40 }) {
  const hue = avatarHue(seed || name)
  return (
    <div
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: `linear-gradient(145deg, hsl(${hue} 42% 38%), hsl(${(hue + 40) % 360} 50% 28%))`,
      }}
    >
      {initials(name)}
    </div>
  )
}

function Login({ onJoin }) {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) || '')
  const [room, setRoom] = useState(() => localStorage.getItem(ROOM_KEY) || '')

  const submit = (e) => {
    e.preventDefault()
    const n = name.trim()
    const r = room.trim()
    if (!n || !r) return
    localStorage.setItem(NAME_KEY, n)
    localStorage.setItem(ROOM_KEY, r)
    onJoin({ name: n, room: r })
  }

  return (
    <div className="login">
      <div className="login-hero">
        <div className="login-logo">
          <Icon d={ICONS.video} size={42} />
        </div>
        <h1>WhatsApp Chat</h1>
        <p>Join a room to message, share media, and call.</p>
      </div>
      <form className="login-card" onSubmit={submit}>
        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Alex" autoFocus />
        </label>
        <label>
          Room ID
          <input
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            placeholder="Share this ID with the other person"
          />
        </label>
        <button type="submit" disabled={!name.trim() || !room.trim()}>
          Open chat
        </button>
        <p className="hint">Anyone with the same Room ID joins the same conversation.</p>
      </form>
    </div>
  )
}

function MessageBubble({ msg, mine }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className={`row ${mine ? 'mine' : ''}`}>
        <div className={`bubble ${msg.type}`}>
          {!mine && <div className="sender">{msg.senderName}</div>}
          {msg.type === 'text' && <p className="text">{msg.content}</p>}
          {msg.type === 'image' && (
            <button type="button" className="media-btn" onClick={() => setOpen(true)}>
              <img src={msg.content} alt={msg.name || 'Photo'} />
            </button>
          )}
          {msg.type === 'video' && <video src={msg.content} controls playsInline />}
          {msg.type === 'audio' && <audio src={msg.content} controls />}
          <div className="meta-line">
            <time>{formatTime(msg.timestamp)}</time>
          </div>
        </div>
      </div>
      {open && (
        <div className="lightbox" onClick={() => setOpen(false)} role="presentation">
          <img src={msg.content} alt="" />
        </div>
      )}
    </>
  )
}

function CallOverlay({ call, onAccept, onReject, onHangup, onMute, onCamera }) {
  if (call.state === 'idle') return null
  const active = call.state === 'active' || call.state === 'connecting' || call.state === 'outgoing'
  return (
    <div className={`call-overlay ${call.mode}`}>
      <video id="remote-media" autoPlay playsInline className="remote" />
      <video id="local-media" autoPlay playsInline muted className="local" />
      <div className="call-meta">
        <Avatar name={call.remoteName || 'Call'} seed={call.remoteName} size={72} />
        <h2>{call.remoteName || (call.state === 'outgoing' ? 'Calling…' : 'Call')}</h2>
        <p>
          {call.state === 'incoming' && `Incoming ${call.mode} call`}
          {call.state === 'outgoing' && 'Ringing…'}
          {call.state === 'connecting' && 'Connecting…'}
          {call.state === 'active' && (call.mode === 'video' ? 'Video call' : 'Voice call')}
        </p>
      </div>
      <div className="call-actions">
        {call.state === 'incoming' ? (
          <>
            <button type="button" className="round reject" onClick={onReject} title="Decline">
              <Icon d={ICONS.end} />
            </button>
            <button type="button" className="round accept" onClick={onAccept} title="Accept">
              <Icon d={call.mode === 'video' ? ICONS.video : ICONS.call} />
            </button>
          </>
        ) : (
          <>
            {active && (
              <button type="button" className={`round ${call.muted ? 'on' : ''}`} onClick={onMute} title="Mute">
                <Icon d={ICONS.mute} />
              </button>
            )}
            {call.mode === 'video' && active && (
              <button type="button" className={`round ${call.cameraOff ? 'on' : ''}`} onClick={onCamera} title="Camera">
                <Icon d={ICONS.camOff} />
              </button>
            )}
            <button type="button" className="round reject" onClick={onHangup} title="Hang up">
              <Icon d={ICONS.end} />
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function ChatShell({ userName, roomId, onLeave, onSwitchRoom }) {
  const { userId, status, messages, recentRooms, sendChat, sendSignal, setOnSignal } = useChat({
    userName,
    roomId,
  })
  const callApi = useCall({ userId, sendSignal, setOnSignal })
  const [draft, setDraft] = useState('')
  const [attachOpen, setAttachOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recSeconds, setRecSeconds] = useState(0)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [mobileChat, setMobileChat] = useState(true)
  const [busy, setBusy] = useState(false)
  const scroller = useRef(null)
  const fileRef = useRef(null)
  const recRef = useRef(null)
  const chunksRef = useRef([])
  const timerRef = useRef(null)

  // ---- WhatsApp-style scrolling ----
  const contentRef = useRef(null)
  const stickRef = useRef(true) // true = user neeche hai
  const prevLenRef = useRef(0)
  const [showJump, setShowJump] = useState(false)
  const [newCount, setNewCount] = useState(0)

  const scrollToBottom = (smooth = false) => {
    const el = scroller.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  }

  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    stickRef.current = atBottom
    setShowJump(!atBottom)
    if (atBottom) setNewCount(0)
  }

  // naya message aaye to
  useLayoutEffect(() => {
    const added = messages.length - prevLenRef.current
    const last = messages[messages.length - 1]
    if (prevLenRef.current === 0 && added > 0) {
      // chat kholte hi seedha neeche
      scrollToBottom(false)
    } else if (added > 0) {
      if (last?.senderId === userId || stickRef.current) scrollToBottom(true)
      else setNewCount((c) => c + added) // upar ho to jump nahi, bas count
    }
    prevLenRef.current = messages.length
  }, [messages, userId])

  // "Sending media..." aaye to neeche rehna
  useEffect(() => {
    if (busy && stickRef.current) scrollToBottom(true)
  }, [busy])

  // images/video load hone par height badhti hai, tab bhi neeche rahe
  useEffect(() => {
    const c = contentRef.current
    if (!c || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      if (stickRef.current) scrollToBottom(false)
    })
    ro.observe(c)
    return () => ro.disconnect()
  }, [])
  // ----------------------------------

  const grouped = useMemo(() => {
    const days = []
    messages.forEach((m) => {
      const label = formatDay(m.timestamp)
      const last = days[days.length - 1]
      if (!last || last.label !== label) days.push({ label, items: [m] })
      else last.items.push(m)
    })
    return days
  }, [messages])

  const sendText = (e) => {
    e?.preventDefault()
    const text = draft.trim()
    if (!text) return
    sendChat({ type: 'text', content: text })
    setDraft('')
  }

  const pickFile = (accept) => {
    setAttachOpen(false)
    const input = fileRef.current
    input.accept = accept
    input.click()
  }

  const onFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const media = await encodeMedia(file)
      sendChat(media)
    } catch (err) {
      setError(err.message || 'Could not send file')
    } finally {
      setBusy(false)
    }
  }

  const startRec = async () => {
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : ''
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      chunksRef.current = []
      rec.ondataavailable = (ev) => {
        if (ev.data.size) chunksRef.current.push(ev.data)
      }
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' })
        if (blob.size < 500) return
        setBusy(true)
        try {
          const file = blobToFile(blob, `voice-${Date.now()}.webm`, blob.type)
          const media = await encodeMedia(file)
          sendChat(media)
        } catch (err) {
          setError(err.message || 'Could not send audio')
        } finally {
          setBusy(false)
        }
      }
      rec.start()
      recRef.current = rec
      setRecording(true)
      setRecSeconds(0)
      timerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000)
    } catch {
      setError('Microphone permission is required to record audio.')
    }
  }

  const stopRec = () => {
    recRef.current?.stop()
    recRef.current = null
    setRecording(false)
    clearInterval(timerRef.current)
  }

  const rooms = recentRooms.filter((r) => r.id.toLowerCase().includes(query.toLowerCase()))

  const startCallSafe = async (mode) => {
    setError('')
    try {
      await callApi.startCall(mode)
    } catch {
      setError('Could not start the call. Check camera/mic permissions.')
    }
  }

  return (
    <div className="app">
      <aside className={`sidebar ${mobileChat ? 'hide-mobile' : ''}`}>
        <header className="side-head">
          <Avatar name={userName} seed={userId} />
          <div className="me">
            <strong>{userName}</strong>
            <span className={status}>{status}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onLeave} title="Switch account">
            <Icon d={ICONS.more} />
          </button>
        </header>
        <form
          className="search-row"
          onSubmit={(e) => {
            e.preventDefault()
            const id = query.trim()
            if (id) {
              localStorage.setItem(ROOM_KEY, id)
              onSwitchRoom(id)
              setMobileChat(true)
              setQuery('')
            }
          }}
        >
          <div className="search">
            <Icon d={ICONS.search} size={18} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search or enter a Room ID"
            />
          </div>
          <button type="submit">Join</button>
        </form>
        <ul className="chats">
          {rooms.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className={r.id === roomId ? 'active' : ''}
                onClick={() => {
                  localStorage.setItem(ROOM_KEY, r.id)
                  onSwitchRoom(r.id)
                  setMobileChat(true)
                }}
              >
                <Avatar name={r.id} seed={r.id} size={49} />
                <div className="meta">
                  <div className="top">
                    <strong>{r.id}</strong>
                    <span>{r.at ? formatTime(r.at) : ''}</span>
                  </div>
                  <p>{r.preview}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className={`chat ${mobileChat ? '' : 'hide-mobile'}`}>
        <header className="chat-head">
          <button type="button" className="icon-btn back" onClick={() => setMobileChat(false)}>
            <Icon d={ICONS.back} />
          </button>
          <Avatar name={roomId} seed={roomId} />
          <div className="who">
            <strong>{roomId}</strong>
            <span>{status === 'online' ? 'online' : 'connecting…'}</span>
          </div>
          <button type="button" className="icon-btn" onClick={() => startCallSafe('video')} title="Video call">
            <Icon d={ICONS.video} />
          </button>
          <button type="button" className="icon-btn" onClick={() => startCallSafe('audio')} title="Voice call">
            <Icon d={ICONS.call} />
          </button>
        </header>

        <div className="thread" ref={scroller} onScroll={onScroll}>
          <div ref={contentRef}>
            {grouped.length === 0 && (
              <div className="empty">
                <p>Messages, photos, videos, and voice notes are encrypted in transit to this room.</p>
              </div>
            )}
            {grouped.map((g) => (
              <div key={g.label}>
                <div className="day">
                  <span>{g.label}</span>
                </div>
                {g.items.map((m) => (
                  <MessageBubble key={m.id} msg={m} mine={m.senderId === userId} />
                ))}
              </div>
            ))}
            {busy && <div className="sending">Sending media…</div>}
          </div>
        </div>

        {showJump && (
          <button
            type="button"
            className="jump-btn"
            onClick={() => {
              scrollToBottom(true)
              setNewCount(0)
            }}
            title="Scroll to bottom"
          >
            {newCount > 0 && <span className="jump-badge">{newCount}</span>}
            <Icon d={ICONS.down} />
          </button>
        )}

        {error && (
          <div className="banner">
            {error}
            <button type="button" onClick={() => setError('')}>
              <Icon d={ICONS.close} size={16} />
            </button>
          </div>
        )}

        <footer className="composer">
          {attachOpen && (
            <div className="attach-menu">
              <button type="button" onClick={() => pickFile('image/*')}>
                Photo
              </button>
              <button type="button" onClick={() => pickFile('video/*')}>
                Video
              </button>
              <button type="button" onClick={() => pickFile('audio/*')}>
                Audio
              </button>
            </div>
          )}
          <input ref={fileRef} type="file" hidden onChange={onFile} />
          {recording ? (
            <div className="rec-bar">
              <span className="dot" />
              Recording {Math.floor(recSeconds / 60)}:{String(recSeconds % 60).padStart(2, '0')}
              <button type="button" onClick={stopRec}>
                Send voice
              </button>
            </div>
          ) : (
            <form onSubmit={sendText}>
              <button type="button" className="icon-btn" onClick={() => setAttachOpen((v) => !v)} title="Attach">
                <Icon d={ICONS.attach} />
              </button>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type a message"
                autoComplete="off"
              />
              {draft.trim() ? (
                <button type="submit" className="send" title="Send">
                  <Icon d={ICONS.send} />
                </button>
              ) : (
                <button type="button" className="send" onClick={startRec} title="Voice message">
                  <Icon d={ICONS.mic} />
                </button>
              )}
            </form>
          )}
        </footer>
      </section>

      <CallOverlay
        call={callApi.call}
        onAccept={callApi.acceptCall}
        onReject={callApi.rejectCall}
        onHangup={callApi.hangup}
        onMute={callApi.toggleMute}
        onCamera={callApi.toggleCamera}
      />
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState(() => {
    const name = localStorage.getItem(NAME_KEY)
    const room = localStorage.getItem(ROOM_KEY)
    return name && room ? { name, room } : null
  })

  if (!session) {
    return <Login onJoin={({ name, room }) => setSession({ name, room })} />
  }

  return (
    <ChatShell
      key={session.room}
      userName={session.name}
      roomId={session.room}
      onLeave={() => {
        localStorage.removeItem(NAME_KEY)
        setSession(null)
      }}
      onSwitchRoom={(room) => setSession((s) => ({ ...s, room }))}
    />
  )
}
