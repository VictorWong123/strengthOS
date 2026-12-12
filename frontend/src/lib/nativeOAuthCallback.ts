const NATIVE_AUTH_CALLBACK_SCHEME = 'io.github.victorwong123.strengthos'
const NATIVE_AUTH_CALLBACK_HOST = 'auth'
const NATIVE_AUTH_CALLBACK_PATH = '/callback'

export const NATIVE_AUTH_REDIRECT_URL = `${NATIVE_AUTH_CALLBACK_SCHEME}://${NATIVE_AUTH_CALLBACK_HOST}${NATIVE_AUTH_CALLBACK_PATH}`

export function nativeAuthorizationCode(callbackUrl: string): string {
  const url = new URL(callbackUrl)
  const isExpectedCallback =
    url.protocol === `${NATIVE_AUTH_CALLBACK_SCHEME}:` &&
    url.hostname === NATIVE_AUTH_CALLBACK_HOST &&
    url.pathname === NATIVE_AUTH_CALLBACK_PATH
  if (!isExpectedCallback) throw new Error('Google sign-in returned an invalid callback.')

  if (url.searchParams.has('error')) {
    const errorCode = url.searchParams.get('error')
    if (errorCode === 'access_denied') throw new Error('Google sign-in was canceled.')
    throw new Error('Google sign-in was not completed.')
  }

  const code = url.searchParams.get('code')
  if (!code) throw new Error('Google sign-in did not return an authorization code.')
  return code
}
