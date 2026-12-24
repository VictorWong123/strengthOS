const proxyPath = /^\/api(\/exercise-images\/[A-Za-z0-9_-]{1,64}(?:\?resolution=(?:180|360|720|1080))?)$/

export type MediaFailure = 'missing' | 'unavailable' | 'limited'

// Only a fixed route on the app's configured backend can receive a session token.
// Never use a catalog-supplied host or an arbitrary /api path for authenticated fetches.
export function proxyImageUrl(source: string, apiBase?: string): string | null {
  const match = proxyPath.exec(source)
  if (!match) return null
  if (!apiBase || apiBase === '/api') return source
  try {
    const base = new URL(apiBase)
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)
    if (base.protocol !== 'https:' && !(loopback && base.protocol === 'http:')) return null
    if (base.username || base.password || base.search || base.hash) return null
    return base.origin + base.pathname.replace(/\/+$/, '') + match[1]
  } catch {
    return null
  }
}

export function directMediaUrl(source: string) {
  try {
    const url = new URL(source)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch {
    // Relative ExerciseDB paths are handled exclusively by proxyImageUrl.
  }
  return null
}

export async function loadProxyImage(
  source: string,
  apiBase: string | undefined,
  getToken: () => Promise<string | undefined>,
  signal: AbortSignal,
): Promise<Blob | MediaFailure> {
  const url = proxyImageUrl(source, apiBase)
  if (!url) return 'unavailable'
  const token = await getToken()
  if (!token || signal.aborted) return 'unavailable'
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal,
  })
  if (response.status === 429) return 'limited'
  if (response.status === 404) return 'missing'
  if (!response.ok || !/^image\/(gif|png|webp|jpeg)(;|$)/i.test(response.headers.get('content-type') ?? '')) {
    return 'unavailable'
  }
  return response.blob()
}
