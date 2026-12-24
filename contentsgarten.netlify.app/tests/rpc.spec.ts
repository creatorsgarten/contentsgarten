import test, { expect } from '@playwright/test'

test('About has name', async ({ request }) => {
  const response = await request.get('/api/contentsgarten/about')
  expect(await response.json()).toEqual({
    result: { data: expect.objectContaining({ name: 'Contentsgarten' }) },
  })
})
