#!/usr/bin/env node
// Wraps static template text and placeholder/title/aria-label/alt attributes in $t('ui.<slug>_<hash>', 'English')
// and adds the English strings to locales/en.json. Idempotent: already-wrapped text is an interpolation, not TEXT.
// Usage: node scripts/i18n-wrap.mjs <file.vue>...   then: node scripts/translate-locales.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { parse } from '@vue/compiler-sfc'

const ATTRS = new Set(['placeholder', 'title', 'aria-label', 'alt', 'label', 'confirm-text', 'cancel-text', 'empty-text'])
const SKIP_TAGS = new Set(['script', 'style', 'code', 'pre', 'Icon', 'svg', 'path'])
const enFile = new URL('../locales/en.json', import.meta.url)
const en = JSON.parse(readFileSync(enFile, 'utf8'))
en.ui ??= {}

const keyFor = (text) => {
  const slug = text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32) || 'text'
  const key = `${slug}_${createHash('sha1').update(text).digest('hex').slice(0, 4)}`
  en.ui[key] = text
  return `ui.${key}`
}
const esc = s => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
const translatable = s => /\p{L}{2,}/u.test(s) && !/^(https?:|\/|#|[\w.-]+@[\w.-]+$)/.test(s) && !/[{}<>]/.test(s)

let total = 0
for (const file of process.argv.slice(2)) {
  const src = readFileSync(file, 'utf8')
  const { descriptor } = parse(src, { filename: file })
  const tpl = descriptor.template
  if (!tpl?.ast) continue
  const edits = []
  const walk = (node, skip) => {
    if (node.type === 1) {
      const pre = node.props?.some(p => p.type === 7 && p.name === 'pre')
      const s = skip || pre || SKIP_TAGS.has(node.tag)
      if (!s) {
        for (const p of node.props ?? []) {
          if (p.type !== 6 || !ATTRS.has(p.name) || !p.value) continue
          const text = p.value.content.replace(/\s+/g, ' ').trim()
          if (!translatable(text) || text.includes('"')) continue
          edits.push({ start: p.loc.start.offset, end: p.loc.end.offset, text: `:${p.name}="$t('${keyFor(text)}', '${esc(text)}')"` })
        }
      }
      for (const c of node.children ?? []) walk(c, s)
      return
    }
    if (node.type === 2 && !skip) {
      const raw = node.loc.source
      const text = node.content.replace(/\s+/g, ' ').trim()
      if (!translatable(text)) return
      const lead = raw.match(/^\s*/)[0]
      const trail = raw.match(/\s*$/)[0]
      const replacement = `${lead}{{ $t('${keyFor(text)}', '${esc(text)}') }}${trail}`
      edits.push({ start: node.loc.start.offset, end: node.loc.end.offset, text: replacement })
      return
    }
    for (const c of node.children ?? []) walk(c, skip)
  }
  for (const c of tpl.ast.children) walk(c, false)
  if (!edits.length) continue
  // AST offsets are relative to the SFC source in Vue >= 3.4; sanity check before writing.
  for (const e of edits) {
    const seg = src.slice(e.start, e.end)
    if (!seg.trim()) throw new Error(`${file}: bad offset at ${e.start}`)
  }
  let out = src
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end)
  writeFileSync(file, out)
  total += edits.length
  console.log(`${file}: ${edits.length}`)
}
const sorted = Object.fromEntries(Object.entries(en.ui).sort(([a], [b]) => a.localeCompare(b)))
en.ui = sorted
writeFileSync(enFile, JSON.stringify(en, null, 2) + '\n')
console.log(`total ${total}, ui keys ${Object.keys(sorted).length}`)
