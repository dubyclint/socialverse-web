import sharp from 'sharp'
import {
  AlignmentType, BorderStyle, Document, Footer, Header, HorizontalPositionRelativeFrom, ImageRun, Packer, Paragraph,
  ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalPositionRelativeFrom, WidthType
} from 'docx'
import { BUNDLED_LOGO, FILTER_LABEL, usdFmt, type StatementDoc } from '~/server/utils/statement-document'
import { png } from '~/server/utils/statement-pdf'

const PURPLE = '6D28D9'
const INK = '0F172A'
const MUTED = '475569'
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE }

/** Signature centred on the stamp, flattened into one transparent PNG (Word has no blend modes). */
async function signedSeal(stamp: Buffer | null, sig: Buffer | null, size = 600): Promise<Buffer | null> {
  if (!stamp && !sig) return null
  const layers: sharp.OverlayOptions[] = []
  if (stamp) layers.push({ input: await sharp(stamp).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(), gravity: 'center' })
  if (sig) layers.push({ input: await sharp(sig).resize(Math.round(size * 0.7), Math.round(size * 0.4), { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(), gravity: 'center' })
  return await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(layers).png().toBuffer()
}

/** Same image at 35% opacity for the page watermark. */
const faded = (img: Buffer) => sharp(img)
  .ensureAlpha()
  .composite([{ input: Buffer.from([255, 255, 255, 89]), raw: { width: 1, height: 1, channels: 4 }, tile: true, blend: 'dest-in' }])
  .png().toBuffer()

const scaled = async (img: Buffer, maxW: number, maxH: number) => {
  const { width = maxW, height = maxH } = await sharp(img).metadata()
  const k = Math.min(maxW / width, maxH / height)
  return { width: Math.round(width * k), height: Math.round(height * k) }
}

const run = (text: string, o: { bold?: boolean, size?: number, color?: string } = {}) =>
  new TextRun({ text, bold: o.bold, size: (o.size ?? 9) * 2, color: o.color ?? INK, font: 'Arial' })
const para = (text: string, o: { bold?: boolean, size?: number, color?: string, align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) =>
  new Paragraph({ alignment: o.align, spacing: { after: 20 }, children: [run(text, o)] })
const cell = (children: Paragraph[], o: { width?: number, fill?: string } = {}) => new TableCell({
  children,
  width: o.width ? { size: o.width, type: WidthType.PERCENTAGE } : undefined,
  shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
  margins: { top: 60, bottom: 60, left: 80, right: 80 }
})

/**
 * The statement as a real Word document (.docx) with the logo, stamp and signature embedded,
 * so it opens with full branding in Word, Google Docs and phone viewers (an HTML .doc depends
 * on remote images and desktop-only Word features). Layout matches the PDF.
 */
export async function renderStatementDocx({ st, s, rate }: StatementDoc): Promise<Buffer> {
  const origin = useRuntimeConfig().public.siteUrl || 'https://viorp.com'
  const logoSrc = !s.logo_url || /^\/(logo\.svg|viorp-logo\.png)$/.test(s.logo_url) ? BUNDLED_LOGO : s.logo_url
  const [logo, stamp, sig] = await Promise.all([
    png(logoSrc, origin), png(st.issued_by?.stamp_url || s.stamp_url, origin, true), png(st.issued_by?.signature_url || s.signature_url, origin, true)
  ])
  const seal = await signedSeal(stamp, sig)
  const watermark = seal ? await faded(seal) : null
  const usd = (n: unknown) => usdFmt(Number(n ?? 0) * rate)
  const contacts = [s.hq_address, s.hq_phone && `Tel: ${s.hq_phone}`, s.hq_email, s.hq_contact].filter(Boolean) as string[]

  const brand = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...NO_BORDERS, bottom: { style: BorderStyle.SINGLE, size: 18, color: PURPLE } },
    rows: [new TableRow({
      children: [
        cell([new Paragraph({ children: logo ? [new ImageRun({ type: 'png', data: logo, transformation: await scaled(logo, 160, 64) })] : [run(s.company_name || 'Viorp', { bold: true, size: 16, color: PURPLE })] })], { width: 40 }),
        cell([
          para(s.company_name || 'Viorp', { bold: true, size: 13, color: PURPLE, align: AlignmentType.RIGHT }),
          ...[...contacts, ...(s.branches ?? [])].map(l => para(l, { size: 9, color: MUTED, align: AlignmentType.RIGHT }))
        ], { width: 60 })
      ]
    })]
  })

  const metaCol = (label: string, lines: string[]) => cell([para(label.toUpperCase(), { bold: true, size: 8, color: MUTED }), ...lines.map(l => para(l))], { width: 33 })
  const meta = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: [new TableRow({
      children: [
        metaCol('Account holder', [st.holder?.name, st.holder?.address, st.holder?.email, st.holder?.username && `@${st.holder.username}`].filter(Boolean) as string[]),
        metaCol('Period', [`${st.period_start} to ${st.period_end}`, `Type: ${FILTER_LABEL[st.filter] ?? st.filter}`]),
        metaCol('Statement ID', [st.statement_code, `Issued: ${new Date(st.created_at).toUTCString()}`])
      ]
    })]
  })

  const COLS: [string, number, boolean][] = [['Date (UTC)', 16], ['Description', 38], ['Ref', 16], ['Credit (USD)', 15, true], ['Debit (USD)', 15, true]].map(c => [c[0] as string, c[1] as number, Boolean(c[2])])
  const right = AlignmentType.RIGHT
  const rows = st.rows.map(r => [
    new Date(r.date).toISOString().slice(0, 16).replace('T', ' '),
    r.counterpart ? `${r.description} · ${r.counterpart}` : r.description,
    r.reference ?? '',
    r.credit ? usd(r.credit) : '',
    r.debit ? usd(r.debit) : ''
  ])
  const lines = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: { ...NO_BORDERS, insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' } },
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: COLS.map(([label, w, r]) => cell([para(label, { bold: true, size: 8.5, align: r ? right : undefined })], { width: w, fill: 'EDE9FE' })) }),
      ...(rows.length
        ? rows.map(r => new TableRow({ cantSplit: true, children: r.map((v, i) => cell([para(v, { size: 8.5, align: COLS[i]![2] ? right : undefined })], { width: COLS[i]![1] })) }))
        : [new TableRow({ children: [new TableCell({ columnSpan: 5, children: [para('No transactions in this period.')] })] })])
    ]
  })

  const totalsData: [string, string, boolean][] = [
    ...(st.totals?.opening_balance != null ? [[`Opening balance (${st.period_start})`, usd(st.totals.opening_balance), false] as [string, string, boolean]] : []),
    ['Total credits', usd(st.totals?.credit), false], ['Total debits', usd(st.totals?.debit), false], ['Net (USD)', usd(st.totals?.net), true],
    ...(st.totals?.closing_balance != null ? [[`Closing balance (${st.period_end})`, usd(st.totals.closing_balance), true] as [string, string, boolean]] : [])
  ]
  const totals = new Table({
    width: { size: 55, type: WidthType.PERCENTAGE },
    alignment: AlignmentType.RIGHT,
    borders: NO_BORDERS,
    rows: totalsData.map(([label, v, bold]) => new TableRow({ children: [cell([para(label, { bold, size: 9.5 })], { width: 65 }), cell([para(v, { bold, size: 9.5, align: right })], { width: 35 })] }))
  })

  const who = [st.issued_by?.name || s.signatory_name, st.issued_by?.position || s.signatory_position].filter(Boolean) as string[]
  const closing = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...NO_BORDERS, top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' } },
    rows: [new TableRow({
      cantSplit: true,
      children: [
        cell([new Paragraph({ children: seal ? [new ImageRun({ type: 'png', data: seal, transformation: { width: 130, height: 130 } })] : [] })], { width: 30 }),
        cell([...who.map((l, i) => para(l, { bold: i === 0, size: 10 })), para(`For and on behalf of ${s.company_name || 'Viorp'}`, { size: 10 }), ...contacts.map(c => para(c, { size: 9, color: MUTED }))], { width: 70 })
      ]
    })]
  })

  // Signed stamp centred on every page, behind the text (page header anchor).
  const header = new Header({
    children: [new Paragraph({
      children: watermark
        ? [new ImageRun({
            type: 'png', data: watermark, transformation: { width: 227, height: 227 },
            floating: {
              horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, align: 'center' as never },
              verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, align: 'center' as never },
              behindDocument: true, allowOverlap: true
            }
          })]
        : []
    })]
  })

  const doc = new Document({
    creator: s.company_name || 'Viorp',
    title: `Viorp statement ${st.statement_code}`,
    styles: { default: { document: { run: { font: 'Arial', size: 18, color: INK } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 800, bottom: 800, left: 800, right: 800, header: 400, footer: 400 } } },
      headers: { default: header },
      footers: { default: new Footer({ children: [para(`Statement ID ${st.statement_code} · Verify at ${origin}/wallet?tab=statement`, { size: 8, color: '64748B', align: AlignmentType.CENTER })] }) },
      children: [
        brand,
        new Paragraph({ spacing: { before: 200, after: 120 }, children: [run('Account statement', { bold: true, size: 16 })] }),
        meta,
        new Paragraph({ spacing: { after: 120 }, children: [] }),
        lines,
        new Paragraph({ spacing: { after: 120 }, children: [] }),
        totals,
        new Paragraph({ spacing: { after: 280 }, children: [] }),
        closing
      ]
    }]
  })
  return await Packer.toBuffer(doc)
}
