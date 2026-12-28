/** Real-DSH scenario: worktree inventory, risk, metadata and guarded removal. */
import assert from 'node:assert/strict'
import { dismissNoticeIfPresent, prepareRepositories } from './helpers.mjs'

export default {
  id: 'worktree-manager',
  feature: 'worktree manager',
  covers: ['worktree-manager-host', 'worktree-manager-ui'],
  timeoutMs: 180000,
  async run({ page, dshHome, screenshot, note }) {
    await dismissNoticeIfPresent(page)
    await prepareRepositories(dshHome)

    const panelButton = page.getByRole('button', { name: /Worktrees|工作树/ }).first()
    await panelButton.waitFor({ state: 'visible', timeout: 30000 })
    await panelButton.click()
    // The isolated profile may warm its inventory before this scenario creates
    // its repository inside the default workspace; force a fresh scan.
    await page.getByRole('button', { name: /^(Refresh|刷新)$/ }).click()

    await page.locator('[data-worktree-path$="feat-clean"]').waitFor({ state: 'visible', timeout: 30000 })
    await page.locator('[data-worktree-path$="feat-dirty"]').waitFor({ state: 'visible', timeout: 30000 })
    await page.locator('[data-worktree-path$="feat-missing"]').waitFor({ state: 'visible', timeout: 30000 })
    assert.equal(await page.locator('[data-worktree-path]').count(), 3)

    const tabRects = () => page.locator('.wtm-filter').evaluateAll(nodes => nodes.map(node => {
      const rect = node.getBoundingClientRect()
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    }))
    const assertStableTabs = (before, after) => {
      assert.equal(after.length, before.length)
      for (let index = 0; index < before.length; index += 1) {
        for (const key of ['x', 'y', 'width', 'height']) {
          assert.ok(Math.abs(after[index][key] - before[index][key]) < 0.5,
            `tab ${index} ${key} moved from ${before[index][key]} to ${after[index][key]}`)
        }
      }
    }
    const contentGeometry = () => page.evaluate(() => {
      const panel = document.querySelector('.wtm-panel')
      const title = panel?.querySelector('.wtm-group-title')
      const card = panel?.querySelector('.wtm-groups .wtm-list, .wtm-empty')
      if (!panel || !card) return null
      return {
        titleCount: panel.querySelectorAll('.wtm-group-title').length,
        titleTop: title?.getBoundingClientRect().top ?? null,
        cardTop: card.getBoundingClientRect().top,
        cardTag: card.className,
      }
    })
    const assertStableCard = (before, after) => {
      assert.ok(before !== null && after !== null, 'the card area must be rendered')
      assert.ok(Math.abs(before.cardTop - after.cardTop) < 0.5, `card moved from ${before.cardTop} to ${after.cardTop}`)
    }
    const initialTabs = await tabRects()
    const initialGeometry = await contentGeometry()
    assert.ok((initialGeometry?.cardTag ?? '').includes('wtm-list'))
    assert.ok((initialGeometry?.titleCount ?? 0) > 0)
    await page.getByRole('tab', { name: /^In use/ }).click()
    await page.getByText('No worktrees match this filter.').waitFor({ state: 'visible', timeout: 5000 })
    assertStableTabs(initialTabs, await tabRects())
    const emptyGeometry = await contentGeometry()
    assert.ok((emptyGeometry?.cardTag ?? '').includes('wtm-empty'))
    assert.equal(emptyGeometry?.titleCount, 0)
    assertStableCard(initialGeometry, emptyGeometry)
    await page.getByRole('tab', { name: /^All\b/ }).click()
    await page.locator('[data-worktree-path$="feat-clean"]').waitFor({ state: 'visible', timeout: 5000 })
    assertStableTabs(initialTabs, await tabRects())
    const restoredGeometry = await contentGeometry()
    assert.ok((restoredGeometry?.titleCount ?? 0) > 0)
    assert.ok(Math.abs(restoredGeometry.titleTop - initialGeometry.titleTop) < 0.5)
    assertStableCard(initialGeometry, restoredGeometry)

    await screenshot('01-panel', 'Worktrees panel lists clean, dirty and missing worktrees')
    note('The panel reads a real Git repository and shows all three worktree risk states')

    const cleanRow = page.locator('[data-worktree-path$="feat-clean"]')
    await cleanRow.locator('.wtm-row-head').click()
    const noteInput = cleanRow.getByRole('textbox', { name: /Note|备注/ })
    await noteInput.fill('Scenario note')
    await noteInput.press('Enter')
    await page.waitForFunction(() => {
      const row = document.querySelector('[data-worktree-path$="feat-clean"]')
      return row?.querySelector('input')?.value === 'Scenario note'
    }, undefined, { timeout: 10000 })
    assert.equal(await noteInput.inputValue(), 'Scenario note')
    await cleanRow.getByText(/Saving…|保存中…/).waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {})
    await screenshot('02-metadata', 'Clean worktree expanded with saved metadata')
    note('A note is saved on blur/Enter and read back from Host metadata')

    const dirtyRow = page.locator('[data-worktree-path$="feat-dirty"]')
    await dirtyRow.locator('.wtm-row-head').click()
    await dirtyRow.getByRole('button', { name: /Delete worktree|删除工作树/ }).click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor({ state: 'visible', timeout: 10000 })
    await dialog.getByText(/Checking…|检查中…/).waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {})
    const checkbox = dialog.getByRole('checkbox', { name: /I understand|我知道/ })
    await checkbox.waitFor({ state: 'visible', timeout: 5000 })
    const deleteButton = dialog.getByRole('button', { name: /Delete worktree|删除工作树/ })
    assert.equal(await deleteButton.isDisabled(), true)
    await checkbox.check()
    await screenshot('03-dirty-confirm', 'Dirty worktree deletion requires checked confirmation')
    await deleteButton.click()
    await dialog.waitFor({ state: 'hidden', timeout: 20000 })
    await page.locator('[data-worktree-path$="feat-dirty"]').waitFor({ state: 'detached', timeout: 20000 })
    await page.getByText(/Deleted worktree|已删除工作树/).waitFor({ state: 'visible', timeout: 10000 })
    await screenshot('04-deleted', 'Dirty worktree removed after confirmation, branch remains')
    note('The dirty worktree is removed only after the checkbox confirmation; the branch is retained')

    const missingRow = page.locator('[data-worktree-path$="feat-missing"]')
    await missingRow.locator('.wtm-row-head').click()
    await missingRow.getByRole('button', { name: /Clean up record|清理记录/ }).click()
    const cleanupDialog = page.getByRole('dialog')
    await cleanupDialog.waitFor({ state: 'visible', timeout: 10000 })
    await cleanupDialog.getByRole('button', { name: /Clean up record|清理记录/ }).click()
    await cleanupDialog.waitFor({ state: 'hidden', timeout: 20000 })
    await page.locator('[data-worktree-path$="feat-missing"]').waitFor({ state: 'detached', timeout: 20000 })
    await screenshot('05-cleaned-missing', 'Missing worktree record cleaned up')
    note('A missing checkout is offered as cleanup of its registration')
  },
}
