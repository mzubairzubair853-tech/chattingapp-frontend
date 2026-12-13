import { useCallback, useEffect, useRef, useState } from 'react'

const ICE = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
}

export function useCall({ userId, sendSignal, setOnSignal }) {
  const pcRef = useRef(null)
  const streamRef = useRef(null)
  const remoteRef = useRef(null)
  const pendingIce = useRef([])
  const [call, setCall] = useState({
    state: 'idle',
    mode: 'video',
    muted: false,
    cameraOff: false,
    remoteName: '',
  })

  const cleanup = useCallback(() => {
    pcRef.current?.getSenders().forEach((s) => s.track?.stop())
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    pcRef.current?.close()
    pcRef.current = null
    pendingIce.current = []
    remoteRef.current = null
    setCall((c) => ({ ...c, state: 'idle', muted: false, cameraOff: false }))
  }, [])

  const attachRemote = useCallback((pc) => {
    pc.ontrack = (ev) => {
      const [stream] = ev.streams
      remoteRef.current = stream
      const el = document.getElementById('remote-media')
      if (el) {
        el.srcObject = stream
      }
    }
  }, [])

  const makePc = useCallback(() => {
    const pc = new RTCPeerConnection(ICE)
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendSignal('ice-candidate', JSON.stringify(ev.candidate))
      }
    }
    pc.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) {
        if (pc.connectionState === 'failed') cleanup()
      }
    }
    attachRemote(pc)
    pcRef.current = pc
    return pc
  }, [attachRemote, cleanup, sendSignal])

  const getMedia = useCallback(async (mode) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: mode === 'video',
    })
    streamRef.current = stream
    const local = document.getElementById('local-media')
    if (local) {
      local.srcObject = stream
      local.muted = true
    }
    return stream
  }, [])

  const addTracks = (pc, stream) => {
    stream.getTracks().forEach((t) => pc.addTrack(t, stream))
  }

  const startCall = useCallback(
    async (mode) => {
      if (call.state !== 'idle') return
      setCall((c) => ({ ...c, state: 'outgoing', mode }))
      try {
        const stream = await getMedia(mode)
        const pc = makePc()
        addTracks(pc, stream)
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        sendSignal('call-offer', JSON.stringify({ sdp: offer, mode }))
      } catch (err) {
        console.error(err)
        cleanup()
        throw err
      }
    },
    [call.state, cleanup, getMedia, makePc, sendSignal],
  )

  const acceptCall = useCallback(async () => {
    const pending = call.pendingOffer
    if (!pending) return
    setCall((c) => ({ ...c, state: 'connecting' }))
    try {
      const stream = await getMedia(call.mode)
      const pc = makePc()
      addTracks(pc, stream)
      await pc.setRemoteDescription(pending)
      for (const ice of pendingIce.current) {
        await pc.addIceCandidate(ice)
      }
      pendingIce.current = []
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      sendSignal('call-answer', JSON.stringify(answer))
      setCall((c) => ({ ...c, state: 'active', pendingOffer: null }))
    } catch (err) {
      console.error(err)
      sendSignal('call-reject', 'media-error')
      cleanup()
    }
  }, [call.mode, call.pendingOffer, cleanup, getMedia, makePc, sendSignal])

  const rejectCall = useCallback(() => {
    sendSignal('call-reject', 'declined')
    cleanup()
  }, [cleanup, sendSignal])

  const hangup = useCallback(() => {
    if (call.state !== 'idle') sendSignal('call-hangup', 'end')
    cleanup()
  }, [call.state, cleanup, sendSignal])

  const toggleMute = useCallback(() => {
    const audio = streamRef.current?.getAudioTracks()[0]
    if (!audio) return
    audio.enabled = !audio.enabled
    setCall((c) => ({ ...c, muted: !audio.enabled }))
  }, [])

  const toggleCamera = useCallback(() => {
    const video = streamRef.current?.getVideoTracks()[0]
    if (!video) return
    video.enabled = !video.enabled
    setCall((c) => ({ ...c, cameraOff: !video.enabled }))
  }, [])

  useEffect(() => {
    setOnSignal(async (msg) => {
      if (msg.senderId === userId) return
      if (msg.type === 'call-offer') {
        const data = JSON.parse(msg.content)
        setCall({
          state: 'incoming',
          mode: data.mode || 'video',
          muted: false,
          cameraOff: false,
          remoteName: msg.senderName || 'Incoming call',
          pendingOffer: data.sdp,
        })
      }
      if (msg.type === 'call-answer') {
        const sdp = JSON.parse(msg.content)
        const pc = pcRef.current
        if (!pc) return
        await pc.setRemoteDescription(sdp)
        for (const ice of pendingIce.current) {
          await pc.addIceCandidate(ice)
        }
        pendingIce.current = []
        setCall((c) => ({ ...c, state: 'active' }))
      }
      if (msg.type === 'ice-candidate') {
        const candidate = JSON.parse(msg.content)
        const pc = pcRef.current
        if (!pc || !pc.remoteDescription) {
          pendingIce.current.push(candidate)
          return
        }
        await pc.addIceCandidate(candidate)
      }
      if (msg.type === 'call-hangup' || msg.type === 'call-reject') {
        cleanup()
      }
    })
  }, [cleanup, setOnSignal, userId])

  useEffect(() => {
    const el = document.getElementById('remote-media')
    if (el && remoteRef.current) el.srcObject = remoteRef.current
    const local = document.getElementById('local-media')
    if (local && streamRef.current) {
      local.srcObject = streamRef.current
      local.muted = true
    }
  }, [call.state])

  return {
    call,
    startCall,
    acceptCall,
    rejectCall,
    hangup,
    toggleMute,
    toggleCamera,
    localStream: streamRef.current,
  }
}
