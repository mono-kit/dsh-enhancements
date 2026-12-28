/**
 * Single compatibility manifest for the worktree manager bundle. The compat
 * generator reads this file; it is never imported by the Host or Client entry
 * at runtime. `mount` is resolved from the `@compat-feature` source markers.
 */
import { defineDshCompatManifest } from '@monozx/dsh-compat'

export default defineDshCompatManifest({
  host: {
    features: {
      'worktree-manager-host': {
        policy: 'optional',
        requires: ['tools', 'workspaceRegistry', 'sessionQuery', 'workingDirectory', 'fs'],
        capabilities: {
          required: {
            tools: ['register'],
            workspaceRegistry: ['list'],
            sessionQuery: ['listSessions', 'observeSession', 'readTitleSnapshots'],
            workingDirectory: ['get', 'host'],
            fs: ['resolve', 'processPath'],
          },
        },
      },
    },
  },
  client: {
    features: {
      'worktree-manager-ui': {
        policy: 'optional',
        requires: ['slots', 'locale', 'layout'],
        capabilities: {
          required: {
            slots: ['inject', 'register'],
            locale: ['register', 'bind'],
            layout: ['selectPanel'],
          },
          optional: {
            uiWorkspace: ['openSession'],
          },
        },
      },
    },
  },
})
