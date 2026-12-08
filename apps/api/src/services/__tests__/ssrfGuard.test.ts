import { describe, expect, it } from 'vitest'
import { isPrivateIp, validateOutboundUrl } from '@/services/ssrfGuard.js'

describe('ssrfGuard', () => {
  it('detects private IPv4 and IPv6 ranges', () => {
    expect(isPrivateIp('127.0.0.1')).toBe(true)
    expect(isPrivateIp('10.0.0.5')).toBe(true)
    expect(isPrivateIp('172.16.4.2')).toBe(true)
    expect(isPrivateIp('192.168.1.10')).toBe(true)
    expect(isPrivateIp('169.254.169.254')).toBe(true)
    expect(isPrivateIp('::1')).toBe(true)
    expect(isPrivateIp('8.8.8.8')).toBe(false)
  })

  it('blocks non-http protocols and internal hostnames', async () => {
    const fileRes = await validateOutboundUrl('file:///etc/passwd')
    expect(fileRes.safe).toBe(false)

    const metaRes = await validateOutboundUrl('http://169.254.169.254/latest/meta-data')
    expect(metaRes.safe).toBe(false)

    const internalRes = await validateOutboundUrl('http://postgres.internal:5432')
    expect(internalRes.safe).toBe(false)
  })
})
