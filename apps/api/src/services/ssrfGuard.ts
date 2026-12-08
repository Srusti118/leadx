import dns from 'node:dns/promises'
import net from 'node:net'
import { env } from '@/lib/env.js'

const isPrivateIpv4 = (ip: string): boolean => {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part))) {
    return true
  }
  const [a, b] = parts as [number, number, number, number]

  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a >= 224) return true

  return false
}

const isPrivateIpv6 = (ip: string): boolean => {
  const normalized = ip.toLowerCase()
  if (normalized === '::1' || normalized === '::') return true
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true
  if (normalized.startsWith('fe80')) return true
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.replace('::ffff:', '')
    if (net.isIPv4(mapped)) {
      return isPrivateIpv4(mapped)
    }
  }
  return false
}

export const isPrivateIp = (ip: string): boolean => {
  if (net.isIPv4(ip)) return isPrivateIpv4(ip)
  if (net.isIPv6(ip)) return isPrivateIpv6(ip)
  return true
}

export interface UrlSafetyResult {
  safe: boolean
  normalizedUrl: string
  hostname: string
  reason?: string
}

export const validateOutboundUrl = async (
  rawUrl: string,
  options?: { allowLocalInDev?: boolean },
): Promise<UrlSafetyResult> => {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return {
      safe: false,
      normalizedUrl: rawUrl,
      hostname: '',
      reason: 'Malformed URL',
    }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      safe: false,
      normalizedUrl: rawUrl,
      hostname: parsed.hostname,
      reason: 'Only http and https protocols are permitted',
    }
  }

  const hostname = parsed.hostname.toLowerCase()
  const allowLocal =
    Boolean(options?.allowLocalInDev) && env.ALLOW_LOCAL_WEBHOOKS

  if (allowLocal && (hostname === 'localhost' || hostname === '127.0.0.1')) {
    return {
      safe: true,
      normalizedUrl: parsed.toString(),
      hostname,
    }
  }

  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return {
      safe: false,
      normalizedUrl: parsed.toString(),
      hostname,
      reason: 'Local and internal hostnames are blocked',
    }
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateIp(hostname)) {
      return {
        safe: false,
        normalizedUrl: parsed.toString(),
        hostname,
        reason: 'Private IP addresses are blocked',
      }
    }
    return {
      safe: true,
      normalizedUrl: parsed.toString(),
      hostname,
    }
  }

  try {
    const resolved = await dns.lookup(hostname, { all: true })
    if (resolved.length === 0) {
      return {
        safe: false,
        normalizedUrl: parsed.toString(),
        hostname,
        reason: 'Domain failed DNS resolution',
      }
    }

    for (const record of resolved) {
      if (isPrivateIp(record.address)) {
        return {
          safe: false,
          normalizedUrl: parsed.toString(),
          hostname,
          reason: 'Domain resolved to a restricted private IP range',
        }
      }
    }

    return {
      safe: true,
      normalizedUrl: parsed.toString(),
      hostname,
    }
  } catch {
    return {
      safe: false,
      normalizedUrl: parsed.toString(),
      hostname,
      reason: 'Unable to resolve hostname via DNS',
    }
  }
}
