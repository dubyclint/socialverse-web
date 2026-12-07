import { createHmac, timingSafeEqual } from 'node:crypto'
import { createError } from 'h3'
import { loadStaff } from '~/server/utils/staff'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { getStatementSettings } from '~/server/utils/wallet-statements'
import { getFeeSettings } from '~/server/utils/wallet'

export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
export const usdFmt = (n: unknown) => Number(n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// public/logo.svg, inlined so the logo renders in printed PDFs and Word files without a network fetch.
export const BUNDLED_LOGO = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjAgMTIwIiB3aWR0aD0iMTIwIiBoZWlnaHQ9IjEyMCIgcm9sZT0iaW1nIiBhcmlhLWxhYmVsPSJWaW9ycCI+CiAgPGRlZnM+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9InZpb3JwTGVmdCIgeDE9IjAiIHkxPSIwIiB4Mj0iMC42IiB5Mj0iMSI+CiAgICAgIDxzdG9wIG9mZnNldD0iMCUiIHN0b3AtY29sb3I9IiNFODc5QzgiLz4KICAgICAgPHN0b3Agb2Zmc2V0PSIxMDAlIiBzdG9wLWNvbG9yPSIjQTc4QkZBIi8+CiAgICA8L2xpbmVhckdyYWRpZW50PgogICAgPGxpbmVhckdyYWRpZW50IGlkPSJ2aW9ycFJpZ2h0IiB4MT0iMSIgeTE9IjAiIHgyPSIwLjQiIHkyPSIxIj4KICAgICAgPHN0b3Agb2Zmc2V0PSIwJSIgc3RvcC1jb2xvcj0iI0Y1RTI3QSIvPgogICAgICA8c3RvcCBvZmZzZXQ9IjEwMCUiIHN0b3AtY29sb3I9IiM5QkYzQzAiLz4KICAgIDwvbGluZWFyR3JhZGllbnQ+CiAgPC9kZWZzPgogIDxwYXRoIGQ9Ik0xOCAxOCBMNDAgMTggTDYwIDcyIEw0NCA3OCBaIiBmaWxsPSJ1cmwoI3Zpb3JwTGVmdCkiLz4KICA8cGF0aCBkPSJNMTAyIDE4IEw4MCAxOCBMNjAgNzIgTDc2IDc4IFoiIGZpbGw9InVybCgjdmlvcnBSaWdodCkiLz4KICA8cmVjdCB4PSI0NCIgeT0iNzYiIHdpZHRoPSIzMiIgaGVpZ2h0PSIzMiIgcng9IjExIiBmaWxsPSIjOUZGN0U0Ii8+Cjwvc3ZnPgo='
export const FILTER_LABEL: Record<string, string> = {
  all: 'All transactions', gifts: 'All gifts', gifts_profile: 'Gifts from profile', gifts_post: 'Gifts from posts', gifts_veep: 'Gifts from Veeps',
  gifts_chat: 'Gifts from chats', gifts_stream: 'Gifts from live streams', deposits: 'Deposits', withdrawals: 'Withdrawals'
}

export type StatementRow = { date: string, description: string, counterpart: string | null, credit: number, debit: number, reference: string }
export type StatementRecord = {
  user_id: string, statement_code: string, filter: string, period_start: string, period_end: string, created_at: string,
  holder: Record<string, string | null>, totals: Record<string, number>, issued_by: Record<string, string>, rows: StatementRow[]
}
export type StatementDoc = { st: StatementRecord, s: Awaited<ReturnType<typeof getStatementSettings>>, rate: number }

/** The statement (owner, or staff with `fees`), its branding settings and the USD rate it was issued at. */
export async function loadStatementForUser(userId: string, id: string): Promise<StatementDoc> {
  const { data } = await getServiceClient().from('wallet_statements' as never).select('*').eq('id', id).maybeSingle()
  const st = data as StatementRecord | null
  if (!st) throw createError({ statusCode: 404, statusMessage: 'Statement not found' })
  if (st.user_id !== userId && !(await loadStaff(userId))?.permissions.includes('fees')) throw createError({ statusCode: 404, statusMessage: 'Statement not found' })

  const [s, fees] = await Promise.all([getStatementSettings(), getFeeSettings()])
  // Statements are in USD: PEW amounts converted at the rate in force when the statement was issued.
  const rate = Number((st.issued_by as Record<string, unknown>)?.pew_usd_rate ?? fees.pew_usd_rate) || 1
  return { st, s, rate }
}

/**
 * Branded statement document, one continuous file. `isWord` gives a Word-compatible
 * .doc; otherwise printable HTML. Page 1 carries holder and Viorp details; the
 * transaction table continues across pages; the signed stamp is centred on every
 * page; the last page closes with the signed stamp beside the signing staff.
 */
export function renderStatementHtml({ st, s, rate }: StatementDoc, opts: { isWord?: boolean, print?: boolean } = {}): string {
  const pew = (n: unknown) => usdFmt(Number(n ?? 0) * rate)
  const sig = st.issued_by?.signature_url || s.signature_url
  const stamp = st.issued_by?.stamp_url || s.stamp_url
  const origin = useRuntimeConfig().public.siteUrl || 'https://viorp.com'
  const abs = (u: string) => (u.startsWith('http') || u.startsWith('data:') ? u : `${origin}${u}`)
  const logo = !s.logo_url || /^\/(logo\.svg|viorp-logo\.png)$/.test(s.logo_url) ? BUNDLED_LOGO : s.logo_url
  const contacts = [s.hq_address, s.hq_phone && `Tel: ${s.hq_phone}`, s.hq_email, s.hq_contact].filter(Boolean)
  const isWord = Boolean(opts.isWord)
  // Word cannot render SVG data URIs; it gets the PNG app icon instead.
  const logoSrc = isWord && logo === BUNDLED_LOGO ? `${origin}/apple-touch-icon.png` : abs(logo)
  const signer = esc(st.issued_by?.name || s.signatory_name)
  const position = esc(st.issued_by?.position || s.signatory_position)
  const lines = st.rows.map(r => `<tr><td>${esc(new Date(r.date).toISOString().slice(0, 16).replace('T', ' '))}</td><td>${esc(r.description)}${r.counterpart ? ` · ${esc(r.counterpart)}` : ''}</td><td>${esc(r.reference)}</td><td class="n">${r.credit ? pew(r.credit) : ''}</td><td class="n">${r.debit ? pew(r.debit) : ''}</td></tr>`).join('')
  // Signed stamp: the signature sits in the middle of the stamp.
  const seal = (size: number) => (stamp || sig)
    ? `<div class="seal" style="width:${size}px;height:${size}px">${stamp ? `<img class="stamp" src="${esc(abs(stamp))}" alt="Stamp">` : ''}${sig ? `<img class="sig" src="${esc(abs(sig))}" alt="Signature">` : ''}</div>`
    : ''
  // Every printed page: the signed stamp centred on the page (fixed elements repeat per page in print;
  // in Word it lives in the page header, positioned at the page centre behind the text).
  // email_off: stops Cloudflare email obfuscation turning addresses into "[email protected]" in saved files.
  const pageSeal = isWord
    ? `<table id="hdrtbl"><tr><td><div style="mso-element:header" id="h1"><p class="MsoHeader">${stamp ? `<img src="${esc(abs(stamp))}" width="170" height="170" style="position:absolute;mso-position-horizontal:center;mso-position-horizontal-relative:page;mso-position-vertical:center;mso-position-vertical-relative:page;z-index:-2">` : ''}${sig ? `<img src="${esc(abs(sig))}" width="110" height="55" style="position:absolute;mso-position-horizontal:center;mso-position-horizontal-relative:page;mso-position-vertical:center;mso-position-vertical-relative:page;z-index:-1">` : ''}</p></div></td></tr></table>`
    : (stamp || sig ? `<div class="page-seal">${seal(170)}</div>` : '')
  const html = `<!doctype html><html${isWord ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"' : ''}><head><meta charset="utf-8"><title>Viorp statement ${esc(st.statement_code)}</title><style>
@page{size:A4;margin:14mm}${isWord ? '@page Section1{size:595.3pt 841.9pt;margin:40pt;mso-header:h1}div.Section1{page:Section1}table#hdrtbl{margin:0 0 0 900pt}' : ''}
body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;font-size:11px;margin:0}
.brand{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #6d28d9;padding-bottom:8px;margin-bottom:10px}
.brand img{height:48px}.co{text-align:right;font-size:10px;color:#334155}.co b{font-size:13px;color:#6d28d9}
.meta{display:flex;justify-content:space-between;gap:16px;margin:8px 0 12px}.meta div{flex:1}.meta b{display:block;color:#475569;font-size:9px;text-transform:uppercase}
table.lines{width:100%;border-collapse:collapse;position:relative;z-index:1}table.lines thead{display:table-header-group}table.lines tr{page-break-inside:avoid}
table.lines th{background:#ede9fe;text-align:left;padding:5px;font-size:10px}table.lines td{padding:4px 5px;border-bottom:1px solid #e2e8f0}.n{text-align:right;white-space:nowrap}
.totals{margin-top:12px;width:50%;margin-left:auto}.totals td{padding:3px 5px}
.seal{position:relative;display:inline-block}.seal img{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}.seal .stamp{width:100%;height:100%;object-fit:contain;mix-blend-mode:multiply}.seal .sig{width:65%;max-height:45%;object-fit:contain;mix-blend-mode:multiply;background:transparent}
.page-seal{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);opacity:.35;pointer-events:none;z-index:0}
.close{display:flex;align-items:center;gap:24px;margin-top:28px;page-break-inside:avoid;border-top:1px solid #cbd5e1;padding-top:14px}
.close .who{font-size:11px;line-height:1.5}.ref{margin-top:10px;font-size:9px;color:#64748b}
</style></head><body><!--email_off--><div class="Section1">${pageSeal}
<div class="brand"><img src="${esc(logoSrc)}" alt="Viorp" height="48"><div class="co"><b>${esc(s.company_name)}</b>${contacts.map(c => `<br>${esc(c)}`).join('')}${s.branches.map(b => `<br>${esc(b)}`).join('')}</div></div>
<h2 style="margin:0 0 4px">Account statement</h2>
<div class="meta"><div><b>Account holder</b>${esc(st.holder?.name)}${st.holder?.address ? `<br>${esc(st.holder.address)}` : ''}${st.holder?.email ? `<br>${esc(st.holder.email)}` : ''}${st.holder?.username ? `<br>@${esc(st.holder.username)}` : ''}</div>
<div><b>Period</b>${esc(st.period_start)} to ${esc(st.period_end)}<br><b>Type</b>${esc(FILTER_LABEL[st.filter] ?? st.filter)}</div>
<div><b>Statement ID</b>${esc(st.statement_code)}<br><b>Issued</b>${esc(new Date(st.created_at).toUTCString())}</div></div>
<table class="lines"><thead><tr><th>Date (UTC)</th><th>Description</th><th>Ref</th><th class="n">Credit (USD)</th><th class="n">Debit (USD)</th></tr></thead><tbody>${lines || '<tr><td colspan="5">No transactions in this period.</td></tr>'}</tbody></table>
<table class="totals">${st.totals?.opening_balance != null ? `<tr><td>Opening balance (${esc(st.period_start)})</td><td class="n">${pew(st.totals.opening_balance)}</td></tr>` : ''}<tr><td>Total credits</td><td class="n">${pew(st.totals?.credit)}</td></tr><tr><td>Total debits</td><td class="n">${pew(st.totals?.debit)}</td></tr><tr><td><b>Net (USD)</b></td><td class="n"><b>${pew(st.totals?.net)}</b></td></tr>${st.totals?.closing_balance != null ? `<tr><td><b>Closing balance (${esc(st.period_end)})</b></td><td class="n"><b>${pew(st.totals.closing_balance)}</b></td></tr>` : ''}</table>
<div class="close">${seal(130)}<div class="who"><b>${signer}</b><br>${position}<br>For and on behalf of ${esc(s.company_name)}${contacts.map(c => `<br>${esc(c)}`).join('')}</div></div>
<div class="ref">Statement ID ${esc(st.statement_code)} · Verify at ${esc(origin)}/wallet?tab=statement</div>
</div><!--/email_off-->${opts.print ? '<script>window.onload=()=>window.print()</script>' : ''}</body></html>`

  return html
}

const tokenSecret = () => process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.NUXT_SESSION_PASSWORD || 'viorp-statement'

/** Short-lived link token so a system browser (native app) can download without the app's session. */
export function signStatementDownload(userId: string, id: string, ttlMs = 5 * 60_000): string {
  const body = `${userId}.${id}.${Date.now() + ttlMs}`
  return `${Buffer.from(body).toString('base64url')}.${createHmac('sha256', tokenSecret()).update(body).digest('base64url')}`
}

/** The user id the token was issued to, or null when invalid, expired or for another statement. */
export function verifyStatementDownload(token: string, id: string): string | null {
  const [b64, sig] = token.split('.')
  if (!b64 || !sig) return null
  const body = Buffer.from(b64, 'base64url').toString()
  const expected = createHmac('sha256', tokenSecret()).update(body).digest()
  const given = Buffer.from(sig, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  const [userId, tokenId, exp] = body.split('.')
  if (tokenId !== id || !userId || Number(exp) < Date.now()) return null
  return userId
}
