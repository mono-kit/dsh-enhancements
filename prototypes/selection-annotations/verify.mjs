// 功能自检：node prototypes/selection-annotations/verify.mjs
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const require = createRequire(join(root, 'tools/dsh-compat-matrix/package.json'))
const { chromium } = require('playwright-core')
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const files = { a: 'a-anchored.html', b: 'b-composer.html', c: 'c-inline.html' }

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
let failures = 0
const check = (cond, label) => {
  if (cond) console.log(`  ✓ ${label}`)
  else { failures += 1; console.log(`  ✗ ${label}`) }
}

async function getState(page) {
  return page.evaluate(() => {
    const s = window.__selectionAnnotationPrototype.getState()
    return JSON.parse(JSON.stringify({ ...s, annotations: s.annotations.map((a) => ({ ...a, draft: undefined })) }))
  })
}

for (const [id, file] of Object.entries(files)) {
  console.log(`\nDirection ${id}`)
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(pathToFileURL(join(here, file)).href + '?bare=1', { waitUntil: 'load' })
  await page.waitForTimeout(150)

  // --- 初始（编辑态） ---
  let s = await getState(page)
  check(s.stateName === 'edit' && s.annotations.length === 2 && s.editingId === s.annotations[1].id, '初始进入编辑态：2 条已保存注解，第 2 条打开')
  check(await page.locator('.annot-editor').count() === 1, '编辑器只出现一次')
  check(await page.locator('.annot-mark').count() === 2, '原文有两处编号标记')
  check((await page.locator('.annot-badge').allInnerTexts()).join('|') === '1|2', '两个编号徽标挂在各自选区首行的左侧槽位')

  // 取消不保存
  const original = s.annotations[1].comment
  const textarea = page.locator('[data-editor-input]')
  await textarea.fill('临时修改，不应该被保存')
  await page.locator('[data-editor-action="cancel"]').click()
  s = await getState(page)
  check(s.annotations[1].comment === original && s.editingId === null && s.annotations.length === 2, '编辑 → 取消：评论回滚，注解保留')
  check(s.draftText === '按这个口径重算并逐项列出。', '取消编辑不影响输入区草稿')
  check(await page.locator('.annot-editor').count() === 0, '取消后编辑器关闭')

  // 打开第二条 → 修改 → 保存
  await page.locator(`[data-open-annotation="${s.annotations[1].id}"]`).click()
  await page.locator('[data-editor-input]').fill('统一口径后再比较。')
  await page.locator('[data-editor-action="save"]').click()
  s = await getState(page)
  check(s.annotations[1].comment === '统一口径后再比较。' && s.editingId === null, '编辑 → 保存：评论更新，编辑器关闭')
  check(s.draftText === '按这个口径重算并逐项列出。', '保存注解不改输入区草稿')

  // 删除第一条（⋯ 直接移除）
  await page.locator(`[data-delete-annotation="${s.annotations[0].id}"]`).click()
  s = await getState(page)
  check(s.annotations.length === 1 && s.annotations[0].comment === '统一口径后再比较。', '移除注解：卡片、标记与状态同步删除')
  check(await page.locator('.annot-mark').count() === 1, '移除后原文只剩一处标记')

  // --- 新建：框选文字后，选区末端出现的 + 入口 ---
  await page.evaluate(() => window.__selectionAnnotationPrototype.setState('new'))
  await page.waitForTimeout(60)
  s = await getState(page)
  const selectPlus = page.locator('.select-plus')
  check(s.annotations.length === 0 && s.editingId === null && s.pendingSelection?.quote === '假设原来单参考需要 100 个计算单位', '新建入口态：已框选一截文字，还没有注解与编辑器')
  check(await selectPlus.count() === 1 && await page.locator('.annot-editor').count() === 0, '入口是选区首行左侧槽位的 +；点击前不弹编辑器')
  check(await page.locator('.annot-mark--pending').count() === 1, '被框选的原文保持高亮')
  check(await page.locator('[data-pill-action], .annot-entry, .selection-pill, .para-plus').count() === 0, '没有复用 Quote text、评论胶囊或段落旁的 +')
  const gutter = await page.evaluate(() => {
    const barEl = document.querySelector('.native-actions')
    const bar = barEl.getBoundingClientRect()
    const plusEl = document.querySelector('.select-plus')
    const p = plusEl.getBoundingClientRect()
    const answer = document.querySelector('.answer').getBoundingClientRect()
    const markEl = document.querySelector('.annot-mark--pending')
    const markRects = [...markEl.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0)
    const first = markRects[0]
    const cs = getComputedStyle(plusEl)
    return {
      labels: [...barEl.querySelectorAll('.native-action')].map((el) => el.textContent.trim()),
      barAboveSelection: bar.bottom <= first.top + 1,
      plusInsideBar: !!barEl.querySelector('.select-plus'),
      plusInsideNativeBarRect: p.left < bar.right && p.right > bar.left && p.top < bar.bottom && p.bottom > bar.top,
      leftGap: answer.left - p.right,
      centerDy: Math.abs((p.top + p.height / 2) - (first.top + first.height / 2)),
      gapBeforeFirstChar: first.left - p.right,
      width: p.width, height: p.height,
      bg: cs.backgroundColor, color: cs.color,
      cx: p.left + p.width / 2, cy: p.top + p.height / 2,
    }
  })
  check(gutter.labels.join('|') === 'Quote text|Side conversation', '原生两个动作原样保留：Quote text 与 Side conversation')
  check(gutter.barAboveSelection && !gutter.plusInsideBar && !gutter.plusInsideNativeBarRect, '原生动作条仍在选区上方；+ 离开原生条，不挤占它、也不和它重叠')
  check(Math.abs(gutter.leftGap - 8) <= 1 && gutter.gapBeforeFirstChar >= 6, '+ 在正文列左侧槽位，距第一行首字 8px（不再挂在原生动作条右侧）')
  check(gutter.centerDy <= 2, '+ 与选区第一行垂直居中')
  check(gutter.width === 20 && gutter.height === 20 && gutter.bg === 'rgb(44, 44, 46)' && gutter.color === 'rgb(249, 250, 251)', '+ 是 20px 中性深灰圆底、白色线稿，不再用亮蓝填底')
  await selectPlus.click()
  s = await getState(page)
  check(s.annotations.length === 1 && s.annotations[0].status === 'new' && s.editingId === s.annotations[0].id && s.pendingSelection === null, '点 +：出现一条未保存注解并打开编辑器，+ 消失')
  check(s.annotations[0].quote === '假设原来单参考需要 100 个计算单位', '引用的就是刚框选的文字')
  check(await page.locator('.native-bar, .native-actions, .select-plus').count() === 0, '点 + 后：原生动作条与 + 一起让位给评论编辑器')
  const badge = page.locator('.annot-badge')
  check(await badge.count() === 1 && await badge.innerText() === '1', '点 + 后原位出现蓝色编号徽标 1')
  const badgeCenter = await badge.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })
  check(Math.abs(badgeCenter.x - gutter.cx) <= 1 && Math.abs(badgeCenter.y - gutter.cy) <= 1, '编号 1 与刚才的 + 同尺寸同中心（误差 ≤1px）')
  await page.locator('#draftInput').click()
  await page.keyboard.insertText('这是用户已有的草稿')
  await page.locator('[data-editor-input]').fill('先核对这里的单位。')
  await page.locator('[data-editor-action="add"]').click()
  s = await getState(page)
  check(s.annotations[0].status === 'saved' && s.annotations[0].comment === '先核对这里的单位。' && s.editingId === null, '添加：注解成为输入区卡片')
  check(s.draftText === '这是用户已有的草稿', '添加注解不覆盖用户已有草稿')
  check(await page.locator('#draftInput').innerText() === '这是用户已有的草稿', '输入框里仍显示用户草稿')
  check(await page.locator('.annot-card').count() === 1 && await page.locator('.annot-editor').count() === 0, '添加后只有卡片，没有编辑器')

  // 键盘：打开卡片 → 输入 → ⌘/Ctrl+Enter 保存
  await page.locator('.annot-card').first().click()
  await page.locator('[data-editor-input]').fill('保存后仍是用户草稿的注解。')
  await page.locator('[data-editor-input]').press('Meta+Enter')
  s = await getState(page)
  check(s.annotations[0].comment === '保存后仍是用户草稿的注解。' && s.editingId === null, '快捷键 ⌘+Enter 保存修改')
  check(s.draftText === '这是用户已有的草稿', '快捷键保存后草稿仍然保留')

  // 真实选区模拟：框选文字 → 选区末端出现 + → 可点别处收起 → 再框选并点 + 才打开评论
  await page.evaluate(() => {
    const p = document.querySelector('p[data-para="3"]')
    const node = p.firstChild
    const range = document.createRange()
    range.setStart(node, 0)
    range.setEnd(node, 12)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    document.getElementById('chatScroll').dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  })
  await page.waitForTimeout(80)
  s = await getState(page)
  check(s.annotations.length === 1 && s.editingId === null && s.pendingSelection?.quote?.startsWith('原来 8.8 份'), '框选文字：不直接弹编辑器，也不创建注解；只出现待评论选区')
  check(await page.locator('.select-plus').count() === 1 && await page.locator('.annot-editor').count() === 0, '选区末端出现 +，编辑器尚未打开')
  await page.locator('.topbar__title').click()
  await page.waitForTimeout(40)
  s = await getState(page)
  check(s.pendingSelection === null && await page.locator('.select-plus').count() === 0, '点别处：待评论选区与 + 收起')
  await page.evaluate(() => {
    const p = document.querySelector('p[data-para="3"]')
    const node = p.firstChild
    const range = document.createRange()
    range.setStart(node, 0)
    range.setEnd(node, 12)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    document.getElementById('chatScroll').dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  })
  await page.waitForTimeout(80)
  s = await getState(page)
  check(s.pendingSelection?.quote?.startsWith('原来 8.8 份'), '重新框选：+ 跟着新的选区出现')
  await page.locator('.select-plus').click()
  s = await getState(page)
  check(s.annotations.length === 2 && s.annotations[1].status === 'new' && s.annotations[1].quote.startsWith('原来 8.8 份'), '点 +：只评论选中的文字并打开编辑器')
  check(s.annotations[1].quote.trim() === s.annotations[1].quote && s.annotations[1].quote.length < 20, '选中范围的首尾空白被裁掉')
  await page.locator('[data-editor-input]').fill('这条直接发出去。')
  const beforeDraft = s.draftText
  await page.locator('[data-editor-action="send"]').click()
  s = await getState(page)
  check(s.sent.length === 1 && s.sent[0].comment === '这条直接发出去。' && s.sent[0].quote.startsWith('原来 8.8 份'), '发送：选区原文与评论一起进入会话')
  check(s.annotations.length === 1 && s.annotations.filter((a) => a.status === 'new').length === 0, '发送后只移走刚发送的注解')
  check(s.draftText === beforeDraft && s.editingId === null, '发送注解不触碰已有草稿')
  check(await page.locator('.bubble--annot').count() === 1 && await page.locator('.annot-mark').count() === 1, '会话里出现引用＋评论消息；原文只保留未发送注解的标记')
  check(await page.locator('.annot-badge').count() === 1 && await page.locator('.annot-badge').innerText() === '1', '发送后只剩那条未发送注解的左侧编号')
  check(await page.locator('[data-editor-input]').count() === 0, '编辑器关闭')

  // 语音按钮是诚实的占位
  await page.locator('.annot-card').first().click()
  await page.locator('[data-editor-action="voice"]').click()
  check(await page.locator('#toast').innerText() === '语音输入是原型占位，未接入实际能力', '语音按钮是明确标注的占位')

  check(errors.length === 0, `控制台无报错${errors.length ? ': ' + errors.join(' | ') : ''}`)
  await page.close()
}

await browser.close()
if (failures > 0) { console.error(`\n${failures} check(s) failed`); process.exit(1) }
console.log('\nAll interaction checks passed')
