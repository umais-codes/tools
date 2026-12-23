import { describeSaving } from '../../../shared/client/format.js';

function formatTime(seconds) {
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `${s} sec left`;
  const min = Math.round(s / 60);
  return min < 60 ? `${min} min left` : `${Math.floor(min / 60)} h ${min % 60} min left`;
}

// The wording for videos in the list.
export const describeVideo = {
  failed: 'Could not be compressed',
  working({ attempt, progress, secondsLeft }) {
    const left = secondsLeft ? `, ${formatTime(secondsLeft)}` : '';
    const stage = attempt > 1 ? 'Slightly too big, trying again' : 'Compressing';
    return { detail: `${stage}, ${Math.floor(progress)}%${left}`, percent: progress };
  },
  done: describeSaving,
};
