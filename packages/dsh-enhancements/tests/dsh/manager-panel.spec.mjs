/** Real DSH client scenario for the Plugins-side enhancement manager panel. */
import assert from 'node:assert/strict'

export default {
  id: 'manager-panel',
  feature: 'manager-panel',
  timeoutMs: 90000,
  async run({ page, screenshot, note }) {
    await page.locator('[data-composer-input="true"]').first().waitFor({ state: 'visible', timeout: 25000 })
    await page.getByRole('button', { name: /^Plugins$/i }).click()
    const card = page.getByText('DSH Enhancements', { exact: true }).first()
    await card.waitFor({ state: 'visible', timeout: 15000 })
    await card.scrollIntoViewIfNeeded()
    await card.click()

    const panel = page.getByRole('region', { name: 'Enhancement bundles' }).first()
    await panel.waitFor({ state: 'visible', timeout: 15000 })
    const text = await panel.innerText()
    assert.match(text, /Side chat enhancements/iu)
    assert.match(text, /Not installed|Enabled|Installed/iu)
    await screenshot('01-manager-panel', 'DSH Enhancements manager panel on the Plugins detail page')
    note('Manager panel rendered the sidechat enhancement bundle row and install state')
  },
}
