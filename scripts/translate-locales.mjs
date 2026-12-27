#!/usr/bin/env node
// Fills locales/<code>.json from locales/en.json for every app language (shared/locales.ts).
// Free: uses the public Google Translate web endpoint (no key). Set LIBRETRANSLATE_URL to use a
// LibreTranslate server instead. Existing translations are kept unless --all is passed.
// {placeholders} must survive translation, otherwise the English string is kept for that key.
// --since <old-en.json>: also re-translate keys whose English text changed since that file.
// Usage: node scripts/translate-locales.mjs [--all] [--since old-en.json] [codes...]
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const all = process.argv.includes('--all')
const sinceAt = process.argv.indexOf('--since')
const sinceFile = sinceAt > 0 ? process.argv[sinceAt + 1] : null
const only = process.argv.slice(2).filter((a, i) => !a.startsWith('--') && a !== sinceFile)
const codes = [...readFileSync(new URL('shared/locales.ts', root), 'utf8').matchAll(/code: '([^']+)'/g)].map(m => m[1]).filter(c => c !== 'en')

const flatten = (tree, prefix = '', out = {}) => {
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (typeof v === 'string') out[key] = v
    else flatten(v, key, out)
  }
  return out
}
const nest = (flat) => {
  const out = {}
  for (const [key, value] of Object.entries(flat)) {
    const parts = key.split('.')
    let node = out
    for (const p of parts.slice(0, -1)) node = node[p] ??= {}
    node[parts.at(-1)] = value
  }
  return out
}
const placeholders = s => (s.match(/\{\w+\}/g) ?? []).sort().join('|')
// Short UI words translate badly alone ("Feed" becomes "feed an animal"); give them context.
const CONTEXT = { 'navigation.feed': 'News feed' }
// Translators rewrite {name} and brand words; send neutral tokens and put them back afterwards.
const BRANDS = /\{\w+\}|\b(?:Viorp|PEW|PALs?|Veeps?|KYC|P2P|USDT|TRC20|BTC|IBAN|GIF|PDF|MB|ID|Pewgift)\b/g
const protect = s => { const vars = s.match(BRANDS) ?? []; return { text: vars.reduce((t, v, i) => t.replace(v, `__${i}__`), s), vars } }
// Values that are only brand words/units stay as they are.
const KEEP = /^[\s\d$%/().·:,+-]*(?:(?:Viorp|PEW|PALs?|Veep|KYC|P2P|GIF|PDF|MB|5MB|Aa)[\s\d$%/().·:,+-]*)*$/
const restore = (s, vars) => vars.reduce((t, v, i) => t.replace(new RegExp(`__\\s*${i}\\s*__`), v), s)
const gtxCode = c => (c === 'he' ? 'iw' : c)

async function translate(text, target) {
  if (process.env.LIBRETRANSLATE_URL) {
    const r = await fetch(`${process.env.LIBRETRANSLATE_URL}/translate`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ q: text, source: 'en', target: target.split('-')[0], format: 'text' })
    })
    return (await r.json()).translatedText
  }
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${gtxCode(target)}&dt=t&q=${encodeURIComponent(text)}`
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(url)
    if (r.ok) return (await r.json())[0].map(seg => seg[0]).join('')
    await new Promise(res => setTimeout(res, 1500 * (attempt + 1)))
  }
  throw new Error(`translate failed for ${target}`)
}

// One request carries many strings (one per line); if the line count comes back different, fall back to one by one.
async function translateMany(items, code) {
  const out = new Map()
  const single = async ({ key, text, vars }) => {
    try { out.set(key, restore((await translate(text, code)).trim(), vars)) } catch (e) { console.warn(code, key, e.message) }
  }
  for (let i = 0; i < items.length; i += 40) {
    const chunk = items.slice(i, i + 40)
    try {
      const lines = (await translate(chunk.map(c => c.text.replace(/\n/g, ' ')).join('\n'), code)).split('\n')
      if (lines.length !== chunk.length) throw new Error('line mismatch')
      chunk.forEach((c, j) => out.set(c.key, restore(lines[j].trim(), c.vars)))
    } catch {
      for (const c of chunk) await single(c)
    }
  }
  return out
}

const valid = (t, en, vars) => t && placeholders(t) === placeholders(en) && !/__\s*\d+\s*__/.test(t) && vars.every(v => t.includes(v))

const source = flatten(JSON.parse(readFileSync(new URL('locales/en.json', root), 'utf8')))
const previous = sinceFile && existsSync(sinceFile) ? flatten(JSON.parse(readFileSync(sinceFile, 'utf8'))) : {}
const changed = new Set(Object.keys(source).filter(k => k in previous && previous[k] !== source[k]))
if (sinceFile) console.log(`English changed for ${changed.size} key(s)`)
const run = async (code) => {
  const file = new URL(`locales/${code}.json`, root)
  const existing = existsSync(file) && !all ? flatten(JSON.parse(readFileSync(file, 'utf8'))) : {}
  const result = {}
  const todo = []
  for (const [key, en] of Object.entries(source)) {
    if (existing[key] && !changed.has(key) && (existing[key] !== en || !/[a-z]/i.test(en))) { result[key] = existing[key]; continue }
    result[key] = en
    if (KEEP.test(en)) continue
    const { text, vars } = protect(CONTEXT[key] ?? en)
    todo.push({ key, en, text, vars })
  }
  const done = await translateMany(todo, code)
  let fresh = 0
  for (const item of todo) {
    const t = done.get(item.key)
    if (valid(t, item.en, item.vars)) { result[item.key] = t; fresh++ }
  }
  writeFileSync(file, JSON.stringify(nest(result), null, 2) + '\n')
  console.log(`${code}: ${fresh}/${todo.length} translated`)
}
const list = only.length ? only : codes
for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map(run))
