/** Compares dotted numeric versions ("1.0.47664124507" vs "1.0.0"); suffixes like "-staging" are ignored. */
export const compareVersions = (a: string, b: string): number => {
  const parse = (v: string) => String(v || '0').split(/[-+]/)[0]!.split('.').map(n => Number.parseInt(n, 10) || 0)
  const x = parse(a)
  const y = parse(b)
  for (let i = 0; i < Math.max(x.length, y.length, 3); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return d > 0 ? 1 : -1
  }
  return 0
}
