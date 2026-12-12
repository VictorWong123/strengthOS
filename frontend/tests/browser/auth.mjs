import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { BASE, ROOT, startHarness } from './harness.mjs'

const reports = []

async function scenario(name, options, action) {
  const qa = await startHarness(options)
  qa.page.setDefaultTimeout(6000)
  try {
    await action(qa)
    assert.deepEqual(qa.events.unexpected, [])
    assert.deepEqual(qa.events.errors, [])
    reports.push({ name, passed: true })
  } catch (error) {
    reports.push({ name, passed: false, message: error.message })
    await qa.capture(`auth-${reports.length}-failure`)
  } finally {
    qa.events.checks.push(reports.at(-1))
    await qa.close(`auth-${reports.length}-results`)
    console.log(JSON.stringify(reports.at(-1)))
  }
}

await scenario('password recovery requires email and uses a neutral response', {
  authenticated: false,
  auth: ({ entry, url, fulfill }) => {
    if (url.pathname !== '/auth/v1/recover') return false
    assert.equal(entry.body.email, 'missing@example.test')
    assert.equal(url.searchParams.get('redirect_to'), `${BASE}/auth/reset`)
    fulfill({})
    return true
  },
}, async ({ page, events }) => {
  await page.goto(`${BASE}/login`)
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await page.getByRole('button', { name: 'Send reset link' }).click()
  assert.equal(events.requests.some(request => request.url.includes('/auth/v1/recover')), false)
  await page.getByRole('textbox', { name: 'Email' }).fill('missing@example.test')
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await page.getByText('If an account exists for that email, a password reset link is on its way.').waitFor()
})

await scenario('password recovery service errors stay neutral and allow retry', {
  authenticated: false,
  auth: ({ url, fulfill }) => {
    if (url.pathname !== '/auth/v1/recover') return false
    fulfill({ message: 'rate limited' }, 429)
    return true
  },
}, async ({ page }) => {
  await page.goto(`${BASE}/login`)
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await page.getByRole('textbox', { name: 'Email' }).fill('person@example.test')
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await page.getByText('We could not send a reset link right now. Try again later.').waitFor()
  assert.equal(await page.getByRole('button', { name: 'Send reset link' }).isEnabled(), true)
})

await scenario('disabled Google provider stays in the app', { authenticated: false }, async ({ page, events }) => {
  await page.goto(`${BASE}/login`)
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByText('Google sign-in is unavailable. Use email and password or try again later.').waitFor()
  assert.equal(events.requests.some(request => request.url.includes('/auth/v1/authorize')), false)
})

let googleAuthorizationUrl
await scenario('Google uses account selection and PKCE and recovers after browser back', {
  authenticated: false,
  auth: ({ url, route, fulfill }) => {
    if (url.pathname === '/auth/v1/settings') {
      fulfill({ external: { google: true } })
      return true
    }
    if (url.pathname === '/auth/v1/authorize') {
      googleAuthorizationUrl = url
      route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>Google provider fixture</body></html>' })
      return true
    }
    return false
  },
}, async ({ page, events }) => {
  await page.goto(`${BASE}/login?returnTo=%2Foauth%2Fconsent%3Fauthorization_id%3Dfixture`)
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.getByText('Google provider fixture').waitFor()
  assert.equal(googleAuthorizationUrl.searchParams.get('provider'), 'google')
  assert.equal(googleAuthorizationUrl.searchParams.get('prompt'), 'select_account')
  assert.equal(googleAuthorizationUrl.searchParams.get('code_challenge_method'), 's256')
  assert.ok(googleAuthorizationUrl.searchParams.get('code_challenge'))
  assert.equal(googleAuthorizationUrl.searchParams.get('redirect_to'), `${BASE}/login`)
  assert.equal(events.requests.filter(request => request.url.includes('/auth/v1/authorize')).length, 1)
  await page.goBack()
  await page.getByRole('button', { name: 'Continue with Google' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Continue with Google' }).isEnabled(), true)
  assert.equal(await page.evaluate(() => sessionStorage.getItem('strengthos:oauth-return-to')), null)
})

await scenario('OAuth callback errors are cleaned with pending state', { authenticated: false }, async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('strengthos:oauth-return-to', JSON.stringify({ path: '/profile', createdAt: Date.now() })))
  await page.goto(`${BASE}/login?returnTo=%2Fprofile&error=server_error&error_description=Provider+failed#error=access_denied&error_description=User+canceled`)
  await page.getByText('Google sign-in was canceled.').waitFor()
  const cleanedUrl = new URL(page.url())
  assert.equal(cleanedUrl.searchParams.has('error'), false)
  assert.equal(cleanedUrl.searchParams.get('returnTo'), '/profile')
  assert.equal(cleanedUrl.hash, '')
  assert.equal(await page.evaluate(() => sessionStorage.getItem('strengthos:oauth-return-to')), null)
})

await scenario('hash-only OAuth cancellation is shown and cleaned', { authenticated: false }, async ({ page }) => {
  await page.goto(`${BASE}/login?returnTo=%2Fprofile#error=access_denied&error_description=User+canceled`)
  await page.getByText('Google sign-in was canceled.').waitFor()
  const cleanedUrl = new URL(page.url())
  assert.equal(cleanedUrl.searchParams.get('returnTo'), '/profile')
  assert.equal(cleanedUrl.hash, '')
})

await scenario('ordinary sessions cannot use the password reset route', {}, async ({ page }) => {
  await page.goto(`${BASE}/auth/reset`)
  await page.getByRole('heading', { name: 'Reset link unavailable' }).waitFor()
  assert.equal(await page.getByLabel('New password', { exact: true }).count(), 0)
})

let updateAttempts = 0
await scenario('a genuine recovery session can retry a failed password update', {
  authenticated: false,
  auth: ({ entry, url, fulfill }) => {
    if (url.pathname === '/auth/v1/user' && entry.method === 'PUT') {
      updateAttempts += 1
      if (updateAttempts === 1) {
        fulfill({ message: 'temporary failure' }, 503)
        return true
      }
    }
    return false
  },
}, async ({ page }) => {
  const payload = Buffer.from(JSON.stringify({ sub: '10000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', exp: 2208988800 })).toString('base64url')
  const accessToken = `eyJhbGciOiJIUzI1NiJ9.${payload}.qa`
  await page.goto(`${BASE}/auth/reset#access_token=${accessToken}&refresh_token=qa-recovery-token&expires_in=3600&token_type=bearer&type=recovery`)
  await page.getByRole('heading', { name: 'Choose a new password' }).waitFor()
  assert.equal(new URL(page.url()).hash, '')
  await page.getByLabel('New password', { exact: true }).fill('strong-password-one')
  await page.getByLabel('Confirm new password', { exact: true }).fill('strong-password-one')
  await page.getByRole('button', { name: 'Update password' }).click()
  await page.getByText('Password could not be updated. Try again.').waitFor()
  assert.equal(await page.getByRole('button', { name: 'Update password' }).isEnabled(), true)
  await page.getByRole('button', { name: 'Update password' }).click()
  await page.getByText('Password updated. Sign in with your new password.').waitFor()
  assert.equal(updateAttempts, 2)
})

await scenario('recovery callback hash errors are cleaned', { authenticated: false }, async ({ page }) => {
  await page.goto(`${BASE}/auth/reset#error=access_denied&error_description=Expired`)
  await page.getByRole('heading', { name: 'Reset link unavailable' }).waitFor()
  assert.equal(new URL(page.url()).hash, '')
})

await writeFile(`${ROOT}/auth-report.json`, JSON.stringify(reports, null, 2))
if (reports.some(report => !report.passed)) process.exitCode = 1
