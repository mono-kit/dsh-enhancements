/** Shared helpers for the real-DSH Subagent Manager scenarios. */
export function mainComposer(page) {
  return page.getByRole('textbox', {
    name: /Describe what you want to build|Message or run a task/,
  }).and(page.locator('[data-composer-input="true"]:not([data-sidebar-right-session] *)')).first()
}

export async function dismissNoticeIfPresent(page) {
  const button = page.getByRole('button', { name: /^(Continue|继续)$/ })
  try {
    await button.first().waitFor({ state: 'visible', timeout: 1500 })
    await button.first().click()
  } catch {
    // Not every DSH target shows the first-run notice.
  }
}

export async function sendMainPrompt(page, prompt) {
  const composer = mainComposer(page)
  await composer.waitFor({ state: 'visible', timeout: 20000 })
  await composer.fill(prompt)
  await page.keyboard.press('Enter')
}
