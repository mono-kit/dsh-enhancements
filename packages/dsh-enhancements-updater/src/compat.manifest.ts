/**
 * Single compatibility manifest for the hub bundle. The compat generator
 * reads this file; it is never imported by the Client entry at runtime.
 */
import { defineDshCompatManifest } from '@monozx/dsh-compat'

export default defineDshCompatManifest({
  client: {
    features: {
      'enhancements-hub': {
        policy: 'optional',
        requires: ['slots', 'locale'],
      },
    },
  },
})
