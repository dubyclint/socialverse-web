#!/usr/bin/env node
// Fills locales/<code>.json from locales/en.json for every app language (shared/locales.ts).
// Free: uses the public Google Translate web endpoint (no key). Set LIBRETRANSLATE_URL to use a
// LibreTranslate server instead. Existing translations are kept unless --all is passed.
// {placeholders} must survive translation, otherwise the English string is kept for that key.
// Usage: node scripts/translate-locales.mjs [--all] [codes...]
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const all = process.argv.includes('--all')
const only = process.argv.slice(2).filter(a => !a.startsWith('--'))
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
// Translators rewrite {name}; send neutral tokens and put the placeholders back afterwards.
const protect = s => { const vars = s.match(/\{\w+\}/g) ?? []; return { text: vars.reduce((t, v, i) => t.replace(v, `__${i}__`), s), vars } }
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

const source = flatten(JSON.parse(readFileSync(new URL('locales/en.json', root), 'utf8')))
for (const code of only.length ? only : codes) {
  const file = new URL(`locales/${code}.json`, root)
  const existing = existsSync(file) && !all ? flatten(JSON.parse(readFileSync(file, 'utf8'))) : {}
  const result = {}
  let fresh = 0
  for (const [key, en] of Object.entries(source)) {
    if (existing[key] && (existing[key] !== en || !/[a-z]/i.test(en))) { result[key] = existing[key]; continue }
    let out = en
    try {
      const { text, vars } = protect(CONTEXT[key] ?? en)
      const t = restore((await translate(text, code)).trim(), vars)
      if (t && placeholders(t) === placeholders(en)) out = t
    } catch (e) { console.warn(code, key, e.message) }
    result[key] = out
    fresh++
  }
  writeFileSync(file, JSON.stringify(nest(result), null, 2) + '\n')
  console.log(`${code}: ${fresh} translated`)
}
