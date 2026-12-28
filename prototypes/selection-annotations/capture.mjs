// 生成原型截图：node prototypes/selection-annotations/capture.mjs
// 需要 Playwright-core；本仓库在 tools/dsh-compat-matrix 下已有，浏览器用系统 Chrome。
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { mkdirSync } from 'node:fs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const require = createRequire(join(root, 'tools/dsh-compat-matrix/package.json'))
const { chromium } = require('playwright-core')

const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const shots = join(here, 'shots')
mkdirSync(shots, { recursive: true })

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`[console] ${msg.text()}`) })
page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`))

const files = { a: 'a-anchored.html', b: 'b-composer.html', c: 'c-inline.html' }
const states = ['edit', 'new', 'draft', 'sent']

for (const [id, file] of Object.entries(files)) {
  const url = pathToFileURL(join(here, file)).href + '?bare=1'
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(250)
  for (const state of states) {
    await page.evaluate((s) => window.__selectionAnnotationPrototype.setState(s), state)
    await page.waitForTimeout(180)
    await page.screenshot({ path: join(shots, `${id}-${state}.png`) })
    const metrics = await page.evaluate(() => {
      const chat = document.getElementById('chatScroll')
      const editor = document.querySelector('.annot-editor')
      const composer = document.getElementById('composer')
      const er = editor?.getBoundingClientRect()
      const cr = composer.getBoundingClientRect()
      const scrollRect = chat.getBoundingClientRect()
      return {
        state: window.__selectionAnnotationPrototype.getState().stateName,
        viewport: [innerWidth, innerHeight],
        chat: { clientHeight: chat.clientHeight, scrollHeight: chat.scrollHeight, top: Math.round(scrollRect.top), bottom: Math.round(scrollRect.bottom) },
        editor: er ? { left: Math.round(er.left), top: Math.round(er.top), right: Math.round(er.right), bottom: Math.round(er.bottom), w: Math.round(er.width), h: Math.round(er.height) } : null,
        composer: { top: Math.round(cr.top), bottom: Math.round(cr.bottom), h: Math.round(cr.height) },
      }
    })
    console.log(id, state, JSON.stringify(metrics))
  }
  // 框选后选区末端的 + 被点击之后，进入评论编辑的截图
  await page.evaluate(() => window.__selectionAnnotationPrototype.setState('new'))
  await page.waitForTimeout(120)
  await page.locator('.select-plus').click()
  await page.waitForTimeout(180)
  await page.screenshot({ path: join(shots, `${id}-new-open.png`) })
}

// 总览页整页截图
await page.goto(pathToFileURL(join(here, 'index.html')).href, { waitUntil: 'load' })
await page.waitForTimeout(350)
await page.screenshot({ path: join(shots, 'overview.png'), fullPage: true })

// 入口「+」样式板整页截图
await page.goto(pathToFileURL(join(here, 'plus-entry.html')).href, { waitUntil: 'load' })
await page.waitForTimeout(350)
await page.screenshot({ path: join(shots, 'plus-entry.png'), fullPage: true })

await browser.close()
if (errors.length > 0) { console.error(errors.join('\n')); process.exitCode = 1 } else console.log('no console errors')
