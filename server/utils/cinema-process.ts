import { execFile } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { CINEMA_BUCKET } from '~/server/utils/cinema'

const run = promisify(execFile)

/** Adaptive ladder; the uploaded original stays untouched and is the fallback source. */
const LADDER = [
  { name: '360p', height: 360, video: 700, audio: 96 },
  { name: '720p', height: 720, video: 2200, audio: 128 }
]
const SOUND_SECONDS = 60
const MATCH_SCORE = 0.85

const ffmpeg = (args: string[], timeoutMs: number) =>
  run('nice', ['-n', '15', 'ffmpeg', '-hide_banner', '-loglevel', 'error', '-threads', '2', ...args], { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 })

const probe = async (src: string) => {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', src], { timeout: 60_000 })
  const j = JSON.parse(stdout) as { streams?: { codec_type: string, width?: number, height?: number }[], format?: { duration?: string } }
  const v = j.streams?.find(s => s.codec_type === 'video')
  return { height: v?.height ?? 0, width: v?.width ?? 0, hasAudio: Boolean(j.streams?.some(s => s.codec_type === 'audio')), duration: Math.round(Number(j.format?.duration) || 0) }
}

const upload = async (path: string, data: Buffer, contentType: string) => {
  const { error } = await getServiceClient().storage.from(CINEMA_BUCKET).upload(path, data, { contentType, upsert: true, cacheControl: '31536000' })
  if (error) throw new Error(`upload ${path}: ${error.message}`)
}

const uploadDir = async (dir: string, prefix: string) => {
  const files = (await readdir(dir)).sort()
  for (let i = 0; i < files.length; i += 4) {
    await Promise.all(files.slice(i, i + 4).map(async (f) => {
      const type = f.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t'
      await upload(`${prefix}/${f}`, await readFile(join(dir, f)), type)
    }))
  }
}

/** Builds HLS renditions (one at a time, uploaded and deleted before the next to keep disk use low). */
const buildHls = async (id: string, src: string, info: Awaited<ReturnType<typeof probe>>, work: string) => {
  const prefix = `hls/${id}`
  const ladder = LADDER.filter((r, i) => i === 0 || r.height <= info.height + 60)
  const timeout = Math.max(15 * 60_000, info.duration * 3000)
  const variants: string[] = []
  for (const r of ladder) {
    const height = Math.min(r.height, info.height || r.height)
    const dir = join(work, r.name)
    await run('mkdir', ['-p', dir])
    await ffmpeg(['-y', '-i', src, '-map', '0:v:0', ...(info.hasAudio ? ['-map', '0:a:0'] : []),
      '-vf', `scale=-2:'trunc(min(ih,${height})/2)*2'`, '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main', '-pix_fmt', 'yuv420p',
      '-b:v', `${r.video}k`, '-maxrate', `${Math.round(r.video * 1.15)}k`, '-bufsize', `${r.video * 2}k`,
      '-g', '48', '-keyint_min', '48', '-sc_threshold', '0',
      ...(info.hasAudio ? ['-c:a', 'aac', '-b:a', `${r.audio}k`, '-ac', '2'] : []),
      '-f', 'hls', '-hls_time', '6', '-hls_playlist_type', 'vod',
      '-hls_segment_filename', join(dir, `${r.name}_%05d.ts`), join(dir, `${r.name}.m3u8`)], timeout)
    await uploadDir(dir, prefix)
    await rm(dir, { recursive: true, force: true })
    const width = info.height ? Math.round((info.width / info.height) * height / 2) * 2 : Math.round(height * 16 / 18) * 2
    variants.push(`#EXT-X-STREAM-INF:BANDWIDTH=${(r.video + (info.hasAudio ? r.audio : 0)) * 1100},RESOLUTION=${width}x${height},CODECS="avc1.4d401f${info.hasAudio ? ',mp4a.40.2' : ''}"\n${r.name}.m3u8`)
  }
  await upload(`${prefix}/master.m3u8`, Buffer.from(`#EXTM3U\n#EXT-X-VERSION:3\n${variants.join('\n')}\n`), 'application/vnd.apple.mpegurl')
  return `${prefix}/master.m3u8`
}

const popcount = (n: number) => {
  n = n - ((n >>> 1) & 0x55555555)
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333)
  return (((n + (n >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24
}

/** Chromaprint similarity (1 = identical) over the best alignment within ±15 s; needs ≥10 s of overlap. */
export const fingerprintScore = (a: number[], b: number[]) => {
  const maxShift = 120
  let best = 0
  for (let shift = -maxShift; shift <= maxShift; shift++) {
    let bits = 0
    let n = 0
    for (let i = Math.max(0, shift); i < a.length && i - shift < b.length; i++) {
      bits += popcount((a[i]! ^ b[i - shift]!) >>> 0)
      n++
    }
    if (n >= 80) best = Math.max(best, 1 - bits / (32 * n))
  }
  return best
}

const lookupAcoustid = async (fingerprint: string, duration: number) => {
  const key = String(process.env.ACOUSTID_API_KEY || '').trim()
  if (!key) return { status: 'not_configured' as const, matches: null }
  try {
    const body = new URLSearchParams({ client: key, format: 'json', meta: 'recordings', duration: String(Math.max(1, duration)), fingerprint })
    const res = await fetch('https://api.acoustid.org/v2/lookup', { method: 'POST', body, signal: AbortSignal.timeout(20_000) })
    const j = await res.json() as { status: string, results?: { score: number, recordings?: { title?: string, artists?: { name: string }[] }[] }[] }
    if (j.status !== 'ok') return { status: 'error' as const, matches: null }
    const matches = (j.results ?? []).filter(r => r.score >= 0.8 && r.recordings?.length).slice(0, 5).map(r => ({
      score: Math.round(r.score * 100) / 100,
      title: r.recordings![0]!.title ?? '',
      artist: (r.recordings![0]!.artists ?? []).map(a => a.name).join(', ')
    }))
    return { status: matches.length ? 'matched' as const : 'clear' as const, matches }
  } catch {
    return { status: 'error' as const, matches: null }
  }
}

/** Audio fingerprint of the first 2 minutes, compared with the Viorp catalogue and (when configured) AcoustID. */
const matchCopyright = async (id: string, src: string, duration: number, work: string) => {
  const wav = join(work, 'fp.wav')
  await ffmpeg(['-y', '-i', src, '-t', '120', '-vn', '-ac', '1', '-ar', '11025', '-f', 'wav', wav], 10 * 60_000)
  const raw = JSON.parse((await run('fpcalc', ['-raw', '-json', '-length', '120', wav], { maxBuffer: 8 * 1024 * 1024 })).stdout) as { fingerprint: number[] }
  const compressed = JSON.parse((await run('fpcalc', ['-json', '-length', '120', wav], { maxBuffer: 8 * 1024 * 1024 })).stdout) as { fingerprint: string }
  const fp = raw.fingerprint.map(n => n | 0)
  const db = getServiceClient()
  const { data: others } = await db.from('media_titles' as never).select('id, title, fingerprint').neq('id', id).neq('status', 'rejected').not('fingerprint', 'is', null).order('created_at', { ascending: false }).limit(1000)
  const catalog = ((others ?? []) as { id: string, title: string, fingerprint: number[] }[])
    .map(o => ({ id: o.id, title: o.title, score: Math.round(fingerprintScore(fp, o.fingerprint) * 100) / 100 }))
    .filter(o => o.score >= MATCH_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
  const acoustid = await lookupAcoustid(compressed.fingerprint, duration)
  await db.from('media_titles' as never).update({
    fingerprint: fp,
    fingerprint_duration: duration,
    copyright_match: { checked_at: new Date().toISOString(), catalog, acoustid: acoustid.matches, acoustid_status: acoustid.status }
  } as never).eq('id', id)
}

const buildSound = async (id: string, src: string, work: string) => {
  const out = join(work, 'sound.m4a')
  await ffmpeg(['-y', '-i', src, '-t', String(SOUND_SECONDS), '-vn', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out], 10 * 60_000)
  const path = `sounds/${id}.m4a`
  await upload(path, await readFile(out), 'audio/mp4')
  return path
}

const processTitle = async (id: string) => {
  const db = getServiceClient()
  const { data } = await db.from('media_titles' as never).select('id, kind, video_path, status, hls_status, fingerprint').eq('id', id).maybeSingle()
  const t = data as { id: string, kind: string, video_path: string, status: string, hls_status: string, fingerprint: number[] | null } | null
  if (!t || t.status === 'rejected' || t.hls_status === 'ready' || t.hls_status === 'skipped') return
  await db.from('media_titles' as never).update({ hls_status: 'processing', hls_error: null } as never).eq('id', id)
  const work = await mkdtemp(join(tmpdir(), 'viorp-cinema-'))
  const step = async <T>(name: string, fn: () => Promise<T>): Promise<T | null> => {
    try { return await fn() } catch (e) {
      console.warn(`[cinema] ${name} failed for ${id}:`, String((e as { stderr?: string }).stderr || (e as Error).message || e).slice(-400))
      return null
    }
  }
  try {
    const { data: signed } = await db.storage.from(CINEMA_BUCKET).createSignedUrl(t.video_path, 12 * 3600)
    if (!signed?.signedUrl) throw new Error('original file is missing')
    const src = signed.signedUrl
    const info = await probe(src)
    if (info.hasAudio && !t.fingerprint) await step('fingerprint', () => matchCopyright(id, src, info.duration, work))
    if (info.hasAudio && t.kind === 'music') {
      const soundPath = await step('sound', () => buildSound(id, src, work))
      if (soundPath) await db.from('media_titles' as never).update({ sound_path: soundPath } as never).eq('id', id)
    }
    if (!info.height) {
      await db.from('media_titles' as never).update({ hls_status: 'skipped' } as never).eq('id', id)
      return
    }
    const hlsPath = await buildHls(id, src, info, work)
    await db.from('media_titles' as never).update({ hls_status: 'ready', hls_path: hlsPath } as never).eq('id', id)
  } catch (e) {
    const message = String((e as { stderr?: string }).stderr || (e as Error).message || e).slice(-300)
    console.warn(`[cinema] processing failed for ${id}:`, message)
    await db.from('media_titles' as never).update({ hls_status: 'failed', hls_error: message } as never).eq('id', id)
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

let chain: Promise<void> = Promise.resolve()
const queued = new Set<string>()

/** One title at a time, in the background, so playback and the rest of the server stay responsive. */
export const enqueueCinemaProcessing = (id: string) => {
  if (queued.has(id)) return
  queued.add(id)
  chain = chain.then(() => processTitle(id)).catch(() => undefined).finally(() => { queued.delete(id) })
}

export const resumeCinemaProcessing = async () => {
  const { data } = await getServiceClient().from('media_titles' as never).select('id').in('hls_status', ['pending', 'processing']).neq('status', 'rejected').order('created_at').limit(20)
  for (const row of (data ?? []) as { id: string }[]) enqueueCinemaProcessing(row.id)
}
