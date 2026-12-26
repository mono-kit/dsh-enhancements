/** Real DSH client scenario for the official plugin panel, compatibility panel and notices. */
import assert from 'node:assert/strict'

export default {
  id: 'install-guide',
  feature: 'install-guide',
  covers: ['install-guide', 'notices'],
  ignoreConsoleErrors: [/Failed to load resource: the server responded with a status of 404/],
  timeoutMs: 90000,
  async run({ page, screenshot, note }) {
    await page.locator('[data-composer-input="true"]').first().waitFor({ state: 'visible', timeout: 20000 })
    await page.getByRole('button', { name: /^Plugins$/i }).click()
    const card = page.getByText('Side chat enhancements', { exact: true }).first()
    await card.waitFor({ state: 'visible', timeout: 15000 })
    await card.scrollIntoViewIfNeeded()
    await card.click()

    const officialPanel = page.getByRole('region', { name: 'Official Side chat plugin' }).first()
    await officialPanel.waitFor({ state: 'visible', timeout: 15000 })
    const compatPanel = page.getByRole('region', { name: 'DSH compatibility and updates' }).first()
    await compatPanel.waitFor({ state: 'visible', timeout: 15000 })
    const officialText = await officialPanel.innerText()
    assert.match(officialText, /Catalog target version|Minimum supported version|Installed version/iu)
    assert.match(await compatPanel.innerText(), /Supported by this build|Supported/iu)
    assert.doesNotMatch(await page.locator('body').innerText(), /Some side-chat enhancements are unavailable in this DSH version/iu)
    await screenshot('01-panels', 'Installed plugin panels for official Side chat and DSH compatibility')

    await screenshot('02-compat', 'Compatibility panel reports the target as supported')
    note('Plugins detail page renders the official Side chat panel and DSH compatibility panel; supported target has no unavailable-feature notice')
  },
}
