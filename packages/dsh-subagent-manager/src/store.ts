/** Durable local SubagentRecord storage. The record is plugin-owned; conversations stay in Session logs. */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs'
import { dirname } from 'node:path'
import type { SubagentRecord } from './types.ts'

interface SubagentRecordStoreFile {
  readonly version: 1
  readonly subagents: readonly SubagentRecord[]
}

function isRecord(value: unknown): value is SubagentRecord {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return typeof record.id === 'string'
    && typeof record.coordinatorSessionId === 'string'
    && typeof record.childSessionId === 'string'
    && typeof record.name === 'string'
    && typeof record.title === 'string'
    && typeof record.task === 'string'
    && (record.worktreePath === null || typeof record.worktreePath === 'string')
    && (record.taskId === null || typeof record.taskId === 'string')
    && typeof record.provider === 'string'
    && typeof record.status === 'string'
    && typeof record.createdAt === 'number'
}

/**
 * Synchronous JSON store guarded by atomic temp-file renames. Subagent starts
 * happen on the Host event loop and the file is small; synchronous writes
 * keep a start/settle race from persisting state out of order.
 */
export class SubagentRecordStore {
  private readonly records = new Map<string, SubagentRecord>()
  private readonly filePath: string
  private warning: string | null = null

  constructor(filePath: string) {
    this.filePath = filePath
    this.load()
  }

  /** Read the last load warning, if the state file was unreadable or corrupt. */
  getWarning(): string | null {
    return this.warning
  }

  /** All records, oldest first. */
  all(): SubagentRecord[] {
    return [...this.records.values()].sort((left, right) => left.createdAt - right.createdAt)
  }

  /** Read one record by dispatch id. */
  get(id: string): SubagentRecord | undefined {
    return this.records.get(id)
  }

  /** Insert or replace a record and persist atomically. */
  put(record: SubagentRecord): void {
    this.records.set(record.id, record)
    this.persist()
  }

  private load(): void {
    if (!existsSync(this.filePath)) return
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, 'utf8')) as Partial<SubagentRecordStoreFile>
      if (parsed.version !== 1 || !Array.isArray(parsed.subagents)) {
        throw new Error('unsupported Subagent store format')
      }
      for (const record of parsed.subagents) {
        if (!isRecord(record)) throw new Error('invalid Subagent record in store')
        this.records.set(record.id, record)
      }
    } catch (error) {
      this.records.clear()
      this.warning = `subagent: could not read ${this.filePath}: ${error instanceof Error ? error.message : String(error)}`
    }
  }

  private persist(): void {
    mkdirSync(dirname(this.filePath), { recursive: true })
    const temporary = `${this.filePath}.${process.pid}.tmp`
    const data: SubagentRecordStoreFile = { version: 1, subagents: this.all() }
    writeFileSync(temporary, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
    renameSync(temporary, this.filePath)
  }
}
