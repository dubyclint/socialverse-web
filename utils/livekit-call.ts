import { ExternalE2EEKeyProvider, Room, RoomEvent, Track, type RemoteParticipant, type RoomOptions } from 'livekit-client'

export interface LivekitHandlers {
  /** All live media tracks of one remote person (identity = Viorp user id). */
  onTracks: (userId: string, tracks: MediaStreamTrack[]) => void
  onJoined: (userId: string) => void
  onReconnecting: () => void
  onReconnected: () => void
  /** LiveKit gave up mid-call (after its own reconnect attempts): switch to the mesh fallback. */
  onLost: (reason: string) => void
}

export interface LivekitCall {
  publish: (track: MediaStreamTrack) => Promise<void>
  replaceVideo: (track: MediaStreamTrack) => Promise<void>
  disconnect: () => Promise<void>
}

const describe = (err: unknown) => {
  const e = err as { name?: string, message?: string, status?: number, reasonName?: string }
  return [e?.name, e?.status, e?.reasonName, e?.message].filter(v => v !== undefined && v !== '').join(' ') || String(err)
}

/**
 * Joins the call's LiveKit room. Voice uses Opus with RED + DTX at 16 kbps; video is simulcast so weak
 * receivers get a lower layer. Rejects within `timeoutMs` so the caller can fall back to mesh WebRTC.
 */
export const connectLivekit = async (
  url: string,
  token: string,
  stream: MediaStream | null,
  h: LivekitHandlers,
  timeoutMs = 5000,
  /** End-to-end media encryption: frames are encrypted on this device with a key the LiveKit server never sees. */
  e2ee?: { key: string, worker: Worker }
): Promise<LivekitCall> => {
  const keyProvider = e2ee ? new ExternalE2EEKeyProvider() : null
  const options: RoomOptions = {
    // Tracks are rendered by the call UI's own <video>/<audio>, not LiveKit's attach(), so never pause them.
    adaptiveStream: false,
    dynacast: true,
    disconnectOnPageLeave: false,
    publishDefaults: {
      red: true,
      dtx: true,
      audioPreset: { maxBitrate: 16_000 },
      videoEncoding: { maxBitrate: 900_000, maxFramerate: 24 },
      simulcast: true,
      degradationPreference: 'balanced'
    },
    ...(e2ee && keyProvider ? { e2ee: { keyProvider, worker: e2ee.worker } } : {})
  }
  const room = new Room(options)
  if (e2ee && keyProvider) {
    await keyProvider.setKey(e2ee.key)
    await room.setE2EEEnabled(true)
    room.on(RoomEvent.EncryptionError, err => console.warn('[livekit] e2ee', err?.message))
  }
  let leaving = false
  const emit = (p: RemoteParticipant) => {
    const tracks = [...p.trackPublications.values()]
      .map(pub => pub.track?.mediaStreamTrack)
      .filter((t): t is MediaStreamTrack => Boolean(t))
    h.onTracks(p.identity, tracks)
  }
  room
    .on(RoomEvent.ParticipantConnected, p => h.onJoined(p.identity))
    .on(RoomEvent.TrackSubscribed, (_t, _pub, p) => emit(p))
    .on(RoomEvent.TrackUnsubscribed, (_t, _pub, p) => emit(p))
    .on(RoomEvent.Reconnecting, () => h.onReconnecting())
    .on(RoomEvent.Reconnected, () => h.onReconnected())
    .on(RoomEvent.Disconnected, (reason) => {
      if (!leaving) h.onLost(`disconnected ${reason ?? ''}`)
    })

  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      room.connect(url, token, { autoSubscribe: true }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout connecting to LiveKit')), timeoutMs) })
    ])
  } catch (err) {
    leaving = true
    void room.disconnect(false)
    throw new Error(describe(err))
  } finally {
    clearTimeout(timer)
  }

  const publish = async (track: MediaStreamTrack) => {
    await room.localParticipant.publishTrack(track, {
      source: track.kind === 'audio' ? Track.Source.Microphone : Track.Source.Camera
    })
  }
  try {
    for (const track of stream?.getTracks() ?? []) await publish(track)
  } catch (err) {
    leaving = true
    void room.disconnect(false)
    throw new Error(`publish ${describe(err)}`)
  }
  for (const p of room.remoteParticipants.values()) {
    h.onJoined(p.identity)
    emit(p)
  }

  return {
    publish,
    replaceVideo: async (track) => {
      const pub = room.localParticipant.getTrackPublication(Track.Source.Camera)
      if (pub?.videoTrack) await pub.videoTrack.replaceTrack(track, true)
      else await publish(track)
    },
    disconnect: async () => {
      leaving = true
      await room.disconnect(false)
    }
  }
}
