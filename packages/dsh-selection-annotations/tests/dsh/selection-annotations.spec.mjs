/** Real DSH Web scenario: + directly left of selection, floating comment pill with one arrow and
 * hover shortcut help, saved cards inside the composer top, and native composer send carrying them. */
import assert from 'node:assert/strict'

function mainComposer(page) {
  return page.getByRole('textbox', {
    name: /Message or run a task|Describe what you want to build|发消息或创建任务|描述你想构建/,
  }).and(page.locator('[data-composer-input="true"]:not([data-sidebar-right-session] *)')).first()
}

async function dismissFirstRun(page) {
  const button = page.getByRole('button', { name: /^(Continue|继续)$/ })
  try {
    await button.first().waitFor({ state: 'visible', timeout: 2000 })
    await button.first().click()
  } catch {
    // A fresh test profile does not always show the optional first-run notice.
  }
}

async function pickSourceText(page) {
  return page.evaluate(() => {
    const sources = [...document.querySelectorAll('[data-chat-flow-kind="assistant"] [data-text-interaction-source], [data-chat-flow-kind="assistant-step"] [data-text-interaction-source]')]
      .filter(element => {
        const rect = element.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0 && rect.bottom > 40 && rect.top < window.innerHeight - 200
      })
    const source = sources.find(element => (element.textContent ?? '').trim().length >= 16)
    if (source === undefined) return null
    const walker = document.createTreeWalker(source, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode()) !== null) {
      const text = node.textContent ?? ''
      const start = text.search(/\S/u)
      if (start === -1 || text.trim().length < 8) continue
      // Start a little way into the line so the selection begins mid-line, like a typical phrase selection.
      let phraseStart = Math.max(start, Math.min(text.length - 8, 14))
      while (phraseStart < text.length && /\s/u.test(text[phraseStart])) phraseStart += 1
      if (text.length - phraseStart < 8) phraseStart = start
      const range = document.createRange()
      range.setStart(node, phraseStart)
      range.setEnd(node, Math.min(text.length, phraseStart + Math.max(8, Math.min(22, text.length - phraseStart))))
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      const rect = range.getBoundingClientRect()
      return {
        quote: selection.toString(),
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        sourceLeft: source.getBoundingClientRect().left,
      }
    }
    return null
  })
}

async function selectUserMessageText(page) {
  return page.evaluate(() => {
    const source = [...document.querySelectorAll('[data-chat-flow-kind="user"] [data-text-interaction-source]')]
      .find(element => {
        const rect = element.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0 && (element.textContent ?? '').trim().length >= 8
      })
    if (source === undefined) return null
    const walker = document.createTreeWalker(source, NodeFilter.SHOW_TEXT)
    let node
    while ((node = walker.nextNode()) !== null) {
      const text = node.textContent ?? ''
      const start = text.search(/\S/u)
      if (start === -1 || text.trim().length < 8) continue
      const range = document.createRange()
      range.setStart(node, start)
      range.setEnd(node, Math.min(text.length, start + Math.min(20, text.trim().length)))
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      return { quote: selection.toString() }
    }
    return null
  })
}

async function selectForNewAnnotation(page) {
  const picked = await pickSourceText(page)
  assert.ok(picked !== null && picked.quote.length >= 2, 'a settled assistant text source was selectable')
  await page.locator('.dsh-sa-plus').waitFor({ state: 'visible', timeout: 10000 })
  await page.waitForFunction(() => {
    const element = document.querySelector('.dsh-sa-plus')
    if (element === null) return false
    const rect = element.getBoundingClientRect()
    return Math.abs(rect.width - 20) < 0.05 && Math.abs(rect.height - 20) < 0.05
  }, undefined, { timeout: 5000 })
  return picked
}

async function userTexts(page) {
  return page.evaluate(() => [...document.querySelectorAll('[data-chat-flow-kind="user"]')]
    .map(element => (element.textContent ?? '').replace(/\s+/gu, ' ').trim()))
}

async function watchComposer(page) {
  await page.evaluate(() => {
    const card = document.querySelector('[data-composer-card]')
    const input = card?.querySelector('[data-composer-input="true"]')
    const samples = []
    window.__saComposerSamples = samples
    window.__saComposerObserver?.disconnect()
    const read = () => {
      const value = (input?.innerText ?? input?.textContent ?? '').trim()
      if (value !== '') samples.push(value)
    }
    read()
    const observer = new MutationObserver(read)
    if (card !== null) observer.observe(card, { subtree: true, childList: true, characterData: true, attributes: true })
    window.__saComposerObserver = observer
  })
}

async function composerSamples(page) {
  return page.evaluate(() => {
    window.__saComposerObserver?.disconnect()
    return window.__saComposerSamples ?? []
  })
}

function assertNoJsonFlash(samples, context) {
  assert.ok(samples.length > 0, `${context}: composer observer captured the typed draft`)
  for (const sample of samples) {
    assert.ok(!sample.includes('# Response annotations:') && !sample.includes('<response-annotations>') && !sample.includes('"text":'),
      `${context}: composer must never visibly contain the structured JSON block: ${JSON.stringify(samples)}`)
  }
}

async function waitForTooltip(page, state) {
  await page.waitForFunction((wanted) => {
    const element = document.querySelector('.dsh-sa-tip[role="tooltip"]')
    return wanted === 'visible'
      ? element !== null && getComputedStyle(element).visibility === 'visible' && getComputedStyle(element).opacity === '1'
      : element === null
  }, state, { timeout: 3000 })
}

export default {
  id: 'selection-annotations',
  feature: 'selection-annotations',
  covers: ['selection-annotations'],
  timeoutMs: 180000,
  async run({ page, screenshot, note }) {
    await dismissFirstRun(page)
    const composer = mainComposer(page)
    await composer.waitFor({ state: 'visible', timeout: 25000 })
    await composer.fill('Selection annotation lab: reply with a short paragraph so I can annotate a sentence.')
    await page.keyboard.press('Enter')

    // Wait for a settled assistant markdown source exposed by DSH's Chat view.
    await page.waitForFunction(() => {
      const sources = [...document.querySelectorAll('[data-chat-flow-kind="assistant"] [data-text-interaction-source], [data-chat-flow-kind="assistant-step"] [data-text-interaction-source]')]
      return sources.some(element => (element.textContent ?? '').trim().length >= 16)
    }, undefined, { timeout: 40000 })
    await page.waitForTimeout(400)
    assert.equal((await userTexts(page)).length, 1, 'one prompt was sent before annotating')

    // The + entry is only for assistant/model replies, never for the user's own messages.
    const userSelection = await selectUserMessageText(page)
    assert.ok(userSelection !== null && userSelection.quote.length >= 2, 'the user message was selectable')
    await page.waitForTimeout(400)
    assert.equal(await page.locator('.dsh-sa-plus').count(), 0, 'selecting text in a user reply must not offer the annotation +')
    assert.equal(await page.locator('.dsh-sa-number').count(), 0)
    note('Selecting text in a user message never shows the annotation +; only settled assistant replies are annotatable.')

    // Keep a draft in the composer; selecting and annotating must not change it.
    await composer.fill('Draft stays here')
    const picked = await selectForNewAnnotation(page)
    const geometry = await page.locator('.dsh-sa-plus').evaluate(element => {
      const rect = element.getBoundingClientRect()
      return { left: rect.left, right: rect.right, width: rect.width, height: rect.height }
    })
    assert.equal(geometry.width, 20)
    assert.equal(geometry.height, 20)
    assert.ok(picked.left - geometry.right >= 3 && picked.left - geometry.right <= 10,
      `+ should sit directly left of the first selected character: ${JSON.stringify({ geometry, picked })}`)
    assert.ok(await page.getByText(/^(Quote text|引用文本)$/u).count() > 0, 'native Quote text action remains rendered')
    const sideConversation = page.getByText(/^(Side conversation|侧聊)$/u, { exact: true })
    if (await sideConversation.count() > 0) {
      const sideBox = await sideConversation.first().boundingBox()
      assert.ok(sideBox !== null, 'native Side conversation action has a box')
      assert.ok(sideBox.x > geometry.right + 20, 'the native action bar and the + do not overlap')
      note('Native Quote text and Side conversation both remain; the + sits directly left of the selected text, separate from the native actions.')
    } else {
      note('Native Quote text remains; Side conversation was not installed in this test profile.')
    }
    await screenshot('01-plus-before-selection', 'Selected assistant text: 20px + directly left of the first selected character; native actions untouched')
    note('Selection shows a 20px neutral + directly left of the first selected character; DSH native actions stay available.')

    // Clicking + puts a numbered badge at the end of the selection and floats the comment pill above it.
    await page.locator('.dsh-sa-plus').click()
    const editor = page.locator('.dsh-sa-float .dsh-sa-editor__input')
    await editor.waitFor({ state: 'visible', timeout: 8000 })
    assert.ok(await editor.evaluate(element => element === document.activeElement), 'the floating comment field receives focus')
    assert.equal((await page.locator('.dsh-sa-number').first().textContent())?.trim(), '1')
    assert.equal((await composer.textContent())?.trim(), 'Draft stays here')
    const popup = await page.locator('.dsh-sa-float').boundingBox()
    assert.ok(popup !== null, 'the floating comment pill has a box')
    assert.ok(popup.y + popup.height <= picked.top + 2,
      `the comment pill floats above the selected text: ${JSON.stringify({ popup, picked })}`)
    assert.ok(popup.width >= 280 && popup.width <= 300, `the comment pill is compact, not a large overlay: ${JSON.stringify(popup)}`)
    assert.ok(popup.height <= 48, `the single-line comment pill stays compact: ${JSON.stringify(popup)}`)
    const badge = await page.locator('.dsh-sa-number').first().boundingBox()
    assert.ok(badge !== null, 'the numbered annotation badge has a box')
    assert.ok(badge.x - picked.right >= 1 && badge.x - picked.right <= 8,
      `the annotation number sits at the end of the selected text: ${JSON.stringify({ badge, picked })}`)
    const placement = await page.evaluate(() => {
      const card = document.querySelector('[data-composer-card]')
      const floating = document.querySelector('.dsh-sa-float')
      return {
        inComposerCard: card !== null && floating !== null && card.contains(floating),
        inOverlay: floating !== null && floating.closest('.dsh-sa-overlay-root') !== null,
        editorButtons: floating === null ? -1 : floating.querySelectorAll('button').length,
        trayCount: document.querySelectorAll('.dsh-sa-tray').length,
        highlightMarks: document.querySelectorAll('.dsh-sa-mark').length,
      }
    })
    assert.equal(placement.inComposerCard, false, 'a new comment is not edited inside the composer')
    assert.equal(placement.inOverlay, true, 'the comment pill lives in the transcript overlay')
    assert.equal(placement.editorButtons, 1, 'the comment pill has exactly one arrow button, not Add/Send buttons')
    assert.equal(placement.trayCount, 1, 'the annotation block is generated in the composer immediately when + is pressed')
    await page.locator('[data-dsh-sa-card]').first().waitFor({ state: 'visible', timeout: 5000 })
    const initialGeneratedCard = await page.locator('[data-dsh-sa-card]').first().innerText()
    const initialQuoteNeedle = picked.quote.replace(/\s+/gu, ' ').trim().slice(0, 6)
    assert.ok(initialGeneratedCard.includes(initialQuoteNeedle),
      `the immediate composer block already quotes the selection with no comment typed: ${JSON.stringify({ initialGeneratedCard, initialQuoteNeedle })}`)
    assert.equal(placement.highlightMarks, 0, 'no blue highlight layer is drawn over the selected text')
    await screenshot('02-floating-comment-pill', 'Clicking + floats a pill above the selection with one circular arrow; the number sits at the selection end')

    // Hovering the single arrow reveals how to Add (Enter) and Send (Cmd/Ctrl+Enter).
    const send = page.locator('.dsh-sa-float .dsh-sa-send')
    assert.equal(await page.locator('.dsh-sa-tip[role="tooltip"]').count(), 0, 'shortcut help is hidden until hover')
    await send.hover()
    await waitForTooltip(page, 'visible')
    const tip = page.locator('.dsh-sa-tip[role="tooltip"]')
    const tipText = (await tip.innerText()).replace(/\s+/gu, ' ').trim()
    assert.match(tipText, /Add/u)
    assert.match(tipText, /Send/u)
    assert.match(tipText, /Enter/u)
    assert.match(tipText, /(⌘|Cmd|Ctrl)\s*Enter/u)
    const tipBox = await tip.boundingBox()
    const sendBox = await send.boundingBox()
    assert.ok(tipBox !== null && sendBox !== null && tipBox.y + tipBox.height <= sendBox.y + 2,
      `the shortcut popup floats above the arrow: ${JSON.stringify({ tipBox, sendBox })}`)
    await screenshot('03-arrow-hover-help', 'Hovering the single arrow explains Enter to add and Cmd/Ctrl+Enter to send')
    await page.mouse.move(8, 8)
    await waitForTooltip(page, 'hidden')
    note('The floating comment pill has one arrow button; hovering it shows Add (Enter) / Send (Cmd/Ctrl+Enter) help and moving away hides it.')

    // Enter commits the comment into a compact saved card inside the top of the composer.
    await editor.fill('annotation one')
    await screenshot('04-comment-typed', 'The comment is typed in the floating pill above the highlighted, numbered selection')
    await page.keyboard.press('Enter')
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    const pills = page.locator('[data-dsh-sa-card]')
    await pills.first().waitFor({ state: 'visible', timeout: 5000 })
    assert.equal(await pills.count(), 1)
    assert.match(await pills.first().innerText(), /annotation one/u)
    assert.equal((await composer.textContent())?.trim(), 'Draft stays here')
    const trayLayout = await page.evaluate(() => {
      const card = document.querySelector('[data-composer-card]')
      const tray = card?.querySelector('.dsh-sa-tray')
      if (!(card instanceof HTMLElement) || !(tray instanceof HTMLElement)) return null
      const cardRect = card.getBoundingClientRect()
      const trayRect = tray.getBoundingClientRect()
      return {
        inside: card.contains(tray),
        trayTop: trayRect.top,
        trayBottom: trayRect.bottom,
        trayHeight: trayRect.height,
        cardTop: cardRect.top,
        cardBottom: cardRect.bottom,
        paddingTop: Number.parseFloat(getComputedStyle(card).paddingTop),
        hasInlineEditor: tray.querySelector('textarea, .dsh-sa-editor') !== null,
      }
    })
    assert.ok(trayLayout !== null, 'the composer card contains the saved-card tray')
    assert.equal(trayLayout.inside, true)
    assert.ok(trayLayout.trayTop >= trayLayout.cardTop && trayLayout.trayBottom < trayLayout.cardBottom,
      `the saved card renders inside the top of the composer: ${JSON.stringify(trayLayout)}`)
    assert.ok(trayLayout.paddingTop >= trayLayout.trayHeight + 8, `the composer card reserves space for the tray: ${JSON.stringify(trayLayout)}`)
    assert.equal(trayLayout.hasInlineEditor, false, 'the composer only lists saved cards; editing happens in the floating pill')
    assert.equal(await page.locator('.dsh-sa-mark').count(), 0, 'committed annotations keep only their numbered badge, without blue highlights')
    await screenshot('05-saved-card-in-composer', 'Enter closed the pill and added a compact numbered card inside the composer top; draft untouched')

    // Native composer send arrow: annotation + typed prompt go out as one message.
    await watchComposer(page)
    await page.locator('[data-composer-card] button[aria-busy]:not([aria-haspopup])').click()
    await page.waitForFunction(() => {
      const users = [...document.querySelectorAll('[data-chat-flow-kind="user"]')]
      return document.querySelector('.dsh-sa-tray') === null
        && users.some(element => {
          const text = element.textContent ?? ''
          return text.includes('annotation one') && text.includes('Draft stays here')
        })
    }, undefined, { timeout: 20000 })
    const afterNativeSend = await userTexts(page)
    assert.equal(afterNativeSend.length, 2, 'the annotation + draft went out as one ordinary user message')
    const sentMessage = afterNativeSend.at(-1)
    assert.ok(sentMessage.indexOf('annotation one') < sentMessage.indexOf('Draft stays here'),
      `annotations precede the typed prompt: ${sentMessage}`)
    assert.equal((await composer.textContent())?.trim(), '', 'the composer sends and clears the draft as usual')
    assert.equal(await page.locator('.dsh-sa-number').count(), 0, 'sent annotations clear their markers and cards')
    const firstSent = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('[data-dsh-sa-sent]')]
      const last = nodes.at(-1)
      const bubble = last?.closest('[data-message-bubble]')
      return {
        count: nodes.length,
        cards: last?.querySelectorAll('[data-dsh-sa-sent-card]').length ?? 0,
        text: last?.textContent ?? '',
        bubbleBackground: bubble === null || bubble === undefined ? null : getComputedStyle(bubble).backgroundColor,
        rawMarkupVisible: document.body.innerText.includes('<response-annotations>') || document.body.innerText.includes('# Response annotations:'),
      }
    })
    assert.equal(firstSent.count, 1, 'the sent message contains one parsed annotation component')
    assert.equal(firstSent.cards, 1, 'the sent annotation renders as a Codex-style card')
    assert.match(firstSent.text, /annotation one/u)
    assert.match(firstSent.text, /“plete\. This DSH compat/u)
    assert.equal(firstSent.rawMarkupVisible, false, 'the structured header/tag/JSON is not shown as raw text')
    assert.ok(firstSent.bubbleBackground === 'rgba(0, 0, 0, 0)' || firstSent.bubbleBackground === 'transparent',
      `the default colored user bubble is removed around the annotation card: ${firstSent.bubbleBackground}`)
    assertNoJsonFlash(await composerSamples(page), 'send-arrow with typed prompt')
    await screenshot('06-native-send-with-annotations', 'The native composer send arrow posts the annotation together with the typed draft as one message')
    note('The native composer send arrow carries saved annotations in front of the typed prompt in one message and clears the tray.')

    // Collect two annotations with Enter / arrow click; clicking a saved card reopens the floating pill.
    await page.waitForTimeout(700)
    await composer.fill('Second draft stays')
    const pickedTwo = await selectForNewAnnotation(page)
    await page.locator('.dsh-sa-plus').click()
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').waitFor({ state: 'visible', timeout: 8000 })
    assert.equal((await composer.textContent())?.trim(), 'Second draft stays')
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').fill('annotation two')
    await page.locator('.dsh-sa-float .dsh-sa-send').click()
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    await page.locator('[data-dsh-sa-card]').first().waitFor({ state: 'visible', timeout: 5000 })
    assert.equal((await composer.textContent())?.trim(), 'Second draft stays', 'clicking the arrow adds without sending or changing the draft')

    await selectForNewAnnotation(page)
    await page.locator('.dsh-sa-plus').click()
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').waitFor({ state: 'visible', timeout: 8000 })
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').fill('annotation three')
    await page.keyboard.press('Enter')
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    await page.waitForFunction(() => document.querySelectorAll('[data-dsh-sa-card]').length === 2, undefined, { timeout: 5000 })
    assert.equal((await composer.textContent())?.trim(), 'Second draft stays')
    const cards = await page.locator('[data-dsh-sa-card]').allInnerTexts()
    assert.ok(cards.some(text => text.includes('annotation two')) && cards.some(text => text.includes('annotation three')), JSON.stringify(cards))
    await screenshot('07-two-cards-in-composer', 'Two numbered saved annotation cards sit inside the composer top; the draft is untouched')

    // Rapid repeated clicks must not cancel scrolling or open the pill at a stale position.
    await page.locator('[data-dsh-sa-card] .dsh-sa-pill__main').first().evaluate(element => {
      element.click()
      element.click()
      element.click()
    })
    const savedEditor = page.locator('.dsh-sa-float .dsh-sa-editor__input')
    await savedEditor.waitFor({ state: 'visible', timeout: 5000 })
    assert.equal(await savedEditor.inputValue(), 'annotation two')
    const reopened = await page.locator('.dsh-sa-float').boundingBox()
    assert.ok(reopened !== null && reopened.y + reopened.height <= pickedTwo.top + 2,
      `clicking a saved card reopens the comment pill above its selection: ${JSON.stringify({ reopened, pickedTwo })}`)
    assert.equal(await page.locator('.dsh-sa-float--edit').count(), 1, 'reopening a generated annotation uses the second-time edit card layout')
    assert.equal(await page.locator('.dsh-sa-float button').count(), 3, 'the saved-annotation edit card offers delete, cancel and save controls')
    assert.equal(await page.locator('.dsh-sa-float .dsh-sa-icon-btn--danger').count(), 1)
    assert.match(await page.locator('.dsh-sa-float .dsh-sa-btn--quiet').innerText(), /^(Cancel|取消)$/u)
    assert.match(await page.locator('.dsh-sa-float .dsh-sa-btn--primary').innerText(), /^(Save|保存)$/u)
    await screenshot('08-saved-card-edit-controls', 'Clicking a generated annotation block opens the second-time edit card with delete, Cancel and Save controls')
    // Save closes the edit card without changing the comment.
    await page.locator('.dsh-sa-float .dsh-sa-btn--primary').click()
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    assert.match(await page.locator('[data-dsh-sa-card]').first().innerText(), /annotation two/u)
    // Reopen, modify the comment, then Cancel: edits are discarded and the saved card stays.
    await page.locator('[data-dsh-sa-card] .dsh-sa-pill__main').first().click()
    await savedEditor.waitFor({ state: 'visible', timeout: 5000 })
    assert.equal(await savedEditor.inputValue(), 'annotation two')
    await savedEditor.fill('annotation two changed')
    await page.locator('.dsh-sa-float .dsh-sa-btn--quiet').click()
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    const afterCancel = await page.locator('[data-dsh-sa-card]').first().innerText()
    assert.match(afterCancel, /annotation two/u)
    assert.ok(!afterCancel.includes('annotation two changed'), 'Cancel discards uncommitted comment edits')
    // Reopen again for the accelerated quick-send test.
    await page.locator('[data-dsh-sa-card] .dsh-sa-pill__main').first().click()
    await savedEditor.waitFor({ state: 'visible', timeout: 5000 })
    assert.equal(await savedEditor.inputValue(), 'annotation two')
    note('Reopening an already-generated annotation shows the second-time edit card with delete, Cancel and Save; Save closes, Cancel discards comment edits and keeps the saved block.')

    const beforeQuickSend = (await userTexts(page)).length
    const modifier = await page.evaluate(() => /Mac|iPod|iPhone|iPad/u.test(navigator.platform) ? 'Meta' : 'Control')
    await watchComposer(page)
    await savedEditor.focus()
    await page.keyboard.press(`${modifier}+Enter`)
    await page.waitForFunction((count) => {
      const users = [...document.querySelectorAll('[data-chat-flow-kind="user"]')]
      return document.querySelector('.dsh-sa-tray') === null && document.querySelector('.dsh-sa-float') === null && users.length === count + 1
        && (users.at(-1).textContent ?? '').includes('annotation three')
    }, beforeQuickSend, { timeout: 20000 })
    const quickMessage = (await userTexts(page)).at(-1)
    assert.ok(quickMessage.includes('annotation two') && quickMessage.includes('annotation three'), quickMessage)
    assert.ok(!quickMessage.includes('Second draft stays'), 'Cmd/Ctrl+Enter on the saved edit card sends only the annotations')
    assert.equal((await composer.textContent())?.trim(), 'Second draft stays', 'quick-sending annotations does not touch the draft')
    assertNoJsonFlash(await composerSamples(page), 'quick send from the arrow')
    assert.equal(await page.locator('.dsh-sa-number').count(), 0)
    const quickSent = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('[data-dsh-sa-sent]')]
      const last = nodes.at(-1)
      return { cards: last?.querySelectorAll('[data-dsh-sa-sent-card]').length ?? 0, text: last?.textContent ?? '' }
    })
    assert.equal(quickSent.cards, 2, 'a quick-sent batch renders two annotation cards in the same sent message')
    assert.match(quickSent.text, /annotation two/u)
    assert.match(quickSent.text, /annotation three/u)
    await screenshot('09-quick-send-draft-intact', 'Cmd/Ctrl+Enter on the arrow sends the saved annotations immediately; the composer draft remains')
    note('Clicking the arrow on a new annotation saves it; Cmd/Ctrl+Enter on the saved edit card sends all saved annotations immediately through the Session conversation scope while the composer draft stays intact.')

    // Native composer Enter also carries a later annotation with the typed draft.
    await page.waitForTimeout(1000)
    await selectForNewAnnotation(page)
    await page.locator('.dsh-sa-plus').click()
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').waitFor({ state: 'visible', timeout: 8000 })
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').fill('annotation four')
    await page.keyboard.press('Enter')
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    await page.locator('[data-dsh-sa-card]').first().waitFor({ state: 'visible', timeout: 5000 })
    const beforeEnterCount = (await userTexts(page)).length
    await watchComposer(page)
    await composer.click()
    await page.keyboard.press('Enter')
    await page.waitForFunction((count) => {
      const users = [...document.querySelectorAll('[data-chat-flow-kind="user"]')]
      return document.querySelector('.dsh-sa-tray') === null && users.length === count + 1
        && (users.at(-1).textContent ?? '').includes('annotation four')
        && (users.at(-1).textContent ?? '').includes('Second draft stays')
    }, beforeEnterCount, { timeout: 20000 })
    const enterMessage = (await userTexts(page)).at(-1)
    assert.ok(enterMessage.indexOf('annotation four') < enterMessage.indexOf('Second draft stays'), enterMessage)
    assert.equal((await composer.textContent())?.trim(), '', 'the native Enter send clears the composer as usual')
    assertNoJsonFlash(await composerSamples(page), 'Enter in the composer with typed prompt')
    note('Pressing Enter in the composer also carries a saved annotation together with the typed draft as one ordinary message.')

    // With annotations and no typed prompt, the composer send arrow stays active and sends them alone.
    await page.waitForTimeout(1000)
    await selectForNewAnnotation(page)
    await page.locator('.dsh-sa-plus').click()
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').waitFor({ state: 'visible', timeout: 8000 })
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').fill('annotation five')
    await page.keyboard.press('Enter')
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    await page.locator('[data-dsh-sa-card]').first().waitFor({ state: 'visible', timeout: 5000 })
    assert.equal((await composer.textContent())?.trim(), '', 'the prompt remains empty while only an annotation is staged')
    const arrow = page.locator('[data-composer-card] button[aria-busy]:not([aria-haspopup])')
    assert.equal(await arrow.evaluate(element => getComputedStyle(element).opacity), '1', 'the composer send arrow looks active with annotations only')
    await screenshot('10-annotations-only-ready', 'With annotations and an empty prompt the composer keeps its placeholder and active send arrow')
    const beforeOnlyCount = (await userTexts(page)).length
    const arrowBox = await arrow.boundingBox()
    assert.ok(arrowBox !== null, 'the composer send arrow has a box')
    await watchComposer(page)
    await page.mouse.click(arrowBox.x + arrowBox.width / 2, arrowBox.y + arrowBox.height / 2)
    await page.waitForFunction((count) => {
      const users = [...document.querySelectorAll('[data-chat-flow-kind="user"]')]
      return document.querySelector('.dsh-sa-tray') === null && users.length === count + 1
        && (users.at(-1).textContent ?? '').includes('annotation five')
    }, beforeOnlyCount, { timeout: 20000 })
    assert.equal((await composer.textContent())?.trim(), '', 'sending annotations only leaves the composer empty')
    const onlySamples = await composerSamples(page)
    assert.ok(onlySamples.every(sample => !sample.includes('# Response annotations:') && !sample.includes('<response-annotations>') && !sample.includes('"text":')),
      `annotation-only send never flashes JSON into the composer: ${JSON.stringify(onlySamples)}`)
    note('With no typed prompt, the composer send arrow stays active and sends the saved annotations alone through the native input machine.')

    // A numbered badge tracks its text while the transcript scrolls, without a visible highlight.
    await page.waitForTimeout(1000)
    await composer.fill('Scroll keep draft')
    const pickedSix = await selectForNewAnnotation(page)
    await page.locator('.dsh-sa-plus').click()
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').waitFor({ state: 'visible', timeout: 8000 })
    await page.locator('[data-dsh-sa-card]').first().waitFor({ state: 'visible', timeout: 5000 })
    assert.equal(await page.locator('[data-dsh-sa-card]').count(), 1, 'pressing + immediately generates the annotation block in the composer')
    const quoteNeedle = pickedSix.quote.replace(/\s+/gu, ' ').trim().slice(0, 6)
    const emptyCommentCard = await page.locator('[data-dsh-sa-card]').first().innerText()
    assert.ok(emptyCommentCard.includes(quoteNeedle), `the generated block quotes the selected text before any comment is written: ${JSON.stringify({ emptyCommentCard, quoteNeedle })}`)
    note('Pressing + immediately generates the annotation block (quoted text) in the composer even before an optional comment is written.')
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').fill('annotation six')
    // Clicking outside commits a freshly written comment and hides the pill.
    await page.mouse.click(720, 520)
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    await page.locator('[data-dsh-sa-card]').first().waitFor({ state: 'visible', timeout: 5000 })
    assert.equal((await composer.textContent())?.trim(), 'Scroll keep draft')
    assert.match(await page.locator('[data-dsh-sa-card]').first().innerText(), /annotation six/u)
    note('Clicking outside the floating pill hides it; a newly written comment is committed as a saved card instead of being lost.')

    // Hovering the numbered badge shows a content preview with the quote and comment.
    const badgeButton = page.locator('.dsh-sa-number').first()
    await badgeButton.hover()
    await page.waitForFunction(() => {
      const card = document.querySelector('.dsh-sa-hovercard')
      return card !== null && getComputedStyle(card).visibility === 'visible'
    }, undefined, { timeout: 3000 })
    const hoverContent = await page.locator('.dsh-sa-hovercard').innerText()
    assert.match(hoverContent, /annotation six/u, 'badge hover preview shows the comment')
    assert.ok(hoverContent.includes(quoteNeedle), `badge hover preview shows the quoted text: ${JSON.stringify({ hoverContent, quoteNeedle })}`)
    await screenshot('12-badge-hover-content', 'Hovering the numbered badge shows a content popup with the quote and comment')
    await page.mouse.move(8, 8)
    await page.waitForFunction(() => document.querySelector('.dsh-sa-hovercard') === null, undefined, { timeout: 3000 })
    note('Hovering a numbered badge shows its content popup (annotation number, quote and comment); moving away hides it.')

    // Clicking the numbered badge itself opens the editor immediately, and clicking outside hides it again.
    const scrollBeforeBadgeClick = await page.evaluate(() => {
      const badgeNode = document.querySelector('.dsh-sa-number')
      let scroller = badgeNode?.closest('[data-dsh-sa-layer]')?.parentElement ?? null
      return scroller === null ? null : { scrollTop: scroller.scrollTop }
    })
    await badgeButton.click()
    const badgeEditor = page.locator('.dsh-sa-float .dsh-sa-editor__input')
    await badgeEditor.waitFor({ state: 'visible', timeout: 5000 })
    assert.equal(await badgeEditor.inputValue(), 'annotation six')
    const scrollAfterBadgeClick = await page.evaluate(() => {
      const badgeNode = document.querySelector('.dsh-sa-number')
      const scroller = badgeNode?.closest('[data-dsh-sa-layer]')?.parentElement ?? null
      return scroller === null ? null : scroller.scrollTop
    })
    assert.ok(scrollBeforeBadgeClick !== null && scrollAfterBadgeClick !== null
      && Math.abs(scrollAfterBadgeClick - scrollBeforeBadgeClick.scrollTop) <= 2,
    'clicking the visible badge opens the editor immediately without scrolling')
    await page.mouse.click(720, 520)
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    assert.equal(await page.locator('[data-dsh-sa-card]').count(), 1, 'clicking outside a saved-card editor closes it and keeps the card')
    note('Clicking a numbered badge opens its floating editor immediately; clicking elsewhere hides the editor.')

    // A newly selected annotation becomes a composer block immediately, even without a comment;
    // clicking outside keeps that block and only closes the optional comment editor.
    await page.waitForTimeout(300)
    await selectForNewAnnotation(page)
    await page.locator('.dsh-sa-plus').click()
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').waitFor({ state: 'visible', timeout: 8000 })
    assert.equal(await page.locator('.dsh-sa-number').count(), 2, 'the provisional new annotation has a badge while editing')
    await page.waitForFunction(() => document.querySelectorAll('[data-dsh-sa-card]').length === 2, undefined, { timeout: 5000 })
    await page.mouse.click(720, 520)
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    assert.equal(await page.locator('.dsh-sa-number').count(), 2, 'clicking outside keeps the empty-comment annotation block and badge')
    assert.equal(await page.locator('[data-dsh-sa-card]').count(), 2)
    note('Even with no comment typed, selecting text with + generates a composer annotation block; clicking outside keeps it and only hides the editor.')
    await page.locator('[data-dsh-sa-card] .dsh-sa-pill__remove').last().click()
    await page.waitForFunction(() => document.querySelectorAll('[data-dsh-sa-card]').length === 1
      && document.querySelectorAll('.dsh-sa-number').length === 1, undefined, { timeout: 5000 })

    // The badge is attached to the scroller's own content layer, so scrolling moves it natively
    // (already aligned in the same task, before any JavaScript animation frame can run).
    const tracking = await page.evaluate(() => {
      const sources = [...document.querySelectorAll('[data-chat-flow-kind="assistant"] [data-text-interaction-source], [data-chat-flow-kind="assistant-step"] [data-text-interaction-source]')]
      const badge = document.querySelector('.dsh-sa-number')
      if (!(badge instanceof HTMLElement)) return { debug: 'no-badge' }
      const layer = badge.closest('[data-dsh-sa-layer]')
      const startBadge = badge.getBoundingClientRect()
      const badgeCenter = startBadge.top + startBadge.height / 2
      const source = sources.find(element => {
        const rect = element.getBoundingClientRect()
        return badgeCenter >= rect.top && badgeCenter <= rect.bottom + 12
      })
      if (source === undefined) {
        return { debug: 'no-source', badge: startBadge.toJSON(), sources: sources.map(element => ({ rect: element.getBoundingClientRect().toJSON(), text: (element.textContent ?? '').slice(0, 30) })) }
      }
      const scroller = layer?.parentElement ?? null
      if (scroller === null) return { debug: 'no-scroller', badge: startBadge.toJSON() }
      const beforeBadge = badge.getBoundingClientRect().top
      const beforeSource = source.getBoundingClientRect().top
      scroller.scrollTo({ top: Math.max(0, scroller.scrollTop - 80), behavior: 'instant' })
      const immediateBadge = badge.getBoundingClientRect().top
      const immediateSource = source.getBoundingClientRect().top
      return {
        beforeBadge, beforeSource, immediateBadge, immediateSource,
        layerAttached: layer !== null && layer.parentElement === scroller,
        display: getComputedStyle(badge).display,
        beforeAlign: beforeBadge - beforeSource, immediateAlign: immediateBadge - immediateSource,
      }
    })
    assert.ok(tracking !== null, 'the transcript has a scrollable container for the badge tracking check')
    assert.equal(tracking.layerAttached, true, 'the badge lives in a layer inside the transcript scroller')
    assert.notEqual(tracking.display, 'none', 'the badge stays visible while its text is in view')
    assert.ok(Math.abs(tracking.immediateAlign - tracking.beforeAlign) <= 2,
      `the badge moves natively with the scrolled text, already aligned in the same task: ${JSON.stringify(tracking)}`)
    await screenshot('10-badge-without-highlight', 'Only the numbered badge marks the annotation; scrolling no longer leaves a blue highlight layer')
    note('Blue highlight layers are gone; numbered badges live in the transcript scroller content layer and move natively with the page, already aligned in the same task as the scroll.')

    // Clicking a saved card scrolls the transcript to its badge first, then opens the floating pill there.
    const hidden = await page.evaluate(async () => {
      const normalize = (value) => (value ?? '').replace(/\s+/gu, ' ').trim()
      const sources = [...document.querySelectorAll('[data-chat-flow-kind="assistant"] [data-text-interaction-source], [data-chat-flow-kind="assistant-step"] [data-text-interaction-source]')]
      const flow = sources.at(-1)
      let scroller = flow?.parentElement ?? null
      while (scroller !== null) {
        const style = getComputedStyle(scroller)
        if ((style.overflowY === 'auto' || style.overflowY === 'scroll' || style.overflowY === 'overlay')
          && scroller.scrollHeight > scroller.clientHeight + 20) break
        scroller = scroller.parentElement
      }
      if (scroller === null) return null
      scroller.scrollTo({ top: 0, behavior: 'instant' })
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const badge = document.querySelector('.dsh-sa-number')
      const rect = badge?.getBoundingClientRect()
      const topElement = rect === undefined
        ? null
        : document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
      return {
        scrollTop: scroller.scrollTop,
        badgeTop: rect?.top ?? null,
        badgeDisplay: badge === null ? null : getComputedStyle(badge).display,
        hitBadge: topElement === badge || (topElement instanceof Element && topElement.closest('.dsh-sa-number') === badge),
        normalize: normalize('annotation six'),
      }
    })
    assert.ok(hidden !== null, 'transcript scroller is available for the reveal check')
    assert.equal(hidden.scrollTop, 0)
    assert.ok(hidden.badgeDisplay === 'none' || hidden.badgeTop > 500, `the badge is offscreen before clicking its card: ${JSON.stringify(hidden)}`)
    assert.equal(hidden.hitBadge, false, 'a badge scrolled behind the composer is covered by it and cannot paint over the input box')
    await page.locator('[data-dsh-sa-card]').first().click()
    const revealEditor = page.locator('.dsh-sa-float .dsh-sa-editor__input')
    await revealEditor.waitFor({ state: 'visible', timeout: 8000 })
    assert.equal(await revealEditor.inputValue(), 'annotation six')
    const revealed = await page.evaluate(() => {
      const normalize = (value) => (value ?? '').replace(/\s+/gu, ' ').trim()
      const sources = [...document.querySelectorAll('[data-chat-flow-kind="assistant"] [data-text-interaction-source], [data-chat-flow-kind="assistant-step"] [data-text-interaction-source]')]
      const flow = sources.at(-1)
      let scroller = flow?.parentElement ?? null
      while (scroller !== null) {
        const style = getComputedStyle(scroller)
        if ((style.overflowY === 'auto' || style.overflowY === 'scroll' || style.overflowY === 'overlay')
          && scroller.scrollHeight > scroller.clientHeight + 20) break
        scroller = scroller.parentElement
      }
      const badge = document.querySelector('.dsh-sa-number')
      const rect = badge?.getBoundingClientRect()
      return {
        scrollTop: scroller?.scrollTop ?? null,
        badgeTop: rect?.top ?? null,
        badgeBottom: rect?.bottom ?? null,
        badgeDisplay: badge === null ? null : getComputedStyle(badge).display,
        viewportHeight: window.innerHeight,
      }
    })
    assert.ok(revealed.scrollTop !== null && revealed.scrollTop > 20, `clicking the card scrolled the transcript to the badge: ${JSON.stringify(revealed)}`)
    assert.notEqual(revealed.badgeDisplay, 'none', 'the badge is visible after the reveal scroll')
    assert.ok(revealed.badgeTop >= 0 && revealed.badgeBottom <= revealed.viewportHeight, `the revealed badge is inside the viewport: ${JSON.stringify(revealed)}`)
    const revealPopup = await page.locator('.dsh-sa-float').boundingBox()
    assert.ok(revealPopup !== null && revealPopup.y >= 0 && revealPopup.y + revealPopup.height <= revealed.badgeTop + 20,
      `the comment pill opens above the revealed selection: ${JSON.stringify({ revealPopup, revealed })}`)
    await page.waitForTimeout(250)
    const settled = await page.evaluate(() => {
      const pill = document.querySelector('.dsh-sa-float')?.getBoundingClientRect()
      const badge = document.querySelector('.dsh-sa-number')?.getBoundingClientRect()
      return pill === undefined || badge === undefined ? null : {
        pillTop: pill.top, pillBottom: pill.bottom, pillLeft: pill.left, pillRight: pill.right,
        badgeTop: badge.top, badgeLeft: badge.left, badgeRight: badge.right,
      }
    })
    assert.ok(settled !== null && settled.pillTop >= 0 && settled.pillBottom <= settled.badgeTop + 20,
      `after rapid clicks and settling, the pill is still anchored above its revealed badge: ${JSON.stringify(settled)}`)
    assert.ok(Math.abs((settled.pillLeft + settled.pillRight) / 2 - (settled.badgeLeft + settled.badgeRight) / 2) <= 180,
      `the settled pill is horizontally near the revealed selection: ${JSON.stringify(settled)}`)
    await screenshot('11-reveal-before-edit', 'Clicking a saved card scrolls to its badge first, then opens the floating pill above that selection')
    note('Clicking a saved card first scrolls the transcript to its numbered badge, then opens the floating comment pill above the revealed selection.')

    // The trash button on the second-time edit card deletes the annotation and its badge.
    await page.locator('.dsh-sa-float .dsh-sa-icon-btn--danger').click()
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    await page.locator('.dsh-sa-tray').waitFor({ state: 'detached', timeout: 5000 })
    assert.equal(await page.locator('.dsh-sa-number').count(), 0, 'Delete removes both the composer block and its transcript badge')
    note('The second-time edit card\'s trash button deletes the annotation block and its badge.')

    // Cmd/Ctrl+Enter in the composer sends only the staged annotations; the typed prompt stays.
    await page.waitForTimeout(400)
    await composer.fill('Keep this draft')
    await selectForNewAnnotation(page)
    await page.locator('.dsh-sa-plus').click()
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').waitFor({ state: 'visible', timeout: 8000 })
    await page.locator('.dsh-sa-float .dsh-sa-editor__input').fill('annotation seven')
    await page.keyboard.press('Enter')
    await page.locator('.dsh-sa-float').waitFor({ state: 'detached', timeout: 5000 })
    await page.locator('[data-dsh-sa-card]').first().waitFor({ state: 'visible', timeout: 5000 })
    const beforeAccelerated = (await userTexts(page)).length
    await watchComposer(page)
    await composer.click()
    await page.keyboard.press(`${modifier}+Enter`)
    await page.waitForFunction((count) => {
      const users = [...document.querySelectorAll('[data-chat-flow-kind="user"]')]
      return document.querySelector('.dsh-sa-tray') === null && users.length === count + 1
        && (users.at(-1).textContent ?? '').includes('annotation seven')
    }, beforeAccelerated, { timeout: 20000 })
    const acceleratedMessage = (await userTexts(page)).at(-1)
    assert.match(acceleratedMessage, /annotation seven/u)
    assert.ok(!acceleratedMessage.includes('Keep this draft'), 'Cmd/Ctrl+Enter sends annotations only, never the composer draft')
    assert.equal((await composer.textContent())?.trim(), 'Keep this draft', 'Cmd/Ctrl+Enter leaves the composer draft untouched')
    assertNoJsonFlash(await composerSamples(page), 'Cmd/Ctrl+Enter in the composer')
    const acceleratedSent = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('[data-dsh-sa-sent]')]
      const last = nodes.at(-1)
      return { cards: last?.querySelectorAll('[data-dsh-sa-sent-card]').length ?? 0, text: last?.textContent ?? '' }
    })
    assert.equal(acceleratedSent.cards, 1)
    assert.match(acceleratedSent.text, /annotation seven/u)
    assert.equal(await page.locator('.dsh-sa-number').count(), 0)
    await screenshot('12-composer-cmd-enter-annotations-only', 'Cmd/Ctrl+Enter in the composer sends only annotation seven and leaves Keep this draft untouched')
    note('Cmd/Ctrl+Enter in the composer sends only the staged annotation(s); the typed composer draft is neither sent nor cleared.')
  },
}
