/** Fixtures shared by the real-DSH worktree manager scenarios. */
import { execFile } from 'node:child_process'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'

const exec = promisify(execFile)

export async function git(cwd, ...args) {
  await exec('git', ['-C', cwd, ...args], { encoding: 'utf8' })
}

export async function prepareBaseRepository(dshHome) {
  const workspace = join(dshHome, 'Documents', 'deepseek-harness', 'default-workspace')
  await mkdir(workspace, { recursive: true })
  await git(workspace, 'init', '-q', '-b', 'main')
  await git(workspace, 'config', 'user.email', 'worktree-manager@example.test')
  await git(workspace, 'config', 'user.name', 'Worktree Manager')
  await writeFile(join(workspace, 'README.md'), '# Worktree manager scenario\n')
  await git(workspace, 'add', 'README.md')
  await git(workspace, 'commit', '-qm', 'initial')
  return workspace
}

export async function prepareRepositories(dshHome) {
  const workspace = await prepareBaseRepository(dshHome)
  for (const name of ['feat-clean', 'feat-dirty', 'feat-missing']) {
    await git(workspace, 'worktree', 'add', '-q', '-b', name, join(workspace, '.agents', 'worktrees', name))
  }
  const dirty = join(workspace, '.agents', 'worktrees', 'feat-dirty')
  await writeFile(join(dirty, 'uncommitted.txt'), 'dirty\n')
  await writeFile(join(dirty, 'README.md'), '# Worktree manager scenario\nchanged\n')
  await rm(join(workspace, '.agents', 'worktrees', 'feat-missing'), { recursive: true, force: true })
  return workspace
}

export async function dismissNoticeIfPresent(page) {
  const button = page.getByRole('button', { name: /^(Continue|继续)$/ })
  try {
    await button.first().waitFor({ state: 'visible', timeout: 2000 })
    await button.first().click()
  } catch {
    // No first-run notice on this target.
  }
}
