/** Small inline icons owned by the worktree manager; no DSH UI primitives import. */

import type { ReactNode } from 'react'

export function WorktreeIcon({ size = 16 }: { size?: number }): ReactNode {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="3.7" cy="3.3" r="1.25" />
      <path d="M3.7 4.55v7.5" />
      <path d="M3.7 8.1c1.6 0 2.6-1.1 3.1-2.3" />
      <rect x="7.6" y="2.45" width="6.2" height="5.2" rx="1.2" />
      <circle cx="3.7" cy="12.5" r="1.25" />
    </svg>
  )
}

export function Chevron({ open }: { open: boolean }): ReactNode {
  return (
    <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 120ms ease' }}>
      <path d="m6 3.5 4.5 4.5L6 12.5" />
    </svg>
  )
}

export function CheckIcon(): ReactNode {
  return (
    <svg viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="8" r="6.2" />
      <path d="m5.2 8.1 1.9 1.9 3.7-3.9" />
    </svg>
  )
}

export function ChevronDown(): ReactNode {
  return (
    <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m4 6 4 4 4-4" />
    </svg>
  )
}
