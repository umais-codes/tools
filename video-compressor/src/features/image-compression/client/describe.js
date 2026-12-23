import { describeSaving } from '../../../shared/client/format.js';

// The wording for pictures in the list. percent null: busy, but it is not known how far.
export const describeImage = {
  failed: 'Could not be compressed',
  working: () => ({ detail: 'Compressing', percent: null }),
  done: describeSaving,
};
