import { describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'

vi.stubGlobal('useRuntimeConfig', () => ({ public: { siteUrl: 'https://viorp.com' } }))
vi.mock('~/server/utils/supabase-admin', () => ({ getServiceClient: () => ({}) }))
vi.mock('~/server/utils/staff', () => ({ loadStaff: async () => null }))
vi.mock('~/server/utils/wallet-statements', () => ({ getStatementSettings: async () => ({}) }))
vi.mock('~/server/utils/wallet', () => ({ getFeeSettings: async () => ({}) }))

const dataUri = async (color: { r: number, g: number, b: number }) =>
  `data:image/png;base64,${(await sharp({ create: { width: 200, height: 200, channels: 4, background: { ...color, alpha: 1 } } }).png().toBuffer()).toString('base64')}`

describe('renderStatementDocx', () => {
  it('builds a docx with logo, stamp/signature images, balances and every row', async () => {
    const { renderStatementDocx } = await import('~/server/utils/statement-docx')
    const rows = Array.from({ length: 60 }, (_, i) => ({ date: new Date(2026, 0, 1 + i).toISOString(), description: `Gift ${i}`, counterpart: 'Adébáyọ̀', credit: i % 2 ? 10 : 0, debit: i % 2 ? 0 : 4, reference: `R${i}` }))
    const buf = await renderStatementDocx({
      rate: 1,
      s: { company_name: 'Viorp', logo_url: null, stamp_url: await dataUri({ r: 30, g: 60, b: 200 }), signature_url: await dataUri({ r: 10, g: 10, b: 120 }), hq_address: 'Lagos', hq_phone: '1', hq_email: 'a@b.c', hq_contact: null, branches: [], signatory_name: 'GIFT E. O', signatory_position: 'CFO' } as never,
      st: { user_id: 'u', statement_code: 'TESTCODE', filter: 'all', period_start: '2026-01-01', period_end: '2026-03-01', created_at: new Date().toISOString(), holder: { name: 'Paul', username: 'paul' }, totals: { opening_balance: 5, credit: 300, debit: 120, net: 180, closing_balance: 185 }, issued_by: {}, rows }
    })
    expect(buf.subarray(0, 2).toString()).toBe('PK')
    const JSZip = (await import('jszip')).default
    const zip = await JSZip.loadAsync(buf)
    const media = Object.keys(zip.files).filter(f => f.startsWith('word/media/'))
    expect(media.length).toBeGreaterThanOrEqual(3) // logo, seal, faded page seal
    const xml = await zip.file('word/document.xml')!.async('string')
    for (const t of ['Account statement', 'Opening balance (2026-01-01)', 'Closing balance (2026-03-01)', '185.00', 'Gift 59', 'GIFT E. O', 'Adébáyọ̀']) expect(xml).toContain(t)
    const header = await zip.file('word/header1.xml')!.async('string')
    expect(header).toContain('behindDoc="1"')
  }, 30_000)
})
