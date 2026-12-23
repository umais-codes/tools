import { formatSize } from '../../../shared/client/format.js';

const STAGES = {
  loading: 'Getting ready, this takes longer for the first picture',
  finding: 'Finding the subject',
  finishing: 'Cleaning the edges',
};

// The wording for pictures in the list. percent null: busy, but it is not known how far.
export const describeCutOut = {
  failed: 'The background could not be removed',
  working: ({ stage }) => ({ detail: STAGES[stage] ?? 'Opening the picture', percent: null }),
  done: ({ width, height, outputSize }) => ({ detail: `Background removed, ${width} x ${height}, ${formatSize(outputSize)}` }),
};
