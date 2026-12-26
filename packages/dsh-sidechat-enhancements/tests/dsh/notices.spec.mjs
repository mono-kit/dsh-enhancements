/** Real DSH client scenario for the out-of-support warning and dismissal. */
import assert from 'node:assert/strict'

const warning = /This DSH version is outside the declared support range/u

export default {
  id: 'notices-unsupported',
  feature: 'notices',
  scope: 'unsupported',
  timeoutMs: 120000,
  async run({ page, screenshot, note }) {
    await page.locator('[data-composer-input="true"]').first().waitFor({ state: 'visible', timeout: 25000 })
    const message = page.getByText(warning).first()
    await message.waitFor({ state: 'visible', timeout: 30000 })
    const text = await page.locator('body').innerText()
    assert.match(text, /0\.4\.0-alpha\.1/u)
    assert.match(text, /Declared support:/u)
    await screenshot('01-warning', 'Out-of-support DSH target displays a warning')

    await page.getByRole('button', { name: /^Dismiss$/u }).first().click()
    await message.waitFor({ state: 'hidden', timeout: 5000 })
    await screenshot('02-dismissed', 'Out-of-support warning dismissed')

    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.locator('[data-composer-input="true"]').first().waitFor({ state: 'visible', timeout: 25000 })
    await page.waitForTimeout(2000)
    assert.equal(await page.getByText(warning).count(), 0)
    await screenshot('03-reload-stays-dismissed', 'Dismissal persists after reload')
    note('Out-of-range DSH target shows version details and the dismissal survives a reload')
  },
}
