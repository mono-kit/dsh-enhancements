/** Shared Playwright helpers for sidechat real-DSH scenarios. */
export function mainComposer(page) {
  return page.getByRole('textbox', {
    name: /Describe what you want to build|Message or run a task/,
  }).and(page.locator('[data-composer-input="true"]:not([data-sidebar-right-session] *)')).first()
}

export function sidechatComposer(page) {
  return page.locator('[data-sidebar-right-session]:visible [data-composer-input="true"]').last()
}

export function sessionRow(page) {
  return page.locator('[data-row-key^="session:"]').first()
}

export async function waitForRowTitle(page, title, timeout = 25000) {
  await page.waitForFunction(expected => {
    const row = document.querySelector('[data-row-key^="session:"]')
    return row?.textContent?.includes(expected) === true
  }, title, { timeout })
}

export async function createMainSession(page, prompt, title = 'Activity lab') {
  await mainComposer(page).fill(prompt)
  await page.keyboard.press('Enter')
  await waitForRowTitle(page, title)
}

export async function createSidechat(page) {
  const composer = mainComposer(page)
  await composer.fill('/side')
  try {
    await page.getByRole('option', { name: /Side conversation|Side chat|侧聊|侧边对话/ }).first()
      .waitFor({ state: 'visible', timeout: 5000 })
  } catch {
    // Enter still selects a single auto-selected command suggestion.
  }
  await page.keyboard.press('Enter')
  const side = sidechatComposer(page)
  await side.waitFor({ state: 'visible', timeout: 20000 })
  await page.waitForTimeout(400)
  return side
}
