/** Real DSH Web scenario for the macOS shortcut migration using a macOS browser context. */
import assert from 'node:assert/strict'

export default {
  id: 'shortcut',
  feature: 'shortcut',
  timeoutMs: 90000,
  async run({ browser, url, screenshot, note }) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'en-US',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/160.0.0.0 Safari/537.36',
    })
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel', configurable: true })
    })
    const page = await context.newPage()
    const pageErrors = []
    page.on('pageerror', error => pageErrors.push(String(error?.message ?? error)))
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
      const continueButton = page.getByRole('button', { name: /^Continue$/ })
      try {
        await continueButton.first().waitFor({ state: 'visible', timeout: 3000 })
        await continueButton.first().click()
      } catch {}
      await page.locator('[data-composer-input="true"]').first().waitFor({ state: 'visible', timeout: 25000 })
      await page.waitForFunction(() => {
        const raw = localStorage.getItem('dsh.keybindings.v1')
        return raw !== null && raw.includes('sidechat.new') && raw.includes('Semicolon')
      }, undefined, { timeout: 20000 })
      const stored = await page.evaluate(() => localStorage.getItem('dsh.keybindings.v1'))
      const document = JSON.parse(stored)
      const binding = document.profiles?.['web:macos']?.['sidechat.new']
      assert.ok(binding !== undefined, `web:macos sidechat.new binding missing: ${stored}`)
      assert.equal(binding.code, 'Semicolon')
      assert.ok(binding.modifiers.includes('shift'), `shortcut missing shift: ${JSON.stringify(binding)}`)
      assert.deepEqual(pageErrors, [])
      await screenshot('01-shortcut', 'macOS Web shortcut migrated to Command+Shift+; in dsh.keybindings.v1', page)
      note(`web:macos sidechat.new binding stored as ${JSON.stringify(binding)}`)
    } finally {
      await context.close()
    }
  },
}
