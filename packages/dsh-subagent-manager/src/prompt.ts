/** Builds the initial Subagent brief while leaving the conversation to the native subagent runtime. */

export interface SubagentPromptInput {
  readonly dispatchId?: string
  readonly name: string
  readonly coordinatorSessionId: string
  readonly task: string
  readonly title: string
  readonly worktreePath: string | null
}

/** Render the first message sent to a Subagent child. */
export function buildSubagentPrompt(input: SubagentPromptInput): string {
  const sections = [
    `You are Subagent ${input.name}, dispatched by coordinator session ${input.coordinatorSessionId}.`,
    ...(input.dispatchId === undefined ? [] : [`Dispatch id: ${input.dispatchId}.`]),
    input.worktreePath === null
      ? 'Work in the project directory you inherited from the coordinator.'
      : `Your assigned worktree is ${input.worktreePath}. Work only inside this checkout.`,
    `Task title: ${input.title}`,
    `Task:\n${input.task}`,
    'The coordinator tracks this dispatch and its shared task state automatically; focus on the work and do not manage the task board yourself.',
  ]
  sections.push(
    'Use send_message to reach the coordinator if you are blocked. Put the final result in your last message; completion is delivered automatically.',
  )
  return sections.join('\n\n')
}
