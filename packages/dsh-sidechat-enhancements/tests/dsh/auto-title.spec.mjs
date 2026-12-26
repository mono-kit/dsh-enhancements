/** Real DSH client scenario for sidechat auto-title and tab minimum width. */
import assert from 'node:assert/strict'
import { createMainSession, createSidechat } from './helpers.mjs'

export default {
  id: 'auto-title',
  feature: 'auto-title',
  covers: ['auto-title'],
  timeoutMs: 90000,
  async run({ page, screenshot, note }) {
    await createMainSession(page, 'Auto title lab: create a side conversation.')
    await createSidechat(page)
    const tab = page.locator('[data-dockkit-tab]').first()
    await tab.waitFor({ state: 'visible', timeout: 20000 })
    const before = (await tab.textContent()) ?? ''
    assert.match(before, /Side conversation/iu)

    const widths = await tab.evaluate(element => {
      const style = getComputedStyle(element)
      const rect = element.getBoundingClientRect()
      return { minWidth: style.minWidth, width: rect.width }
    })
    assert.ok(parseFloat(widths.minWidth) >= 136 || widths.width >= 136,
      `sidechat tab is narrower than the 136px refinement: ${JSON.stringify(widths)}`)

    await screenshot('00-default-title', 'Official default sidechat title before the first message')
    const side = page.locator('[data-sidebar-right-session]:visible [data-composer-input="true"]').last()
    await side.fill('[MOCK:UNREAD] Generate a title from this first sidechat message.')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => {
      const tab = document.querySelector('[data-dockkit-tab]')
      return tab?.textContent?.includes('Unread reply') === true
    }, undefined, { timeout: 25000 })
    await screenshot('01-auto-title', 'First sidechat message refreshed the title; tab width refined')
    note(`Sidechat title changed from official default to the generated "Unread reply"; tab min-width was ${widths.minWidth}`)
  },
}
