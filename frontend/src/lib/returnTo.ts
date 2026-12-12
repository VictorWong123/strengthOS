const DEFAULT_RETURN_TO = '/'
const MAX_PATH_DECODE_PASSES = 3

export type ReturnToResolution = {
  hasReturnTo: boolean
  validatedReturnTo: string
}

function hasUnsafePathSyntax(value: string): boolean {
  let path = value.split(/[?#]/, 1)[0]

  for (let pass = 0; pass < MAX_PATH_DECODE_PASSES; pass += 1) {
    let decodedPath: string
    try {
      decodedPath = decodeURIComponent(path)
    } catch {
      return true
    }

    if (decodedPath.startsWith('//') || decodedPath.split('/').some((segment) => segment === '.' || segment === '..')) {
      return true
    }
    if (decodedPath === path) return false
    path = decodedPath
  }

  return path.includes('%')
}

export function getSafeReturnTo(value: string | null | undefined, baseHref = window.location.href): string {
  if (!value) return '/'

  if (!value.startsWith('/') || value.startsWith('//')) return DEFAULT_RETURN_TO
  if (value.includes('\\')) return DEFAULT_RETURN_TO
  if (hasUnsafePathSyntax(value)) return DEFAULT_RETURN_TO

  try {
    const base = new URL(baseHref)
    const url = new URL(value, base)
    if (url.protocol !== base.protocol || url.host !== base.host) return DEFAULT_RETURN_TO
    if (url.pathname.startsWith('//')) return DEFAULT_RETURN_TO
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return DEFAULT_RETURN_TO
  }
}

export function resolveReturnToFromSearch(search = window.location.search, baseHref = window.location.href): ReturnToResolution {
  const searchParams = new URLSearchParams(search)
  const parsedReturnTo = searchParams.get('returnTo')
  return {
    hasReturnTo: searchParams.has('returnTo'),
    validatedReturnTo: getSafeReturnTo(parsedReturnTo, baseHref),
  }
}

export function getSafeReturnToFromSearch(search = window.location.search, baseHref = window.location.href): string {
  return resolveReturnToFromSearch(search, baseHref).validatedReturnTo
}

export function currentInternalPath(): string {
  return `${window.location.pathname}${window.location.search}${window.location.hash}`
}
