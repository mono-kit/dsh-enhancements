/** Real DSH client scenario for the closed sidechat add-tab menu. */
import assert from 'node:assert/strict'
import { createMainSession, createSidechat } from './helpers.mjs'

export default {
  id: 'closed-history',
  feature: 'closed-history',
  timeoutMs: 120000,
  async run({ page, screenshot, note }) {
    await createMainSession(page, 'Closed history lab: create two side conversations.')
    const first = await createSidechat(page)
    await first.fill('[MOCK:UNREAD] Use this sidechat before closing its tab.')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('[data-dockkit-tab]')?.textContent?.includes('Unread reply') === true,
      undefined, { timeout: 25000 })
    await page.waitForTimeout(700)

    const second = await createSidechat(page)
    await second.fill('[MOCK:UNREAD] Keep this sidechat open.')
    await page.keyboard.press('Enter')
    const tabs = page.locator('[data-dockkit-tab]')
    await tabs.nth(1).waitFor({ state: 'visible', timeout: 20000 })
    await page.waitForTimeout(700)

    const firstTab = tabs.first()
    await firstTab.hover()
    await firstTab.getByRole('button', { name: /^Close$/i }).click()
    await page.waitForFunction(() => document.querySelectorAll('[data-dockkit-tab]').length === 1, undefined, { timeout: 15000 })

    const add = page.locator('[data-dockkit-add-tab]:visible').first()
    await add.waitFor({ state: 'visible', timeout: 10000 })
    await add.click()
    const row = page.locator('[data-popup-menu-row]').first()
    await row.waitFor({ state: 'visible', timeout: 10000 })
    const label = (await row.locator('[data-popup-menu-label]').first().textContent())?.trim() ?? ''
    assert.ok(label === 'Unread reply' || /Side conversation/iu.test(label), `unexpected closed-history row label: ${label}`)
    await screenshot('01-menu', 'Closed-history menu with the used sidechat after closing its tab')
    note(`Closed tab was found in the add-tab history menu as "${label}"`)

    await row.locator('button[role="menuitem"]').first().click()
    await page.waitForFunction(() => document.querySelectorAll('[data-dockkit-tab]').length === 2, undefined, { timeout: 15000 })
    await screenshot('02-reopened', 'Reopened closed sidechat from the history menu')
    note('Clicking the closed-history row reopened the sidechat as a right-sidebar tab')
  },
}
