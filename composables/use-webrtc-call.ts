import { Capacitor, registerPlugin } from '@capacitor/core'
import { ref, shallowRef, computed, markRaw, watch } from 'vue'
import { useSocket } from '~/composables/use-socket'
import { useRingtone } from '~/composables/use-ringtone'

/** Everyone on a call, caller included. Mirrors the server cap. */
export const MAX_CALL_PARTICIPANTS = 8

export interface CallPerson {
  userId: string
  name: string
  avatar?: string
}

export interface CallParticipant extends CallPerson {
  state: 'ringing' | 'connected' | 'reconnecting'
  stream: MediaStream | null
}

export interface ActiveCall {
  id: string
  chatId: string
  /** Who started the call (incoming) or the first person rung (outgoing). */
  peerId: string
  peerName?: string
  peerAvatar?: string
  callType: 'audio' | 'video'
  isIncoming: boolean
  isActive: boolean
}

interface Peer {
  pc: RTCPeerConnection
  pending: RTCIceCandidateInit[]
  /** We sent the offer, so we drive ICE restarts. */
  offerer: boolean
  restartTimer?: ReturnType<typeof setTimeout>
  giveUpTimer?: ReturnType<typeof setTimeout>
  /** Our offer lost a glare race; send it again once the remote one is answered. */
  reoffer?: boolean
}

// Native: keeps the screen on and runs a foreground "ongoing call" service so the call survives
// leaving the call screen or the app. Web: Screen Wake Lock. Older app builds without the plugin just skip it.
const CallSession = registerPlugin<{ start: (o: { title: string }) => Promise<void>, stop: () => Promise<void> }>('CallSession')
let wakeLock: { release: () => Promise<void> } | null = null
const keepAwake = async (on: boolean, title = 'Viorp call') => {
  if (Capacitor.isNativePlatform()) {
    try { await (on ? CallSession.start({ title }) : CallSession.stop()) } catch { /* plugin missing on older builds */ }
    return
  }
  try {
    if (on && !wakeLock && document.visibilityState === 'visible') {
      wakeLock = (await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen')) ?? null
    } else if (!on && wakeLock) {
      await wakeLock.release()
      wakeLock = null
    }
  } catch { wakeLock = null }
}

const AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true
}

const videoConstraints = (facing: 'user' | 'environment'): MediaTrackConstraints => ({
  facingMode: { ideal: facing },
  // 540p/24fps keeps video smooth on weak mobile data; the encoder still adapts down.
  width: { ideal: 960, max: 1280 },
  height: { ideal: 540, max: 720 },
  frameRate: { ideal: 24, max: 30 }
})

/** Caps the video encoder so congested links drop resolution before freezing. */
const capVideoSender = (pc: RTCPeerConnection) => {
  for (const sender of pc.getSenders()) {
    if (sender.track?.kind !== 'video') continue
    const params = sender.getParameters()
    if (!params.encodings?.length) params.encodings = [{}]
    params.encodings[0]!.maxBitrate = 900_000
    params.degradationPreference = 'balanced'
    void sender.setParameters(params).catch(() => undefined)
  }
}

/** Voice stays clear on 2G/3G: mono Opus capped at 16 kbps with in-band FEC recovering lost packets. */
const VOICE_MAX_BITRATE = 16_000
const tuneOpus = (sdp: string) => {
  const pt = sdp.match(/a=rtpmap:(\d+) opus\/48000/i)?.[1]
  if (!pt) return sdp
  const wanted: Record<string, string> = { useinbandfec: '1', stereo: '0', maxaveragebitrate: String(VOICE_MAX_BITRATE) }
  return sdp.replace(new RegExp(`a=fmtp:${pt} ([^\\r\\n]*)`), (_line, params: string) => {
    const map = new Map(params.split(';').map(p => p.trim()).filter(Boolean).map(p => p.split('=') as [string, string]))
    for (const [k, v] of Object.entries(wanted)) map.set(k, v)
    return `a=fmtp:${pt} ${[...map].map(([k, v]) => (v === undefined ? k : `${k}=${v}`)).join(';')}`
  })
}
const tuned = (desc: RTCSessionDescriptionInit): RTCSessionDescriptionInit => ({ type: desc.type, sdp: tuneOpus(desc.sdp ?? '') })

/** Redundant audio (RED) resends each voice frame in the next packet, so single losses are inaudible. */
const preferRedAudio = (pc: RTCPeerConnection) => {
  const codecs = typeof RTCRtpReceiver !== 'undefined' ? RTCRtpReceiver.getCapabilities?.('audio')?.codecs : undefined
  const red = codecs?.filter(c => c.mimeType.toLowerCase() === 'audio/red') ?? []
  if (!codecs || !red.length) return
  const ordered = [...red, ...codecs.filter(c => c.mimeType.toLowerCase() !== 'audio/red')]
  for (const t of pc.getTransceivers()) {
    if (t.receiver.track?.kind !== 'audio' || typeof t.setCodecPreferences !== 'function') continue
    try { t.setCodecPreferences(ordered) } catch { /* browser without RED */ }
  }
}

/** Voice packets go first when the link is congested. */
const prioritizeAudio = (pc: RTCPeerConnection) => {
  for (const sender of pc.getSenders()) {
    if (sender.track?.kind !== 'audio') continue
    const params = sender.getParameters()
    if (!params.encodings?.length) params.encodings = [{}]
    Object.assign(params.encodings[0]!, { priority: 'high', networkPriority: 'high' })
    void sender.setParameters(params).catch(() => undefined)
  }
}

/** A dead zone or Wi-Fi ↔ data switch keeps the call open ("Reconnecting…") this long before dropping. */
const RECONNECT_GRACE_MS = 60_000
const RESTART_DELAY_MS = 2_000
const RESTART_RETRY_MS = 5_000

const FALLBACK_ICE: RTCConfiguration = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]
}

let iceConfig: RTCConfiguration | null = null
let iceLoadedAt = 0
let hasRelay = false
// TURN credentials can be short-lived, so refetch them for calls started later.
const loadIceConfig = async (): Promise<RTCConfiguration> => {
  if (iceConfig && Date.now() - iceLoadedAt < 30 * 60_000) return iceConfig
  try {
    const res = await $fetch<{ iceServers: RTCIceServer[], relay?: boolean }>('/api/calls/ice')
    iceConfig = { iceServers: res.iceServers }
    hasRelay = Boolean(res.relay)
    iceLoadedAt = Date.now()
  } catch {
    iceConfig = FALLBACK_ICE
  }
  return iceConfig
}

const call = ref<ActiveCall | null>(null)
/** Engine for the current call, chosen by the server: LiveKit (SFU) or mesh WebRTC (fallback). */
const provider = ref<'livekit' | 'webrtc'>('webrtc')
let livekit: import('~/utils/livekit-call').LivekitCall | null = null
let livekitJoining: string | null = null
type KeyBox = { id: string, sender: string, ciphertext: string, ts: number }
type LivekitAccess = { success: boolean, url?: string, token?: string, error?: string, you?: string, host?: string, members?: string[], keyBox?: KeyBox | null }
/** LiveKit calls are end-to-end encrypted: the host's random media key travels to each device inside Megolm. */
const callKeys = new Map<string, string>()
const keyBoxes = new Map<string, KeyBox>()
const keyWaiters = new Map<string, (box: KeyBox) => void>()
let lkSelf = ''
const randomMediaKey = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes))
}
const waitForKeyBox = (callId: string, ms: number) => new Promise<KeyBox | null>((resolve) => {
  const have = keyBoxes.get(callId)
  if (have) return resolve(have)
  const timer = setTimeout(() => { keyWaiters.delete(callId); resolve(null) }, ms)
  keyWaiters.set(callId, (box) => { clearTimeout(timer); keyWaiters.delete(callId); resolve(box) })
})
// Shallow: a reactive proxy around a MediaStream is rejected by `srcObject`
// and breaks its native methods.
const localStream = shallowRef<MediaStream | null>(null)
const participants = shallowRef<CallParticipant[]>([])
const error = ref<string | null>(null)
const isMuted = ref(false)
const isVideoOff = ref(false)
/** Loudspeaker (full volume) vs normal earpiece-level volume. */
const speakerOn = ref(true)
const facingMode = ref<'user' | 'environment'>('user')
const isInCall = computed(() => call.value !== null)
/** Epoch ms when the first peer connection came up; drives the call timer. */
const connectedAt = ref<number | null>(null)

const mediaErrorMessage = (err: unknown, callType: 'audio' | 'video') => {
  const name = err instanceof DOMException ? err.name : ''
  const device = callType === 'video' ? 'camera and microphone' : 'microphone'
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return `Viorp can't use your ${device}. Allow it from the lock icon in the address bar (or app settings), then try again. You can still hear the other side.`
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return `No ${device} was found on this device. You can still hear the other side.`
  if (name === 'NotReadableError') return `Your ${device} is being used by another app. You can still hear the other side.`
  return `Could not access your ${device}. You can still hear the other side.`
}

const peers = new Map<string, Peer>()
const creatingPeers = new Map<string, Promise<Peer>>()
const signalQueues = new Map<string, Promise<void>>()
let listenersBound = false
let ringTimer: ReturnType<typeof setTimeout> | null = null
/** Set when Answer was tapped on the lock-screen call screen before the app opened. */
const ANSWER_KEY = 'viorp:answer-call'
const takePendingAnswer = (callId: string) => {
  if (typeof sessionStorage === 'undefined' || sessionStorage.getItem(ANSWER_KEY) !== callId) return false
  sessionStorage.removeItem(ANSWER_KEY)
  return true
}
const RING_TIMEOUT_MS = 45_000

const setParticipant = (userId: string, patch: Partial<CallParticipant> & Partial<CallPerson>) => {
  const list = participants.value
  const index = list.findIndex(p => p.userId === userId)
  if (index === -1) {
    participants.value = [...list, { userId, name: 'Someone', state: 'ringing', stream: null, ...patch }]
  } else {
    participants.value = list.map((p, i) => (i === index ? { ...p, ...patch } : p))
  }
}

const dropParticipant = (userId: string) => {
  participants.value = participants.value.filter(p => p.userId !== userId)
}

/**
 * Mesh audio/video calling for up to MAX_CALL_PARTICIPANTS people. The socket
 * server relays SDP/ICE only between people on the same call; whoever joins
 * sends an offer to each person already there. Call state is app-wide so an
 * incoming call rings on any page.
 */
export const useWebrtcCall = () => {
  const { socket } = useSocket()

  const signal = (targetUserId: string, payloadType: string, payload: unknown) => {
    if (!call.value) return
    socket?.emit('call:signal', { callId: call.value.id, targetUserId, payloadType, payload })
  }

  const clearRing = () => {
    if (ringTimer) clearTimeout(ringTimer)
    ringTimer = null
  }

  const ringtone = useRingtone()

  // Falls back from camera+mic to mic only, then to listen-only, so a denied
  // permission degrades the call instead of killing it.
  const acquireMedia = async (callType: 'audio' | 'video'): Promise<MediaStream | null> => {
    if (localStream.value) return localStream.value
    if (!navigator.mediaDevices?.getUserMedia) {
      error.value = 'Calls need a secure (https) page and a browser with microphone support.'
      return null
    }
    const access = await useMediaPermission().prepare(callType === 'video')
    if (access === 'blocked') {
      error.value = `Viorp is blocked from your ${callType === 'video' ? 'camera and microphone' : 'microphone'}. Open phone Settings → Apps → Viorp → Permissions and allow them. You can still hear the other side.`
    }
    try {
      localStream.value = markRaw(await navigator.mediaDevices.getUserMedia({
        audio: AUDIO_CONSTRAINTS,
        video: callType === 'video' ? videoConstraints(facingMode.value) : false
      }))
      return localStream.value
    } catch (err) {
      if (callType === 'video') {
        try {
          localStream.value = markRaw(await navigator.mediaDevices.getUserMedia({ audio: AUDIO_CONSTRAINTS }))
          isVideoOff.value = true
          error.value = mediaErrorMessage(err, 'video').replace(' You can still hear the other side.', ' Continuing with audio only.')
          return localStream.value
        } catch (audioErr) {
          error.value = mediaErrorMessage(audioErr, 'video')
          return null
        }
      }
      error.value = mediaErrorMessage(err, callType)
      return null
    }
  }

  const markConnected = () => {
    if (connectedAt.value) return
    connectedAt.value = Date.now()
    ringtone.stop()
  }

  const closePeer = (userId: string) => {
    const peer = peers.get(userId)
    if (peer) {
      clearTimeout(peer.restartTimer)
      clearTimeout(peer.giveUpTimer)
    }
    peer?.pc.close()
    peers.delete(userId)
    signalQueues.delete(userId)
  }

  // Offer and ICE candidates arrive back to back; they must share one connection.
  const peerFor = (userId: string): Promise<Peer> => {
    const existing = peers.get(userId)
    if (existing) return Promise.resolve(existing)
    const creating = creatingPeers.get(userId)
    if (creating) return creating
    const promise = createPeer(userId).finally(() => creatingPeers.delete(userId))
    creatingPeers.set(userId, promise)
    return promise
  }

  const createPeer = async (userId: string): Promise<Peer> => {
    const pc = new RTCPeerConnection(await loadIceConfig())
    const peer: Peer = { pc, pending: [], offerer: false }
    peers.set(userId, peer)

    const stream = localStream.value
    if (stream) {
      stream.getTracks().forEach(track => pc.addTrack(track, stream))
      capVideoSender(pc)
      prioritizeAudio(pc)
      // Always room to receive video, even on a voice invite: others may already have their camera on.
      if (!stream.getVideoTracks().length) pc.addTransceiver('video', { direction: 'recvonly' })
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' })
      pc.addTransceiver('video', { direction: 'recvonly' })
    }

    preferRedAudio(pc)

    // A fresh MediaStream per track change makes every <video>/<audio> rebind
    // and call play() again; mobile browsers don't render tracks added later.
    const remoteTracks: MediaStreamTrack[] = []
    pc.ontrack = event => {
      // Someone's camera is on (e.g. we joined a call that switched to video): show the video layout.
      if (event.track.kind === 'video' && call.value && call.value.callType !== 'video') {
        call.value = { ...call.value, callType: 'video' }
        if (!localStream.value?.getVideoTracks().length) isVideoOff.value = true
      }
      const incoming = event.streams[0]?.getTracks() ?? [event.track]
      for (const track of incoming) {
        if (!remoteTracks.includes(track)) remoteTracks.push(track)
        track.onunmute = () => setParticipant(userId, { stream: markRaw(new MediaStream(remoteTracks)) })
      }
      setParticipant(userId, { stream: markRaw(new MediaStream(remoteTracks)) })
    }

    pc.onicecandidate = event => {
      if (event.candidate) signal(userId, 'ice', event.candidate.toJSON())
    }

    // Media only flows once ICE has connected; ringing/negotiation is not "connected".
    // A drop never ends the call at once: keep restarting ICE until the network returns or the grace runs out.
    pc.onconnectionstatechange = () => {
      const state = pc.connectionState
      if (state === 'connected') {
        clearTimeout(peer.restartTimer)
        clearTimeout(peer.giveUpTimer)
        peer.restartTimer = peer.giveUpTimer = undefined
        setParticipant(userId, { state: 'connected' })
        markConnected()
        return
      }
      if (state !== 'disconnected' && state !== 'failed') return
      if (connectedAt.value) setParticipant(userId, { state: 'reconnecting' })
      scheduleRestart(userId, peer, state === 'failed' ? 0 : RESTART_DELAY_MS)
      peer.giveUpTimer ??= setTimeout(() => {
        if (peers.get(userId) !== peer || pc.connectionState === 'connected') return
        closePeer(userId)
        dropParticipant(userId)
        if (!peers.size) {
          error.value = hasRelay
            ? 'The call dropped. Check your connection and try again.'
            : 'The call could not connect between these networks (mobile data needs a relay server).'
          hangUp()
        }
      }, RECONNECT_GRACE_MS)
    }

    return peer
  }

  const restartIce = (userId: string, peer: Peer) => {
    // The direct path failed: go through the TURN relay (TLS on 443 passes carrier UDP blocks).
    if (peer.pc.connectionState === 'failed' && hasRelay) {
      try { peer.pc.setConfiguration({ ...peer.pc.getConfiguration(), iceTransportPolicy: 'relay' }) } catch { /* keep current policy */ }
    }
    if (peer.offerer) void sendOffer(userId, true).catch(() => undefined)
    else signal(userId, 'ice-restart', {})
  }

  const scheduleRestart = (userId: string, peer: Peer, delay: number) => {
    if (peer.restartTimer) return
    peer.restartTimer = setTimeout(() => {
      peer.restartTimer = undefined
      if (peers.get(userId) !== peer || ['connected', 'closed'].includes(peer.pc.connectionState)) return
      restartIce(userId, peer)
      scheduleRestart(userId, peer, RESTART_RETRY_MS)
    }, delay)
  }

  const drainCandidates = async (peer: Peer) => {
    for (const candidate of peer.pending) await peer.pc.addIceCandidate(new RTCIceCandidate(candidate))
    peer.pending = []
  }

  const sendOffer = async (userId: string, iceRestart = false) => {
    const peer = await peerFor(userId)
    peer.offerer = true
    const offer = tuned(await peer.pc.createOffer({ iceRestart }))
    await peer.pc.setLocalDescription(offer)
    signal(userId, 'offer', offer)
  }

  const cleanup = () => {
    clearRing()
    ringtone.stop()
    connectedAt.value = null
    localStream.value?.getTracks().forEach(track => track.stop())
    for (const userId of [...peers.keys()]) closePeer(userId)
    void livekit?.disconnect().catch(() => undefined)
    livekit = null
    livekitJoining = null
    callKeys.clear()
    keyBoxes.clear()
    for (const done of keyWaiters.values()) done({ id: '', sender: '', ciphertext: '', ts: 0 })
    provider.value = 'webrtc'
    localStream.value = null
    participants.value = []
    call.value = null
    isMuted.value = false
    isVideoOff.value = false
    facingMode.value = 'user'
  }

  const startCall = async (params: {
    chatId: string
    callType: 'audio' | 'video'
    /** Omit to ring the other member (direct) or members (group) of the chat. */
    targetUserIds?: string[]
    peerName?: string
    peerAvatar?: string
  }) => {
    error.value = null
    if (call.value) return
    const callType = params.callType === 'video' ? 'video' : 'audio'

    await acquireMedia(callType)

    socket?.emit(
      'call:invite',
      { chatId: params.chatId, targetUserIds: params.targetUserIds, callType },
      (result: { success: boolean, call?: { id: string, provider?: 'livekit' | 'webrtc' }, invited?: CallPerson[], error?: string }) => {
        if (!result?.success || !result.call) {
          error.value = result?.error || 'Failed to start call'
          cleanup()
          return
        }

        const invited = result.invited ?? []
        provider.value = result.call.provider === 'livekit' ? 'livekit' : 'webrtc'
        call.value = {
          id: result.call.id,
          chatId: params.chatId,
          peerId: invited[0]?.userId ?? '',
          peerName: params.peerName ?? invited[0]?.name,
          peerAvatar: params.peerAvatar ?? invited[0]?.avatar,
          callType,
          isIncoming: false,
          isActive: false
        }
        participants.value = invited.map(person => ({ ...person, state: 'ringing', stream: null }))
        ringtone.ring('outgoing')
        ringTimer = setTimeout(() => {
          if (call.value && !call.value.isActive) {
            error.value = 'No answer'
            hangUp()
          }
        }, RING_TIMEOUT_MS)
      }
    )
  }

  const addParticipants = (userIds: string[]) =>
    new Promise<void>(resolve => {
      if (!call.value || !userIds.length) return resolve()
      socket?.emit('call:add', { callId: call.value.id, userIds }, (result: { success: boolean, invited?: CallPerson[], error?: string }) => {
        if (!result?.success) error.value = result?.error || 'Could not add people'
        for (const person of result?.invited ?? []) setParticipant(person.userId, { ...person, state: 'ringing' })
        if (result?.invited?.length && call.value) reshareCallKey(call.value.id)
        resolve()
      })
    })

  const acceptCall = async () => {
    if (!call.value) return
    clearRing()
    ringtone.stop()
    await acquireMedia(call.value.callType)
    if (!call.value) return
    socket?.emit('call:accept', { callId: call.value.id })
    call.value = { ...call.value, isActive: true }
  }

  const rejectCall = () => {
    if (call.value) socket?.emit('call:reject', { callId: call.value.id })
    cleanup()
  }

  const hangUp = () => {
    if (call.value) socket?.emit('call:end', { callId: call.value.id })
    cleanup()
  }

  const toggleMute = () => {
    isMuted.value = !isMuted.value
    localStream.value?.getAudioTracks().forEach(track => (track.enabled = !isMuted.value))
  }

  const toggleVideo = () => {
    if (!localStream.value?.getVideoTracks().length) {
      void upgradeToVideo()
      return
    }
    isVideoOff.value = !isVideoOff.value
    localStream.value?.getVideoTracks().forEach(track => (track.enabled = !isVideoOff.value))
  }

  const toggleSpeaker = () => {
    speakerOn.value = !speakerOn.value
  }

  // Swap the camera by asking for a new track with the other facingMode and
  // replacing it in-place on every peer connection (no renegotiation needed).
  const switchCamera = async () => {
    const stream = localStream.value
    const current = stream?.getVideoTracks()[0]
    if (!stream || !current || !navigator.mediaDevices?.getUserMedia) return
    const next = facingMode.value === 'user' ? 'environment' : 'user'
    try {
      current.stop()
      const fresh = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(next) })
      const track = fresh.getVideoTracks()[0]
      if (!track) return
      track.enabled = !isVideoOff.value
      if (livekit) await livekit.replaceVideo(track)
      for (const { pc } of peers.values()) {
        const sender = pc.getSenders().find(s => s.track?.kind === 'video' || s.track === current)
        await sender?.replaceTrack(track)
      }
      stream.removeTrack(current)
      stream.addTrack(track)
      localStream.value = markRaw(new MediaStream(stream.getTracks()))
      facingMode.value = next
    } catch (err) {
      console.warn('[call] camera switch failed', err)
      error.value = 'Could not switch camera on this device'
    }
  }

  // WhatsApp-style voice → video: add a camera track to the live connection and renegotiate; the call never drops.
  const upgradeToVideo = async () => {
    const stream = localStream.value
    // Not on a ringing call we haven't answered: acceptCall would reuse a camera-only stream and skip the mic.
    // Answered listen-only calls (mic denied) may still add the camera.
    if (!call.value || (!stream && !call.value.isActive) || !navigator.mediaDevices?.getUserMedia) return
    if (stream?.getVideoTracks().length) {
      if (isVideoOff.value) toggleVideo()
      return
    }
    const callId = call.value.id
    try {
      const fresh = await navigator.mediaDevices.getUserMedia({ video: videoConstraints(facingMode.value) })
      const track = fresh.getVideoTracks()[0]
      // The call ended (or changed) while the camera prompt was open: release the camera.
      if (!track || call.value?.id !== callId || localStream.value !== stream) {
        fresh.getTracks().forEach(t => t.stop())
        return
      }
      const next = markRaw(new MediaStream([...(stream?.getTracks() ?? []), track]))
      localStream.value = next
      isVideoOff.value = false
      call.value = { ...call.value, callType: 'video' }
      if (livekit) {
        await livekit.publish(track)
        for (const p of participants.value) signal(p.userId, 'video-upgrade', { on: true })
      }
      for (const [userId, peer] of peers) {
        const idle = peer.pc.getTransceivers().find(t => t.receiver.track?.kind === 'video' && !t.sender.track)
        if (idle) {
          await idle.sender.replaceTrack(track)
          idle.direction = 'sendrecv'
          idle.sender.setStreams?.(next)
        } else {
          peer.pc.addTrack(track, next)
        }
        capVideoSender(peer.pc)
        signal(userId, 'video-upgrade', { on: true })
        await sendOffer(userId)
      }
    } catch (err) {
      error.value = mediaErrorMessage(err, 'video').replace(' You can still hear the other side.', ' The voice call continues.')
    }
  }

  const onIncoming = (data: {
    id: string
    room_id: string
    host_id: string
    call_mode: string
    provider?: 'livekit' | 'webrtc'
    callerName?: string
    callerAvatar?: string
    participants?: CallPerson[]
  }) => {
    if (call.value) {
      if (call.value.id !== data.id) socket?.emit('call:reject', { callId: data.id })
      return
    }

    call.value = {
      id: data.id,
      chatId: data.room_id,
      peerId: data.host_id,
      peerName: data.callerName,
      peerAvatar: data.callerAvatar,
      callType: data.call_mode === 'VIDEO' ? 'video' : 'audio',
      isIncoming: true,
      isActive: false
    }
    provider.value = data.provider === 'livekit' ? 'livekit' : 'webrtc'
    participants.value = (data.participants ?? []).map(person => ({ ...person, state: 'connected', stream: null }))
    clearRing()
    ringtone.ring('incoming', String(useUserSettings().settings.value.notifications?.callTone || 'system'))
    ringTimer = setTimeout(() => {
      if (call.value && !call.value.isActive) rejectCall()
    }, RING_TIMEOUT_MS)
    if (takePendingAnswer(data.id)) void acceptCall()
  }

  const onAnswerFromNotification = () => {
    if (call.value?.isIncoming && !call.value.isActive && takePendingAnswer(call.value.id)) void acceptCall()
  }

  // We just joined: offer to everyone already on the call.
  const onAccepted = async (data: { callId: string, provider?: 'livekit' | 'webrtc', participants?: CallPerson[] }) => {
    if (!call.value || data.callId !== call.value.id) return
    clearRing()
    call.value = { ...call.value, isActive: true }
    if (data.provider) provider.value = data.provider
    if (provider.value === 'livekit') {
      for (const person of data.participants ?? []) setParticipant(person.userId, { ...person, state: 'ringing' })
      void joinLivekit()
      return
    }
    for (const person of data.participants ?? []) {
      setParticipant(person.userId, { ...person, state: 'ringing' })
      try {
        await sendOffer(person.userId)
      } catch {
        closePeer(person.userId)
        dropParticipant(person.userId)
      }
    }
  }

  // Someone joined: they will send us an offer.
  const onParticipantJoined = (data: { callId: string, person: CallPerson }) => {
    if (!call.value || data.callId !== call.value.id) return
    clearRing()
    ringtone.stop()
    call.value = { ...call.value, isActive: true }
    setParticipant(data.person.userId, { ...data.person, state: 'ringing' })
    if (provider.value === 'livekit') void joinLivekit()
  }

  const onParticipantsInvited = (data: { callId: string, people: CallPerson[] }) => {
    if (!call.value || data.callId !== call.value.id) return
    for (const person of data.people) setParticipant(person.userId, { ...person, state: 'ringing' })
    reshareCallKey(data.callId)
  }

  /** Host: give newly rung people the media key too; someone who can't decrypt moves the call to WebRTC. */
  const reshareCallKey = (id: string) => {
    if (provider.value !== 'livekit' || !callKeys.has(id) || !lkSelf) return
    void shareCallKey(id, lkSelf, participants.value.map(p => p.userId)).then((ok) => {
      if (!ok && call.value?.id === id) fallBackToMesh('a participant cannot use end-to-end encryption', 'e2ee')
    })
  }

  const onE2eeKey = (data: KeyBox & { callId: string }) => {
    if (!data?.callId || !data.ciphertext) return
    const box = { id: data.id, sender: data.sender, ciphertext: data.ciphertext, ts: data.ts }
    keyBoxes.set(data.callId, box)
    keyWaiters.get(data.callId)?.(box)
  }

  const shareCallKey = async (callId: string, self: string, members: string[]) => {
    const key = callKeys.get(callId)
    if (!key) return false
    try {
      const { e2eeEncrypt } = await import('~/composables/use-e2ee')
      const others = [...new Set(members)].filter(m => m && m !== self)
      const ciphertext = await e2eeEncrypt(self, `call-${callId}`, others, { type: 'viorp.call_key', callId, key })
      if (!ciphertext) return false
      socket?.emit('call:e2ee-key', { callId, id: crypto.randomUUID().replace(/-/g, ''), ciphertext })
      return true
    } catch {
      return false
    }
  }

  /** The call's media key: created and shared by the host, decrypted by everyone else. Null = no E2EE possible. */
  const callMediaKey = async (callId: string, access: LivekitAccess): Promise<string | null> => {
    const { isE2EESupported } = await import('livekit-client')
    if (!isE2EESupported() || !access.you || !access.host) return null
    lkSelf = access.you
    if (access.you === access.host) {
      if (!callKeys.has(callId)) callKeys.set(callId, randomMediaKey())
      return (await shareCallKey(callId, access.you, access.members ?? [])) ? callKeys.get(callId)! : null
    }
    if (access.keyBox) keyBoxes.set(callId, access.keyBox)
    const box = await waitForKeyBox(callId, 10_000)
    if (!box?.ciphertext) return null
    try {
      const { e2eeDecrypt } = await import('~/composables/use-e2ee')
      const content = await e2eeDecrypt(access.you, { id: box.id, chatId: `call-${callId}`, senderId: box.sender, timestamp: box.ts, e2ee: box.ciphertext })
      return content?.type === 'viorp.call_key' && content.callId === callId && typeof content.key === 'string' ? content.key : null
    } catch {
      return null
    }
  }

  const onParticipantLeft = (data: { callId: string, userId: string }) => {
    if (!call.value || data.callId !== call.value.id) return
    closePeer(data.userId)
    dropParticipant(data.userId)
  }

  // Signals from one sender are applied strictly in order.
  const onSignal = (data: { callId: string, senderId: string, payloadType: string, payload: any }) => {
    if (!data?.senderId) return
    const previous = signalQueues.get(data.senderId) ?? Promise.resolve()
    const next = previous
      .then(() => applySignal(data))
      .catch((err) => console.warn('[call] signal failed', data.payloadType, err))
    signalQueues.set(data.senderId, next)
  }

  const applySignal = async (data: { callId: string, senderId: string, payloadType: string, payload: any }) => {
    if (!call.value || data.callId !== call.value.id || !call.value.isActive || !data.senderId) return
    if (data.payloadType === 'video-upgrade') {
      // The other side turned on video: show the video layout; our camera stays off until we tap it.
      if (call.value.callType !== 'video') call.value = { ...call.value, callType: 'video' }
      if (!localStream.value?.getVideoTracks().length) isVideoOff.value = true
      return
    }
    if (data.payloadType === 'ice-restart') {
      const existing = peers.get(data.senderId)
      if (existing) await sendOffer(data.senderId, true)
      return
    }
    const peer = await peerFor(data.senderId)

    if (data.payloadType === 'offer') {
      if (peer.pc.signalingState !== 'stable') {
        // Both sides renegotiated at once: the caller's offer wins; the callee rolls back and re-offers.
        if (!call.value.isIncoming) return
        await peer.pc.setLocalDescription({ type: 'rollback' })
        peer.reoffer = true
      }
      await peer.pc.setRemoteDescription(new RTCSessionDescription(data.payload))
      await drainCandidates(peer)
      const answer = tuned(await peer.pc.createAnswer())
      await peer.pc.setLocalDescription(answer)
      signal(data.senderId, 'answer', answer)
      if (peer.reoffer) {
        peer.reoffer = false
        await sendOffer(data.senderId)
      }
      return
    }

    if (data.payloadType === 'answer') {
      if (peer.pc.signalingState !== 'have-local-offer') return
      await peer.pc.setRemoteDescription(new RTCSessionDescription(data.payload))
      await drainCandidates(peer)
      return
    }

    if (data.payloadType === 'ice') {
      if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(new RTCIceCandidate(data.payload))
      else peer.pending.push(data.payload)
    }
  }

  /** LiveKit failed for someone on the call: everyone moves to mesh WebRTC; we offer to the ids the server picked. */
  const onProvider = async (data: { callId: string, provider: 'livekit' | 'webrtc', offerTo?: string[] }) => {
    if (!call.value || data.callId !== call.value.id || data.provider !== 'webrtc' || provider.value === 'webrtc') return
    provider.value = 'webrtc'
    livekitJoining = null
    const lk = livekit
    livekit = null
    await lk?.disconnect().catch(() => undefined)
    if (!call.value?.isActive) return
    for (const userId of data.offerTo ?? []) {
      setParticipant(userId, { state: connectedAt.value ? 'reconnecting' : 'ringing' })
      try {
        await sendOffer(userId)
      } catch {
        closePeer(userId)
      }
    }
  }

  const fallBackToMesh = (reason: string, kind?: 'e2ee') => {
    if (!call.value || provider.value !== 'livekit') return
    console.warn('[call] LiveKit unavailable, switching to WebRTC:', reason)
    socket?.emit('call:fallback', { callId: call.value.id, reason, kind })
  }

  const joinLivekit = async () => {
    const current = call.value
    if (!current || livekit || livekitJoining === current.id) return
    livekitJoining = current.id
    const stillHere = () => call.value?.id === current.id && provider.value === 'livekit' && livekitJoining === current.id
    const access = await new Promise<LivekitAccess>(resolve => {
      const timer = setTimeout(() => resolve({ success: false, error: 'token timeout' }), 5000)
      socket?.emit('call:livekit-token', { callId: current.id, e2ee: true }, (res: LivekitAccess) => {
        clearTimeout(timer)
        resolve(res ?? { success: false })
      })
    })
    if (!stillHere()) return
    if (!access.success || !access.url || !access.token) {
      livekitJoining = null
      return fallBackToMesh(`token ${access.error ?? ''}`)
    }
    // No end-to-end key (old app, unsupported WebView, peer without encryption device) → peer-to-peer WebRTC,
    // which is encrypted between the devices themselves (DTLS-SRTP).
    const mediaKey = await callMediaKey(current.id, access)
    if (!stillHere()) return
    if (!mediaKey) {
      livekitJoining = null
      return fallBackToMesh('end-to-end encryption unavailable', 'e2ee')
    }
    try {
      const { connectLivekit } = await import('~/utils/livekit-call')
      const { default: E2eeWorker } = await import('livekit-client/e2ee-worker?worker')
      const lk = await connectLivekit(access.url, access.token, localStream.value, {
        onTracks: (userId, tracks) => {
          if (tracks.some(t => t.kind === 'video') && call.value && call.value.callType !== 'video') {
            call.value = { ...call.value, callType: 'video' }
            if (!localStream.value?.getVideoTracks().length) isVideoOff.value = true
          }
          setParticipant(userId, { stream: markRaw(new MediaStream(tracks)), state: 'connected' })
          markConnected()
        },
        onJoined: (userId) => {
          setParticipant(userId, { state: 'connected' })
          markConnected()
        },
        onReconnecting: () => {
          participants.value = participants.value.map(p => (p.state === 'connected' ? { ...p, state: 'reconnecting' } : p))
        },
        onReconnected: () => {
          participants.value = participants.value.map(p => (p.state === 'reconnecting' ? { ...p, state: 'connected' } : p))
        },
        onLost: (reason) => {
          if (livekit !== lk) return
          livekit = null
          fallBackToMesh(reason)
        }
      }, 5000, { key: mediaKey, worker: new E2eeWorker() })
      if (!stillHere()) {
        await lk.disconnect()
        return
      }
      livekit = lk
    } catch (err) {
      if (stillHere()) fallBackToMesh(String((err as Error)?.message ?? err))
    } finally {
      if (livekitJoining === current.id) livekitJoining = null
    }
  }

  const onEnded = (data?: { callId?: string }) => {
    if (!call.value || (data?.callId && data.callId !== call.value.id)) return
    cleanup()
  }

  if (socket && !listenersBound) {
    listenersBound = true
    socket.on('call:incoming', onIncoming)
    socket.on('call:signal', onSignal)
    socket.on('call:accepted', onAccepted)
    socket.on('call:participant-joined', onParticipantJoined)
    socket.on('call:participants-invited', onParticipantsInvited)
    socket.on('call:participant-left', onParticipantLeft)
    socket.on('call:ended', onEnded)
    socket.on('call:provider', onProvider)
    socket.on('call:e2ee-key', onE2eeKey)
    if (typeof window !== 'undefined') {
      window.addEventListener('viorp:answer-call', onAnswerFromNotification)
      watch(isInCall, on => void keepAwake(on, call.value?.peerName ? `Call with ${call.value.peerName}` : 'Viorp call'))
      // Network came back or switched (Wi-Fi ↔ data): restart ICE now instead of waiting for a timeout.
      const connection = (navigator as Navigator & { connection?: EventTarget & { type?: string } }).connection
      let networkType = connection?.type
      const onNetworkChange = () => {
        if (!call.value?.isActive) return
        iceLoadedAt = 0
        for (const [userId, peer] of peers) restartIce(userId, peer)
      }
      window.addEventListener('online', onNetworkChange)
      connection?.addEventListener?.('change', () => {
        if (connection.type === networkType) return
        networkType = connection.type
        onNetworkChange()
      })
      // The browser drops the wake lock whenever the tab is hidden; take it again on return.
      document.addEventListener('visibilitychange', () => {
        if (isInCall.value && document.visibilityState === 'visible') {
          wakeLock = null
          void keepAwake(true)
        }
      })
    }
    // Not yet connected: the server's connect-time replay will arrive after these listeners.
    if (socket.getInstance()?.connected) socket.emit('call:sync')
  }

  return {
    call,
    provider,
    isInCall,
    connectedAt,
    localStream,
    participants,
    error,
    isMuted,
    isVideoOff,
    speakerOn,
    facingMode,
    startCall,
    addParticipants,
    acceptCall,
    rejectCall,
    hangUp,
    toggleMute,
    toggleVideo,
    toggleSpeaker,
    switchCamera,
    upgradeToVideo
  }
}
