import { expect, test } from '@playwright/test'
import { mockApi, seed } from './mockApi'

test.describe('auth', () => {
  test('redirects to login, rejects a bad password, then signs in', async ({ page }) => {
    await mockApi(page)
    await page.goto('/app')
    await expect(page).toHaveURL(/\/login$/)

    await page.getByLabel('Email').fill('jordan@acme.dev')
    await page.getByLabel('Password').fill('nope-nope-1')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('alert')).toContainText('Invalid email or password')

    await page.getByLabel('Password').fill('Corr3ct-horse')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/\/app$/)
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  })

  test('restores the session from the refresh cookie on reload', async ({ page }) => {
    const state = seed()
    state.refreshCookie = true // as if the httpOnly cookie were present
    await mockApi(page, state)
    await page.goto('/app/monitors')
    await expect(page.getByRole('heading', { name: 'Monitors' })).toBeVisible()
    expect(state.calls.some((c) => c.path === '/auth/refresh')).toBe(true)
  })

  test('transparently refreshes an expired access token and retries', async ({ page }) => {
    const state = seed()
    state.refreshCookie = true
    await mockApi(page, state)
    await page.goto('/app')
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()

    // The stored access token is now rejected once: the client must refresh and retry, not log out.
    state.expireNext = 1
    const before = state.calls.filter((c) => c.path === '/auth/refresh').length
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
    await expect(page).toHaveURL(/\/app$/)
    expect(state.calls.filter((c) => c.path === '/auth/refresh').length).toBeGreaterThan(before)
  })

  test('validates password rules on signup', async ({ page }) => {
    await mockApi(page)
    await page.goto('/signup')
    await page.getByLabel('Email').fill('new@acme.dev')
    await page.getByLabel('Password').fill('onlyletters')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByRole('alert')).toContainText('letter and one number')
  })

  test('forgot password shows a neutral confirmation', async ({ page }) => {
    await mockApi(page)
    await page.goto('/login')
    await page.getByRole('link', { name: 'Forgot?' }).click()
    await page.getByLabel('Email').fill('jordan@acme.dev')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByRole('status')).toContainText('If an account exists')
  })
})

test.describe('monitors', () => {
  test.beforeEach(async ({ page }) => {
    const state = seed()
    state.refreshCookie = true
    await mockApi(page, state)
  })

  test('overview shows the open incident and server-side stats', async ({ page }) => {
    await page.goto('/app')
    await expect(page.getByText(/\/v1\/orders\S* is down/)).toBeVisible()
    await expect(page.getByText('Uptime · 24h')).toBeVisible()
    await expect(page.getByRole('table').getByText('api.acme.dev').first()).toBeVisible()
  })

  test('creates a monitor with advanced settings', async ({ page }) => {
    await page.goto('/app/monitors')
    await page.getByRole('button', { name: 'New monitor' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Endpoint').fill('api.example.com/v2/refunds')
    await dialog.getByRole('button', { name: 'Send test request' }).click()
    await expect(dialog.getByText('Test request succeeded')).toBeVisible()
    await dialog.getByRole('button', { name: '30s' }).click()
    await dialog.getByRole('button', { name: /Advanced/ }).click()
    await dialog.getByLabel('Expected status').fill('200-299')
    await dialog.getByRole('button', { name: 'Add header' }).click()
    await dialog.getByLabel('Header name').fill('X-Api-Key')
    await dialog.getByLabel('Header value').fill('abc123')
    await dialog.getByRole('button', { name: 'Create monitor' }).click()

    await expect(page).toHaveURL(/\/app\/monitors\/m3$/)
    await expect(page.getByRole('heading', { name: /v2\/refunds/ })).toBeVisible()
  })

  test('acknowledging an incident keeps it open; resolving closes it', async ({ page }) => {
    await page.goto('/app/incidents')
    await expect(page.getByText('ONGOING · 1')).toBeVisible()
    await page.getByRole('button', { name: 'Acknowledge' }).click()
    await expect(page.getByText('Incident acknowledged')).toBeVisible()
    await expect(page.getByText('ONGOING · 1')).toBeVisible()
    await expect(page.getByText(/^Acknowledged/)).toBeVisible()

    await page.getByRole('button', { name: 'Resolve' }).click()
    await expect(page.getByText('Incident resolved')).toBeVisible()
    await expect(page.getByText('RESOLVED', { exact: true }).first()).toBeVisible()
  })
})

test('mobile: sidebar opens as a drawer @mobile', async ({ page }) => {
  const state = seed()
  state.refreshCookie = true
  await mockApi(page, state)
  await page.goto('/app')
  const nav = page.locator('#app-sidebar')
  await expect(nav).not.toBeInViewport()
  await page.getByRole('button', { name: 'Open menu' }).click()
  await expect(nav).toBeInViewport()
  await nav.getByRole('link', { name: /^Incidents/ }).click()
  await expect(page).toHaveURL(/\/app\/incidents$/)
  await expect(nav).not.toBeInViewport()
})

test('warns when scheduled checks have stopped, and plots sparse data visibly', async ({ page }, testInfo) => {
  const state = seed()
  state.refreshCookie = true
  // Reproduce a real case: 4 checks two days ago, 1 manual check today, no worker running.
  const m = state.monitors[0] as { results: { checkedAt: string }[] }
  const twoDaysAgo = Date.now() - 2 * 86400e3
  m.results = [
    { ...m.results[0], checkedAt: new Date(Date.now() - 5 * 60_000).toISOString() },
    ...m.results.slice(1, 5).map((r, i) => ({ ...r, checkedAt: new Date(twoDaysAgo - i * 1000).toISOString() })),
  ]
  await mockApi(page, state)
  await page.goto('/app/monitors/m1')
  await expect(page.getByText('Scheduled checks have stopped')).toBeVisible()
  await expect(page.getByText(/last 5 checks · since/)).toBeVisible()
  await expect(page.getByText('0 failed of 1 checks')).toBeVisible()
  await expect(page.getByText('Only 1 check in the last 24h')).toBeVisible()
  await expect(page.locator('svg circle').first()).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('stale.png'), fullPage: false })

  await page.goto('/app')
  await expect(page.getByText('Scheduled checks have stopped')).toBeVisible()
})

test('1h, 24h and 7d plot the same individual checks on their own time scale', async ({ page }, testInfo) => {
  const state = seed()
  state.refreshCookie = true
  // The real data behind the bug report: 6 checks within the last ~17 minutes, 4 checks two days ago.
  const m = state.monitors[0] as { results: Record<string, unknown>[] }
  const t = Date.now()
  const recent = [88, 120, 90, 212, 134, 127].map((rt, i) => ({ id: `r${i}`, monitorId: 'm1', responseTime: rt, statusCode: 200, success: true, checkedAt: new Date(t - [2, 3, 4, 63, 67, 1000][i] * 1000).toISOString() }))
  const old = [32, 64, 120, 124].map((rt, i) => ({ id: `o${i}`, monitorId: 'm1', responseTime: rt, statusCode: 200, success: true, checkedAt: new Date(t - 2 * 86400e3 - i * 1000).toISOString() }))
  m.results = [...recent, ...old]
  await mockApi(page, state)
  await page.goto('/app/monitors/m1')

  const chart = page.getByRole('heading', { name: 'Response time' }).locator('xpath=ancestor::div[contains(@class,"rounded-lg")][1]')
  const dots = chart.locator('svg circle')
  for (const range of ['1h', '24h'] as const) {
    await chart.getByRole('tab', { name: range }).click()
    await expect(chart.getByText(`each check · last ${range}`)).toBeVisible()
    await expect(dots).toHaveCount(6) // every check is its own point
    await page.screenshot({ path: testInfo.outputPath(`range-${range}.png`) })
  }
  await chart.getByRole('tab', { name: '7d' }).click()
  await expect(chart.getByText('each check · last 7d')).toBeVisible()
  await expect(dots).toHaveCount(10)
  await page.screenshot({ path: testInfo.outputPath('range-7d.png') })
})
