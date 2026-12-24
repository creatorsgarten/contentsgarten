import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test('Home page leads to the main page', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/wiki\/MainPage$/)
  await expect(
    page.getByRole('heading', { name: 'Welcome to the fake wiki' }),
  ).toBeVisible()
})

test('Renders directives, footnotes and styles', async ({ page }) => {
  await page.goto('/wiki/MainPage')
  await expect(page.getByText('(average=9.2, n=6)')).toBeVisible()
  await expect(page.getByText('This part is a draft.')).toBeVisible()
  await expect(page.getByText('This is the footnote.')).toBeVisible()

  // These come from global.css, the Tailwind theme and the typography plugin
  const link = page.getByRole('link', { name: 'Playground' })
  await expect(link).toHaveAttribute('href', '/wiki/Playground')
  await expect(link).toHaveCSS('text-decoration-line', 'none')
  await expect(page.locator('.warning.custom-block')).toHaveCSS(
    'border-top-width',
    '1px',
  )
  await expect(page.locator('article')).toHaveCSS('max-width', '768px')
})

test('Can edit a page', async ({ page }) => {
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  // Sign in as a user of the fake backend
  await page.route('**/api/wiki/**', (route) =>
    route.continue({
      headers: { ...route.request().headers(), authorization: 'Bearer fake:1' },
    }),
  )
  const content = randomUUID()
  await page.goto('/wiki/Playground/' + randomUUID())

  await page.getByRole('button', { name: 'Edit this page' }).click()
  await page.getByPlaceholder('Type anything…').fill(content)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('article').getByText(content)).toBeVisible()

  await page.reload()
  await expect(page.locator('article').getByText(content)).toBeVisible()
  expect(errors).toEqual([])
})

test('API documentation describes the REST API', async ({ request }) => {
  const response = await request.get('/api/doc')
  expect(response.ok()).toBe(true)
  const spec = await response.json()
  expect(Object.keys(spec.paths)).toContain('/api/wiki/page')
})

test('RPC API still answers plain HTTP requests', async ({ request }) => {
  const response = await request.get('/api/contentsgarten/search', {
    params: { input: JSON.stringify({ match: { type: 'Event' } }) },
  })
  expect(await response.json()).toEqual({
    result: { data: { count: 0, results: [] } },
  })
})
