import { describe, expect, it } from 'vitest'
import { compareVersions } from '~/utils/semver'

describe('compareVersions', () => {
  it('orders OTA run-id versions above the native version', () => {
    expect(compareVersions('1.0.47664124507', '1.0.0')).toBe(1)
    expect(compareVersions('1.0.47664124507', '1.0.47664124508')).toBe(-1)
  })
  it('ignores prerelease suffixes and missing parts', () => {
    expect(compareVersions('1.0.0-staging', '1.0.0')).toBe(0)
    expect(compareVersions('1.1', '1.0.9')).toBe(1)
    expect(compareVersions('', '0.0.0')).toBe(0)
  })
})
