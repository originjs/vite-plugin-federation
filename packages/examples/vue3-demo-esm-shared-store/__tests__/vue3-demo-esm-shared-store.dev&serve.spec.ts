import { browserLogs, page } from '~utils'
import { expect, test } from 'vitest'

test('should have no 404s', () => {
  browserLogs.forEach((msg) => {
    expect(msg).not.toMatch('404')
  })
})

test('remote A', async () => {
  expect(
    await page.textContent('#remoteA')
  ).toBe('increase')
})

test('remote B', async () => {
  expect(
    await page.textContent('#remoteB')
  ).toBe('increase')
})


test('remotes share one store', async () => {
  await page.click('#remoteA')
  await page.waitForFunction(
    () => (document.body.textContent?.match(/count: 1/g) ?? []).length === 2
  )
})
