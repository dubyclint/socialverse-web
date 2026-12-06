/** Client-side helpers for the Facebook-style post scheduler (times are the viewer's local time). */
export const SCHEDULE_MIN_LEAD_MIN = 10

export const minScheduleAt = () => new Date(Date.now() + SCHEDULE_MIN_LEAD_MIN * 60_000)

const pad = (n: number) => String(n).padStart(2, '0')
export const toLocalParts = (d: Date) => ({
  date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
  time: `${pad(d.getHours())}:${pad(d.getMinutes())}`
})

export const localPartsToIso = (date: string, time: string) => {
  if (!date || !time) return ''
  const d = new Date(`${date}T${time}`)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString()
}

export const scheduleTimeZoneLabel = () => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    const abbr = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName')?.value
    return `Your time zone: ${tz}${abbr ? ` (${abbr})` : ''}`
  } catch { return 'Times are in your local time zone' }
}

export const formatScheduleWhen = (iso: string) => {
  const d = new Date(iso)
  const day = new Date(d); day.setHours(0, 0, 0, 0)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const diff = Math.round((day.getTime() - today.getTime()) / 86_400_000)
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (diff === 0) return `Today at ${time}`
  if (diff === 1) return `Tomorrow at ${time}`
  return `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })} at ${time}`
}
