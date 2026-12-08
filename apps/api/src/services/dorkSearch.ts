import * as cheerio from 'cheerio'
import { env } from '@/lib/env.js'
import { logger } from '@/lib/logger.js'

export interface SearchDorkHit {
  title: string
  url: string
  domain: string
  snippet: string
}

export interface SearchDorkOutcome {
  provider: 'serper' | 'google_cse' | 'duckduckgo' | 'none'
  hits: SearchDorkHit[]
  domains: string[]
  warning?: string
}

const EXCLUDED_SEARCH_DOMAINS = new Set([
  'duckduckgo.com',
  'google.com',
  'bing.com',
  'youtube.com',
  'facebook.com',
  'instagram.com',
  'wikipedia.org',
  'reddit.com',
])

const extractHostname = (rawUrl: string): string => {
  try {
    const parsed = new URL(rawUrl)
    return parsed.hostname.replace(/^www\./i, '').toLowerCase()
  } catch {
    return ''
  }
}

const extractExplicitSiteDomains = (dorkQuery: string): string[] => {
  const matches = dorkQuery.match(/site:([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi) ?? []
  const domains: string[] = []
  for (const match of matches) {
    const domain = match
      .replace(/^site:/i, '')
      .replace(/^www\./i, '')
      .toLowerCase()
    if (
      domain &&
      !domain.includes('linkedin.com') &&
      !domain.includes('github.com') &&
      !EXCLUDED_SEARCH_DOMAINS.has(domain)
    ) {
      domains.push(domain)
    }
  }
  return Array.from(new Set(domains))
}

const searchViaSerper = async (query: string): Promise<SearchDorkHit[]> => {
  const response = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'X-API-KEY': env.SERPER_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ q: query, num: 10 }),
  })

  if (!response.ok) {
    throw new Error(`Serper API returned status ${response.status}`)
  }

  const data = (await response.json()) as {
    organic?: Array<{ title?: string; link?: string; snippet?: string }>
  }

  const hits: SearchDorkHit[] = []
  for (const item of data.organic ?? []) {
    if (!item.link) continue
    const domain = extractHostname(item.link)
    if (!domain || EXCLUDED_SEARCH_DOMAINS.has(domain)) continue
    hits.push({
      title: item.title ?? domain,
      url: item.link,
      domain,
      snippet: item.snippet ?? '',
    })
  }
  return hits
}

const searchViaGoogleCse = async (query: string): Promise<SearchDorkHit[]> => {
  const endpoint = new URL('https://www.googleapis.com/customsearch/v1')
  endpoint.searchParams.set('key', env.GOOGLE_CSE_API_KEY)
  endpoint.searchParams.set('cx', env.GOOGLE_CSE_CX)
  endpoint.searchParams.set('q', query)
  endpoint.searchParams.set('num', '10')

  const response = await fetch(endpoint.toString())
  if (!response.ok) {
    throw new Error(`Google CSE API returned status ${response.status}`)
  }

  const data = (await response.json()) as {
    items?: Array<{ title?: string; link?: string; snippet?: string }>
  }

  const hits: SearchDorkHit[] = []
  for (const item of data.items ?? []) {
    if (!item.link) continue
    const domain = extractHostname(item.link)
    if (!domain || EXCLUDED_SEARCH_DOMAINS.has(domain)) continue
    hits.push({
      title: item.title ?? domain,
      url: item.link,
      domain,
      snippet: item.snippet ?? '',
    })
  }
  return hits
}

const searchViaDuckDuckGo = async (query: string): Promise<SearchDorkHit[]> => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), env.PIPELINE_HTTP_TIMEOUT_MS)

  try {
    const endpoint = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`
    const response = await fetch(endpoint, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
    })

    if (!response.ok) {
      throw new Error(`DuckDuckGo returned HTTP ${response.status}`)
    }

    const html = await response.text()
    const $ = cheerio.load(html)
    const hits: SearchDorkHit[] = []

    $('.result').each((_, el) => {
      const anchor = $(el).find('a.result__a').first()
      let href = anchor.attr('href') ?? ''
      const title = anchor.text().trim()
      const snippet = $(el).find('.result__snippet').text().trim()

      if (href.includes('uddg=')) {
        try {
          const parsedRedirect = new URL(href, 'https://duckduckgo.com')
          href = decodeURIComponent(parsedRedirect.searchParams.get('uddg') ?? href)
        } catch {
          // Keep original href if parsing fails
        }
      }

      if (!href.startsWith('http')) return
      const domain = extractHostname(href)
      if (!domain || EXCLUDED_SEARCH_DOMAINS.has(domain)) return

      hits.push({
        title: title || domain,
        url: href,
        domain,
        snippet,
      })
    })

    return hits.slice(0, 10)
  } finally {
    clearTimeout(timer)
  }
}

export const executeSearchDork = async (
  dorkQuery: string,
): Promise<SearchDorkOutcome> => {
  const trimmed = dorkQuery.trim()
  const explicitDomains = extractExplicitSiteDomains(trimmed)

  if (!trimmed) {
    return {
      provider: 'none',
      hits: [],
      domains: explicitDomains,
    }
  }

  try {
    if (env.SERPER_API_KEY) {
      const hits = await searchViaSerper(trimmed)
      const domains = Array.from(new Set([...explicitDomains, ...hits.map((hit) => hit.domain)]))
      return { provider: 'serper', hits, domains }
    }

    if (env.GOOGLE_CSE_API_KEY && env.GOOGLE_CSE_CX) {
      const hits = await searchViaGoogleCse(trimmed)
      const domains = Array.from(new Set([...explicitDomains, ...hits.map((hit) => hit.domain)]))
      return { provider: 'google_cse', hits, domains }
    }

    const hits = await searchViaDuckDuckGo(trimmed)
    const domains = Array.from(new Set([...explicitDomains, ...hits.map((hit) => hit.domain)]))
    return {
      provider: 'duckduckgo',
      hits,
      domains,
      ...(hits.length === 0
        ? {
            warning:
              'Search engine returned 0 organic hits (may be rate-limited or overly narrow). Supply target domains directly or configure SERPER_API_KEY.',
          }
        : {}),
    }
  } catch (error) {
    logger.warn({ err: error, dorkQuery: trimmed }, 'Search dork provider failed')
    return {
      provider: 'duckduckgo',
      hits: [],
      domains: explicitDomains,
      warning:
        error instanceof Error
          ? `Search provider unavailable: ${error.message}`
          : 'Search provider unavailable',
    }
  }
}
