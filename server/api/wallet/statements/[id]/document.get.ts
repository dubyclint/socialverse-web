import { createError, getQuery, setHeader } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { loadStaff } from '~/server/utils/staff'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { getStatementSettings } from '~/server/utils/wallet-statements'

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const pew = (n: unknown) => Number(n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const FILTER_LABEL: Record<string, string> = {
  all: 'All transactions', gifts: 'All gifts', gifts_profile: 'Gifts from profile', gifts_post: 'Gifts from posts', gifts_veep: 'Gifts from Veeps',
  gifts_chat: 'Gifts from chats', gifts_stream: 'Gifts from live streams', deposits: 'Deposits', withdrawals: 'Withdrawals'
}

/**
 * Branded statement document. `format=word` downloads a Word-compatible .doc;
 * otherwise printable HTML (the app opens it and the user saves as PDF). The
 * header (logo, HQ/branches) and footer (signature + stamp) repeat on every
 * printed page via table thead/tfoot; signatory name/position close the last page.
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')!
  const { data } = await getServiceClient().from('wallet_statements' as never).select('*').eq('id', id).maybeSingle()
  const st = data as {
    user_id: string, statement_code: string, filter: string, period_start: string, period_end: string, created_at: string,
    holder: Record<string, string | null>, totals: Record<string, number>, issued_by: Record<string, string>,
    rows: { date: string, description: string, counterpart: string | null, credit: number, debit: number, reference: string }[]
  } | null
  if (!st) throw createError({ statusCode: 404, statusMessage: 'Statement not found' })
  if (st.user_id !== user.id && !(await loadStaff(user.id))?.permissions.includes('fees')) throw createError({ statusCode: 404, statusMessage: 'Statement not found' })

  const s = await getStatementSettings()
  const sig = st.issued_by?.signature_url || s.signature_url
  const stamp = st.issued_by?.stamp_url || s.stamp_url
  const origin = useRuntimeConfig().public.siteUrl || 'https://viorp.com'
  const abs = (u: string) => (u.startsWith('http') ? u : `${origin}${u}`)
  const lines = st.rows.map(r => `<tr><td>${esc(new Date(r.date).toISOString().slice(0, 16).replace('T', ' '))}</td><td>${esc(r.description)}${r.counterpart ? ` · ${esc(r.counterpart)}` : ''}</td><td>${esc(r.reference)}</td><td class="n">${r.credit ? pew(r.credit) : ''}</td><td class="n">${r.debit ? pew(r.debit) : ''}</td></tr>`).join('')
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Viorp statement ${esc(st.statement_code)}</title><style>
@page{size:A4;margin:14mm}body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;font-size:11px;margin:0}
table.page{width:100%;border-collapse:collapse}thead.h td,tfoot.f td{padding:0}
.brand{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #6d28d9;padding-bottom:8px;margin-bottom:10px}
.brand img{height:42px}.co{text-align:right;font-size:10px;color:#334155}.co b{font-size:13px;color:#6d28d9}
.meta{display:flex;justify-content:space-between;gap:16px;margin:8px 0 12px}.meta div{flex:1}.meta b{display:block;color:#475569;font-size:9px;text-transform:uppercase}
table.lines{width:100%;border-collapse:collapse}table.lines th{background:#ede9fe;text-align:left;padding:5px;font-size:10px}table.lines td{padding:4px 5px;border-bottom:1px solid #e2e8f0}.n{text-align:right;white-space:nowrap}
.foot{display:flex;justify-content:space-between;align-items:flex-end;border-top:1px solid #cbd5e1;margin-top:10px;padding-top:6px;font-size:9px;color:#64748b}
.foot img{height:46px;margin-left:8px}.totals{margin-top:12px;width:50%;margin-left:auto}.totals td{padding:3px 5px}.sign{margin-top:28px}
@media print{tfoot.f{display:table-footer-group}thead.h{display:table-header-group}}
</style></head><body><table class="page"><thead class="h"><tr><td>
<div class="brand"><img src="${esc(abs(s.logo_url))}" alt="Viorp"><div class="co"><b>${esc(s.company_name)}</b><br>${esc(s.hq_address)}<br>${esc(s.hq_contact)}${s.branches.map(b => `<br>${esc(b)}`).join('')}</div></div>
</td></tr></thead><tfoot class="f"><tr><td><div class="foot"><span>Statement ID ${esc(st.statement_code)} · Verify at ${esc(origin)}/wallet?tab=statement</span><span>${sig ? `<img src="${esc(abs(sig))}" alt="Signature">` : ''}${stamp ? `<img src="${esc(abs(stamp))}" alt="Stamp">` : ''}</span></div></td></tr></tfoot>
<tbody><tr><td>
<h2 style="margin:0 0 4px">Account statement</h2>
<div class="meta"><div><b>Account holder</b>${esc(st.holder?.name)}<br>${esc(st.holder?.address || '')}${st.holder?.username ? `<br>@${esc(st.holder.username)}` : ''}</div>
<div><b>Period</b>${esc(st.period_start)} to ${esc(st.period_end)}<br><b>Type</b>${esc(FILTER_LABEL[st.filter] ?? st.filter)}</div>
<div><b>Statement ID</b>${esc(st.statement_code)}<br><b>Issued</b>${esc(new Date(st.created_at).toUTCString())}</div></div>
<table class="lines"><thead><tr><th>Date (UTC)</th><th>Description</th><th>Ref</th><th class="n">Credit (PEW)</th><th class="n">Debit (PEW)</th></tr></thead><tbody>${lines || '<tr><td colspan="5">No transactions in this period.</td></tr>'}</tbody></table>
<table class="totals"><tr><td>Total credits</td><td class="n">${pew(st.totals?.credit)}</td></tr><tr><td>Total debits</td><td class="n">${pew(st.totals?.debit)}</td></tr><tr><td><b>Net</b></td><td class="n"><b>${pew(st.totals?.net)}</b></td></tr></table>
<div class="sign">${sig ? `<img src="${esc(abs(sig))}" alt="Signature" style="height:50px"><br>` : ''}<b>${esc(st.issued_by?.name || s.signatory_name)}</b><br>${esc(st.issued_by?.position || s.signatory_position)}<br>For and on behalf of ${esc(s.company_name)}</div>
</td></tr></tbody></table>${getQuery(event).print ? '<script>window.onload=()=>window.print()</script>' : ''}</body></html>`

  if (getQuery(event).format === 'word') {
    setHeader(event, 'Content-Type', 'application/msword; charset=utf-8')
    setHeader(event, 'Content-Disposition', `attachment; filename="viorp-statement-${st.statement_code}.doc"`)
  } else {
    setHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  }
  setHeader(event, 'Cache-Control', 'private, no-store')
  return html
})
