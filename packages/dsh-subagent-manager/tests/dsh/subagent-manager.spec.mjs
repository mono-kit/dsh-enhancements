/** Real DSH Web scenario for the Subagent Manager Host API and Client surfaces. */
import assert from 'node:assert/strict'
import { dismissNoticeIfPresent, mainComposer, sendMainPrompt } from './helpers.mjs'

async function listRecords(page, includeArchived = false) {
  return await page.evaluate(async (withArchived) => {
    const response = await fetch('/plugins/monozx-subagent-manager/api/list', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ includeArchived: withArchived }),
    })
    const payload = await response.json()
    if (!payload.ok) throw new Error(JSON.stringify(payload.error))
    return payload.value.subagents
  }, includeArchived)
}

async function waitForRecords(page, predicate, timeoutMs, includeArchived = false) {
  const deadline = Date.now() + timeoutMs
  let last = []
  while (Date.now() < deadline) {
    last = await listRecords(page, includeArchived)
    if (predicate(last)) return last
    await page.waitForTimeout(250)
  }
  throw new Error(`timed out waiting for Subagent records: ${JSON.stringify(last)}`)
}

function visibleRows(page) {
  return page.getByText('Compatibility child', { exact: true }).filter({ visible: true })
}

async function reloadAndWait(page) {
  await page.reload({ waitUntil: 'domcontentloaded' })
  await dismissNoticeIfPresent(page)
  await mainComposer(page).waitFor({ state: 'visible', timeout: 20000 })
}

async function waitDetails(page, parts, timeout = 10000) {
  await page.waitForFunction((expected) => {
    const elements = [...document.querySelectorAll('.dsm-details')]
    return elements.some((element) => {
      const rect = element.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
        && expected.every(part => element.innerText.includes(part))
    })
  }, parts, { timeout })
}

async function visibleDetailsText(page) {
  return await page.locator('.dsm-details').filter({ visible: true }).first().innerText()
}

export default {
  id: 'subagent-manager-ui',
  feature: 'native Subagent launch, hover details, hard stop, retry and archive',
  covers: ['subagent-host', 'subagent-ui'],
  timeoutMs: 150000,
  async run({ page, screenshot, note, slowMs }) {
    await dismissNoticeIfPresent(page)

    // 1. The composer entry opens the real overlay and adopts DSH surface tokens.
    const composer = mainComposer(page)
    await composer.waitFor({ state: 'visible', timeout: 20000 })
    await page.locator('.dsm-composer-btn').click()
    const dialog = page.locator('.dsm-dialog')
    await dialog.waitFor({ state: 'visible', timeout: 10000 })
    const dialogFacts = await dialog.evaluate((element) => {
      const style = getComputedStyle(element)
      const probe = document.createElement('div')
      probe.style.cssText = 'position:absolute;background:var(--dsw-alias-bg-layer-2)'
      document.body.appendChild(probe)
      const tokenBackground = getComputedStyle(probe).backgroundColor
      probe.remove()
      const start = [...element.querySelectorAll('button')].find(button => button.innerText.trim() === 'Start Subagent')
      const select = element.querySelector('select')
      const rect = element.getBoundingClientRect()
      return {
        background: style.backgroundColor,
        tokenBackground,
        boxShadow: style.boxShadow,
        radius: style.borderRadius,
        width: rect.width,
        insideViewport: rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight,
        startDisabled: start?.disabled,
        selectDisabled: select?.disabled,
        text: element.innerText,
      }
    })
    assert.equal(dialogFacts.background, dialogFacts.tokenBackground, 'dialog must use the native layer-2 surface token')
    assert.notEqual(dialogFacts.background, 'rgba(0, 0, 0, 0)')
    assert.notEqual(dialogFacts.boxShadow, 'none')
    assert.equal(dialogFacts.insideViewport, true)
    assert.ok(dialogFacts.width >= 480 && dialogFacts.width <= 620, `unexpected dialog width ${dialogFacts.width}`)
    assert.equal(dialogFacts.startDisabled, true, 'Start is disabled without a selected worktree')
    assert.equal(dialogFacts.selectDisabled, true, 'worktree select is disabled without worktree-manager')
    assert.match(dialogFacts.text, /New Subagent/u)
    assert.match(dialogFacts.text, /Current session/u)
    assert.doesNotMatch(dialogFacts.text, /session-[0-9a-f]{8}/u, 'dialog must not expose the raw session id')
    assert.match(dialogFacts.text, /dsh-worktree-manager is not loaded/u)
    await dialog.locator('textarea').fill('Prepare a deterministic compatibility result')
    assert.equal(await dialog.getByRole('button', { name: 'Start Subagent' }).isDisabled(), true)
    await screenshot('01-dialog', 'New Subagent dialog in real DSH Web: native layer-2 surface, no raw session id, Start disabled without worktree-manager')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden', timeout: 5000 })
    note('Composer entry opens the New Subagent dialog; the native layer-2 token resolves in the real page and the raw session id is hidden')

    // 2. A real coordinator model turn calls start_subagent. The mock model
    // only chooses the tool; DSH executes the real Host tool and native runtime.
    assert.ok(slowMs >= 12000, 'run with --slow-ms >= 12000 so the child stays active for UI controls')
    await sendMainPrompt(page, '[MOCK:SUBAGENT] Start one tracked compatibility child.')
    const rows = visibleRows(page)
    await rows.first().waitFor({ state: 'visible', timeout: 20000 })
    await page.locator('.dsm-badge').waitFor({ state: 'visible', timeout: 10000 })
    assert.equal((await page.locator('.dsm-badge').innerText()).trim(), '1')
    note('A coordinator tool call launched a native child; the native Subagents activity and the active-session badge both show it')

    // 3. After the first turn a real Session row exists; its hover + opens the
    // same dialog and carries that Session title.
    const sessionRow = page.locator('[data-row-key^="session:"]').first()
    await sessionRow.hover()
    const rowAction = page.locator('.dsm-row-action').first()
    await rowAction.waitFor({ state: 'visible', timeout: 5000 })
    await rowAction.click()
    await dialog.waitFor({ state: 'visible', timeout: 5000 })
    const rowDialogText = await dialog.innerText()
    assert.match(rowDialogText, /Session：Activity lab/u)
    assert.doesNotMatch(rowDialogText, /session-[0-9a-f]{8}/u)
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden', timeout: 5000 })
    note('The hover + on an existing Session row opens the dialog with that Session title and no raw id')

    // 4. Native Subagents hover card gets the live plugin record from the API.
    await rows.first().hover()
    await waitDetails(page, ['Subagent · Running', 'Task status: In progress', 'Worktree: Not isolated', 'Task: Compatibility child', 'Dispatch: subagent-', 'Stop'])
    let text = await visibleDetailsText(page)
    const dispatchId = text.match(/Dispatch: (subagent-[0-9a-f-]+)/u)?.[1]
    assert.ok(dispatchId, 'details must show the dispatch id')
    let records = await listRecords(page)
    assert.equal(records.length, 1)
    assert.equal(records[0].id, dispatchId)
    assert.equal(records[0].status, 'running')
    assert.equal(records[0].taskStatus, 'in_progress')
    assert.equal(records[0].active, true)
    assert.equal(records[0].worktreePath, null)
    await screenshot('02-running-hover', 'Native Subagents hover card shows the plugin record: Running, task In progress, dispatch id and Stop')

    // 5. Hard stop through the real hover-detail button and Host route.
    await page.locator('.dsm-details').filter({ visible: true }).getByRole('button', { name: 'Stop' }).click()
    await waitDetails(page, ['Subagent · Canceled', 'Task status: Canceled', 'Retry', 'Archive'])
    records = await listRecords(page)
    assert.equal(records.length, 1)
    assert.equal(records[0].id, dispatchId)
    assert.equal(records[0].status, 'canceled')
    assert.equal(records[0].taskStatus, 'canceled')
    assert.equal(records[0].active, false)
    await screenshot('03-stopped-hover', 'Stop clicked in native hover details: record canceled, Retry and Archive appear')

    // 6. Retry through the hover action creates a linked native child.
    await page.locator('.dsm-details').filter({ visible: true }).getByRole('button', { name: 'Retry' }).click()
    records = await waitForRecords(page, rows => rows.some(record => record.retryOf === dispatchId
      && record.status === 'running' && record.taskStatus === 'in_progress' && record.active === true), 10000, true)
    assert.equal(records.length, 2)
    const oldRecord = records.find(record => record.id === dispatchId)
    const newRecord = records.find(record => record.retryOf === dispatchId)
    assert.ok(newRecord, 'retry must create a record linked with retryOf')
    assert.equal(oldRecord.status, 'canceled')
    assert.equal(newRecord.status, 'running')
    assert.equal(newRecord.taskStatus, 'in_progress')
    assert.equal(newRecord.attempt, 2)
    assert.equal(newRecord.active, true)
    assert.notEqual(newRecord.childSessionId, oldRecord.childSessionId)

    // Reload for fresh native hover state. Both real child Sessions remain in
    // the native Subagents list; the retried row has the new dispatch details.
    await reloadAndWait(page)
    const reloadedRows = visibleRows(page)
    await reloadedRows.nth(1).waitFor({ state: 'visible', timeout: 15000 })
    assert.equal(await reloadedRows.count(), 2, 'native Subagents list should show old and retried children')
    await page.locator('.dsm-badge').waitFor({ state: 'visible', timeout: 10000 })
    assert.equal((await page.locator('.dsm-badge').innerText()).trim(), '1')
    // Native ordering puts active rows ahead of settled rows.
    await reloadedRows.nth(0).hover()
    await waitDetails(page, ['Subagent · Running', 'Task status: In progress', `Dispatch: ${newRecord.id}`, 'Stop'])
    await screenshot('04-retry-running', 'Retry created and persisted a second native child; the active row shows Running with a new dispatch id')

    // 7. Archive the settled old record through hover. Only the plugin details
    // disappear; the native child Session remains listed with its native card.
    await reloadAndWait(page)
    const rowsBeforeArchive = visibleRows(page)
    await rowsBeforeArchive.nth(1).waitFor({ state: 'visible', timeout: 15000 })
    // Active retried row is first; the canceled original is the settled row below it.
    await rowsBeforeArchive.nth(1).hover()
    await waitDetails(page, ['Subagent · Canceled', `Dispatch: ${dispatchId}`, 'Archive'])
    await page.locator('.dsm-details').filter({ visible: true }).getByRole('button', { name: 'Archive' }).click()
    records = await waitForRecords(page, rows => rows.every(record => record.id !== dispatchId), 10000)
    assert.equal(records.length, 1)
    assert.equal(records[0].id, newRecord.id)
    const all = await listRecords(page, true)
    const archived = all.find(record => record.id === dispatchId)
    assert.ok(archived?.archivedAt, 'archived record remains readable with includeArchived')
    assert.equal(archived.status, 'canceled')
    await reloadAndWait(page)
    const rowsAfterArchive = visibleRows(page)
    await rowsAfterArchive.nth(1).waitFor({ state: 'visible', timeout: 15000 })
    assert.equal(await rowsAfterArchive.count(), 2, 'archive hides the plugin record, not the native child session')
    await rowsAfterArchive.nth(1).hover()
    await page.getByText('Name: compat-child', { exact: true }).waitFor({ state: 'visible', timeout: 5000 })
    await page.waitForTimeout(400)
    const archivedCardHasDetails = await page.locator('.dsm-details').filter({ visible: true }).count()
    assert.equal(archivedCardHasDetails, 0, 'archived record adds no plugin details to its native row')
    await screenshot('05-archived-old', 'After Archive the old native child is still listed; its hover card shows only native details')

    // 8. The retried child finishes through the real native runtime; the
    // completion event settles the plugin record and is visible in hover.
    const newId = newRecord.id
    records = await waitForRecords(page, rows => rows.some(record =>
      record.id === newId && record.status === 'done' && record.taskStatus === 'completed'
      && record.active === false && typeof record.resultSummary === 'string'), slowMs + 20000)
    const completed = records.find(record => record.id === newId)
    assert.equal(completed.taskStatus, 'completed')
    assert.equal(completed.stopReason, 'completed')
    assert.equal(completed.active, false)
    assert.equal(completed.attempt, 2)
    assert.match(completed.resultSummary ?? '', /deterministic mock/u)
    await reloadAndWait(page)
    const rowsBeforeCompletionHover = visibleRows(page)
    await rowsBeforeCompletionHover.nth(1).waitFor({ state: 'visible', timeout: 15000 })
    await page.locator('.dsm-badge').waitFor({ state: 'hidden', timeout: 10000 })
    // Both rows are settled now; newest-first puts the retried child first.
    await rowsBeforeCompletionHover.nth(0).hover()
    await waitDetails(page, ['Subagent · Done', 'Task status: Completed', 'Result:', 'Archive'])
    text = await visibleDetailsText(page)
    assert.match(text, new RegExp(`Dispatch: ${newId}`, 'u'))
    assert.ok(!text.includes('Stop'))
    await screenshot('06-completed-hover', 'Retried child completed natively: record auto-settled to Done / Completed and shows the result summary')
    note('Real coordinator tool call created a native child; Stop, Retry and Archive were clicked in the native hover card; completion auto-settled the retried record')
  },
}
