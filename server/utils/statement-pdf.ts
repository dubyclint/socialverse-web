import PDFDocument from 'pdfkit'
import sharp from 'sharp'
import { mediaCdnBase, supabaseStorageBase } from '~/server/utils/media-cdn'
import { removePaperBackground } from '~/server/utils/transparent-image'
import { BUNDLED_LOGO, FILTER_LABEL, usdFmt, type StatementDoc } from '~/server/utils/statement-document'

const A4 = { w: 595.28, h: 841.89, m: 40 }
const COLS = [
  { key: 'date', label: 'Date (UTC)', w: 82 },
  { key: 'desc', label: 'Description', w: 205 },
  { key: 'ref', label: 'Ref', w: 88 },
  { key: 'credit', label: 'Credit (USD)', w: 70, right: true },
  { key: 'debit', label: 'Debit (USD)', w: 70, right: true }
] as const

/** Any image URL (or data URI) as PNG bytes; null when missing or unreadable, so the PDF still renders. */
export async function png(src: string | null | undefined, origin: string, clearPaper = false): Promise<Buffer | null> {
  if (!src) return null
  try {
    let input: Buffer
    if (src.startsWith('data:')) input = Buffer.from(src.slice(src.indexOf(',') + 1), 'base64')
    else {
      // Only our own site paths and Supabase Storage / media CDN objects: no arbitrary server-side fetches.
      const storage = supabaseStorageBase()
      const cdn = mediaCdnBase()
      const url = src.startsWith('/') && !src.startsWith('//') ? `${origin}${src}` : ((storage && src.startsWith(storage)) || (cdn && src.startsWith(cdn)) ? src : '')
      if (!url) return null
      const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) })
      if (!res.ok) return null
      input = Buffer.from(await res.arrayBuffer())
    }
    // Stamps/signatures photographed on paper (opaque JPG): make the paper transparent, as the HTML's multiply blend does.
    const out = clearPaper && (await sharp(input).stats()).isOpaque ? await removePaperBackground(input) : await sharp(input, { density: 300 }).png().toBuffer()
    // 700px is sharp at the 170pt page seal and keeps the PDF small.
    return await sharp(out).resize({ width: 700, height: 700, fit: 'inside', withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer()
  } catch { return null }
}

/**
 * The statement as a real PDF file, laid out like the HTML/Word document: page 1 has
 * holder and Viorp details, the transaction table continues page after page (header
 * repeated), the signed stamp is centred on every page, and the last page closes with
 * the signed stamp beside the signing staff's details.
 */
export async function renderStatementPdf({ st, s, rate }: StatementDoc): Promise<Buffer> {
  const origin = useRuntimeConfig().public.siteUrl || 'https://viorp.com'
  const logoSrc = !s.logo_url || /^\/(logo\.svg|viorp-logo\.png)$/.test(s.logo_url) ? BUNDLED_LOGO : s.logo_url
  const [logo, stamp, sig] = await Promise.all([
    png(logoSrc, origin), png(st.issued_by?.stamp_url || s.stamp_url, origin, true), png(st.issued_by?.signature_url || s.signature_url, origin, true)
  ])
  const usd = (n: unknown) => usdFmt(Number(n ?? 0) * rate)
  const contacts = [s.hq_address, s.hq_phone && `Tel: ${s.hq_phone}`, s.hq_email, s.hq_contact].filter(Boolean) as string[]

  const doc = new PDFDocument({ size: 'A4', margin: A4.m, bufferPages: false, info: { Title: `Viorp statement ${st.statement_code}`, Author: s.company_name || 'Viorp' } })
  // Unicode font (DejaVu Sans) so names with accents and non-Latin letters print correctly; Helvetica only as fallback.
  const F = { r: 'Helvetica', b: 'Helvetica-Bold' }
  const fonts = useStorage('assets:server')
  const [regular, bold] = await Promise.all([fonts.getItemRaw('fonts/DejaVuSans.ttf'), fonts.getItemRaw('fonts/DejaVuSans-Bold.ttf')]).catch(() => [null, null])
  if (regular && bold) {
    doc.registerFont('Body', Buffer.from(regular as Uint8Array)); doc.registerFont('Body-Bold', Buffer.from(bold as Uint8Array))
    F.r = 'Body'; F.b = 'Body-Bold'
  }
  // Embed each image once; pdfkit only de-duplicates path strings, so a Buffer drawn on every page would be stored per page.
  const embed = (b: Buffer | null) => (b ? (doc as unknown as { openImage: (src: Buffer) => Buffer }).openImage(b) : null)
  const [logoImg, stampImg, sigImg] = [embed(logo), embed(stamp), embed(sig)]
  const chunks: Buffer[] = []
  doc.on('data', (c: Buffer) => chunks.push(c))
  const done = new Promise<Buffer>(resolve => doc.on('end', () => resolve(Buffer.concat(chunks))))

  // Signed stamp: signature centred inside the stamp.
  const seal = (cx: number, cy: number, size: number) => {
    if (stampImg) doc.image(stampImg, cx - size / 2, cy - size / 2, { fit: [size, size], align: 'center', valign: 'center' })
    if (sigImg) doc.image(sigImg, cx - size * 0.35, cy - size * 0.2, { fit: [size * 0.7, size * 0.4], align: 'center', valign: 'center' })
  }
  const pageSeal = () => {
    if (!stamp && !sig) return
    doc.save().opacity(0.35); seal(A4.w / 2, A4.h / 2, 170); doc.restore()
  }
  doc.on('pageAdded', pageSeal)
  pageSeal()

  const left = A4.m
  const right = A4.w - A4.m
  const bottom = A4.h - A4.m
  const text = (str: string, x: number, y: number, o: PDFKit.Mixins.TextOptions = {}) => doc.text(str, x, y, { lineBreak: true, ...o })

  // Header: logo and Viorp details.
  let y = A4.m
  if (logoImg) doc.image(logoImg, left, y, { height: 48 })
  doc.font(F.b).fontSize(11).fillColor('#0f172a')
  text(s.company_name || 'Viorp', left + 200, y, { width: right - left - 200, align: 'right' })
  doc.font(F.r).fontSize(9).fillColor('#334155')
  for (const line of [...contacts, ...(s.branches ?? [])]) text(line, left + 200, doc.y, { width: right - left - 200, align: 'right' })
  y = Math.max(doc.y, A4.m + 52) + 8
  doc.moveTo(left, y).lineTo(right, y).lineWidth(1.5).strokeColor('#7c3aed').stroke()
  y += 10
  doc.font(F.b).fontSize(16).fillColor('#0f172a')
  text('Account statement', left, y)
  y = doc.y + 6

  // Holder / period / statement meta in three columns.
  const colW = (right - left) / 3
  const meta: [string, string[]][] = [
    ['Account holder', [st.holder?.name, st.holder?.address, st.holder?.email, st.holder?.username && `@${st.holder.username}`].filter(Boolean) as string[]],
    ['Period', [`${st.period_start} to ${st.period_end}`, `Type: ${FILTER_LABEL[st.filter] ?? st.filter}`]],
    ['Statement ID', [st.statement_code, `Issued: ${new Date(st.created_at).toUTCString()}`]]
  ]
  let metaBottom = y
  meta.forEach(([label, lines], i) => {
    const x = left + i * colW
    doc.font(F.b).fontSize(9).fillColor('#0f172a')
    text(label, x, y, { width: colW - 10 })
    doc.font(F.r).fontSize(9).fillColor('#334155')
    for (const l of lines) text(l, x, doc.y, { width: colW - 10 })
    metaBottom = Math.max(metaBottom, doc.y)
  })
  y = metaBottom + 12

  // Transaction table, continuing across pages with the header repeated.
  const header = () => {
    doc.rect(left, y, right - left, 18).fill('#ede9fe')
    doc.font(F.b).fontSize(8.5).fillColor('#0f172a')
    let x = left
    for (const c of COLS) { text(c.label, x + 4, y + 5, { width: c.w - 8, align: 'right' in c ? 'right' : 'left' }); x += c.w }
    y += 20
  }
  header()
  doc.font(F.r).fontSize(8.5)
  const rows = st.rows.length
    ? st.rows.map(r => ({
        date: new Date(r.date).toISOString().slice(0, 16).replace('T', ' '),
        desc: r.counterpart ? `${r.description} · ${r.counterpart}` : r.description,
        ref: r.reference ?? '',
        credit: r.credit ? usd(r.credit) : '',
        debit: r.debit ? usd(r.debit) : ''
      }))
    : [{ date: '', desc: 'No transactions in this period.', ref: '', credit: '', debit: '' }]
  for (const r of rows) {
    doc.font(F.r).fontSize(8.5)
    const h = Math.max(...COLS.map(c => doc.heightOfString(r[c.key] || ' ', { width: c.w - 8 }))) + 8
    if (y + h > bottom) { doc.addPage(); y = A4.m; header(); doc.font(F.r).fontSize(8.5) }
    let x = left
    doc.fillColor('#0f172a')
    for (const c of COLS) { text(r[c.key], x + 4, y + 4, { width: c.w - 8, align: 'right' in c ? 'right' : 'left' }); x += c.w }
    y += h
    doc.moveTo(left, y).lineTo(right, y).lineWidth(0.5).strokeColor('#e2e8f0').stroke()
  }

  // Totals.
  const totals: [string, string, boolean][] = [
    ...(st.totals?.opening_balance != null ? [[`Opening balance (${st.period_start})`, usd(st.totals.opening_balance), false] as [string, string, boolean]] : []),
    ['Total credits', usd(st.totals?.credit), false], ['Total debits', usd(st.totals?.debit), false], ['Net (USD)', usd(st.totals?.net), true],
    ...(st.totals?.closing_balance != null ? [[`Closing balance (${st.period_end})`, usd(st.totals.closing_balance), true] as [string, string, boolean]] : [])
  ]
  if (y + totals.length * 16 + 22 > bottom) { doc.addPage(); y = A4.m }
  y += 10
  const tx = right - 220
  for (const [label, val, bold] of totals) {
    doc.font(bold ? F.b : F.r).fontSize(9.5).fillColor('#0f172a')
    text(label, tx - 60, y, { width: 180 })
    text(val, tx + 120, y, { width: 100, align: 'right' })
    y += 16
  }

  // Closing block: signed stamp beside the signing staff and Viorp details.
  const who = [s.signatory_name, s.signatory_position].map((v, i) => (i === 0 ? st.issued_by?.name : st.issued_by?.position) || v).filter(Boolean) as string[]
  const closeLines = [...who, `For and on behalf of ${s.company_name || 'Viorp'}`, ...contacts]
  const closeH = Math.max(140, closeLines.length * 13 + 10)
  if (y + closeH + 40 > bottom) { doc.addPage(); y = A4.m }
  y += 16
  if (stamp || sig) seal(left + 65, y + 65, 130)
  doc.fillColor('#0f172a')
  closeLines.forEach((l, i) => {
    doc.font(i === 0 ? F.b : F.r).fontSize(9.5)
    text(l, left + 150, i === 0 ? y + 20 : doc.y, { width: right - left - 150 })
  })
  y += closeH
  doc.font(F.r).fontSize(8).fillColor('#64748b')
  text(`Statement ID ${st.statement_code} · Verify at ${origin}/wallet?tab=statement`, left, y, { width: right - left, align: 'center' })

  doc.end()
  return done
}
