/** Real DSH Web scenario for the one-shot macOS shortcut adaptation and its controls. */
import assert from 'node:assert/strict'

export default {
  id: 'shortcut',
  feature: 'shortcut',
  timeoutMs: 120000,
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

      // The adaptation explains itself once and offers direct follow-up actions.
      await page.getByText(/The side chat shortcut was changed from/).waitFor({ state: 'visible', timeout: 10000 })
      const editAction = page.getByRole('button', { name: 'Edit shortcut' })
      const undoAction = page.getByRole('button', { name: 'Undo adaptation' })
      await editAction.waitFor({ state: 'visible', timeout: 5000 })
      await undoAction.waitFor({ state: 'visible', timeout: 5000 })
      await screenshot('01-shortcut', 'One-time notice after adapting Command+Shift+; with edit and undo actions', page)

      // Editing from the notice opens this bundle's existing Plugins settings
      // page with the recorder already focused.
      await editAction.click()
      const section = page.getByRole('region', { name: 'Side chat shortcut adaptation' })
      await section.waitFor({ state: 'visible', timeout: 15000 })
      await section.getByRole('button', { name: 'Press the new shortcut…' }).waitFor({ state: 'visible', timeout: 5000 })
      assert.equal(
        await page.evaluate(() => document.activeElement?.textContent?.includes('Press the new shortcut')),
        true,
        'the opened recorder should own keyboard focus',
      )
      await page.keyboard.press('Escape')
      await section.getByRole('button', { name: 'Edit shortcut' }).waitFor({ state: 'visible', timeout: 5000 })

      // The switch persists for the next load and does not undo the current key.
      const toggle = section.getByRole('switch', { name: 'Adapt the side-chat shortcut automatically' })
      assert.equal(await toggle.getAttribute('aria-checked'), 'true')
      await toggle.click()
      assert.equal(await toggle.getAttribute('aria-checked'), 'false')
      const preference = await page.evaluate(() => localStorage.getItem('dsh-sidechat-enhancements.shortcut-auto-adapt.v1'))
      assert.deepEqual(JSON.parse(preference), { schemaVersion: 1, autoAdapt: false })
      const stillAdapted = JSON.parse(await page.evaluate(() => localStorage.getItem('dsh.keybindings.v1')))
      assert.equal(stillAdapted.profiles?.['web:macos']?.['sidechat.new']?.code, 'Semicolon')
      await screenshot('02-settings', 'Bundle settings section with the switch, current key and restore control', page)

      // Restoring from the settings page also turns automatic adaptation off and
      // returns the official default for later loads.
      await section.getByRole('button', { name: 'Restore official shortcut and turn off auto-adaptation' }).click()
      await page.getByText(/The official shortcut was restored and automatic adaptation was turned off/).waitFor({
        state: 'visible', timeout: 10000,
      })
      const restored = JSON.parse(await page.evaluate(() => localStorage.getItem('dsh.keybindings.v1')) ?? '{}')
      assert.equal(restored.profiles?.['web:macos']?.['sidechat.new'], undefined)

      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.locator('[data-composer-input="true"]').first().waitFor({ state: 'visible', timeout: 25000 })
      await page.waitForTimeout(1500)
      const afterReload = JSON.parse(await page.evaluate(() => localStorage.getItem('dsh.keybindings.v1')) ?? '{}')
      assert.equal(afterReload.profiles?.['web:macos']?.['sidechat.new'], undefined,
        'auto-adaptation must stay off after the user turned it off and restored the official shortcut')
      assert.equal(await page.getByText(/The side chat shortcut was changed from/).count(), 0)

      assert.deepEqual(pageErrors, [])
      note(`web:macos sidechat.new binding stored as ${JSON.stringify(binding)}; notice offered edit and undo; switch persisted and restoring the official shortcut stayed restored after reload`)
    } finally {
      await context.close()
    }
  },
}
