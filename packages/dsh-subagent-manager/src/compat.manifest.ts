/**
 * Compatibility manifest for the Subagent bundle. The compat generator reads
 * this file; it is never imported by the Host or Client entry at runtime.
 * Worktree-manager, Agent Teams and the Session state reader are optional:
 * Subagents still start and list without them, with reduced placement/status.
 */
import { defineDshCompatManifest } from '@monozx/dsh-compat'

export default defineDshCompatManifest({
  host: {
    features: {
      'subagent-host': {
        policy: 'optional',
        requires: ['tools', 'subagents', 'agents'],
        capabilities: {
          required: {
            tools: ['register'],
            subagents: ['startActivation'],
            agents: ['get'],
          },
          optional: {
            subagents: ['interrupt'],
            worktreeManager: ['list', 'place', 'releaseReservation'],
            agentTeams: ['isEnabled', 'createTask', 'getTask', 'updateTask'],
            sessionController: ['state'],
          },
        },
      },
    },
  },
  client: {
    features: {
      'subagent-ui': {
        policy: 'optional',
        requires: ['slots', 'locale'],
        capabilities: {
          required: {
            slots: ['inject', 'register'],
            locale: ['register', 'bind'],
          },
        },
      },
    },
  },
})
