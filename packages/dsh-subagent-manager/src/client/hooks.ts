/** React hooks over the framework-agnostic Subagent stores. */

import { useEffect, useState } from 'react'
import type { NewSubagentDialogState, SubagentClientSnapshot, SubagentClientStore, SubagentDialogController } from './store.ts'

/** Read the shared Subagent snapshot and keep it live while the component is mounted. */
export function useSubagentSnapshot(store: SubagentClientStore): SubagentClientSnapshot {
  const [snapshot, setSnapshot] = useState<SubagentClientSnapshot>(() => store.getSnapshot())
  useEffect(() => {
    setSnapshot(store.getSnapshot())
    return store.subscribe(() => setSnapshot(store.getSnapshot()))
  }, [store])
  return snapshot
}

/** Read the shared New Subagent dialog state. */
export function useNewSubagentDialog(dialogs: SubagentDialogController): NewSubagentDialogState | null {
  const [state, setState] = useState<NewSubagentDialogState | null>(() => dialogs.getSnapshot())
  useEffect(() => {
    setState(dialogs.getSnapshot())
    return dialogs.subscribe(() => setState(dialogs.getSnapshot()))
  }, [dialogs])
  return state
}
