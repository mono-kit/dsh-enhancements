/** A simulated update target that stays newer than the package under test. */
import { SELF_VERSION } from '../src/client/notices/updater.ts'

const match = /^(\d+)\.(\d+)\.(\d+)/u.exec(SELF_VERSION)
if (match === null) throw new Error(`unsupported SELF_VERSION for test fixture: ${SELF_VERSION}`)

/** Next patch version after the version currently packed into the bundle. */
export const NEXT_VERSION = `${Number(match[1])}.${Number(match[2])}.${Number(match[3]) + 1}`
