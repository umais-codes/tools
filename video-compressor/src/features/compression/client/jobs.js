import { formatSize } from '../../../shared/client/format.js';

const isActive = (job) => job.status === 'queued' || job.status === 'compressing';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function formatTime(seconds) {
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `${s} sec left`;
  const min = Math.round(s / 60);
  return min < 60 ? `${min} min left` : `${Math.floor(min / 60)} h ${min % 60} min left`;
}

function describe(job) {
  if (job.status === 'queued') return { detail: `${formatSize(job.inputSize)}, waiting` };
  if (job.status === 'compressing') {
    const left = job.secondsLeft ? `, ${formatTime(job.secondsLeft)}` : '';
    const stage = job.attempt > 1 ? 'Slightly too big, trying again' : 'Compressing';
    return { detail: `${stage}, ${Math.floor(job.progress)}%${left}`, percent: job.progress, tone: 'active' };
  }
  if (job.status === 'error') return { detail: 'Could not be compressed', note: job.error, tone: 'error' };
  const saved = Math.round((1 - job.outputSize / job.inputSize) * 100);
  const sizes = `${formatSize(job.inputSize)} to ${formatSize(job.outputSize)}`;
  return saved >= 1
    ? { detail: `${sizes}, ${saved}% smaller`, tone: 'done' }
    : { detail: sizes, note: 'No smaller. It was already well compressed: keep the original or compress it more.' };
}

// Follows the videos the server is working on. onConnection(false) means the app stopped answering.
// onLost(names) reports unfinished videos that the app forgot because it was restarted.
export function createJobList({ onChange, onConnection, onLost }) {
  let jobs = [];
  let version = 0; // tells whether the list changed while a request was on its way
  let watching = false;

  function change(next) {
    jobs = next;
    version++;
    onChange();
  }

  async function watch() {
    if (watching) return;
    watching = true;
    let failures = 0;
    do {
      const before = version;
      try {
        const response = await fetch('/api/jobs');
        const latest = await response.json();
        const lost = failures
          ? jobs.filter((job) => isActive(job) && !latest.some(({ id }) => id === job.id))
          : [];
        if (failures >= 5) onConnection(true);
        failures = 0;
        if (version === before) change(latest);
        if (lost.length) onLost(lost.map((job) => job.name));
      } catch {
        if (++failures === 5) onConnection(false);
      }
      if (failures || jobs.some(isActive)) await wait(700);
    } while (failures || jobs.some(isActive));
    watching = false;
  }

  async function remove(job) {
    change(jobs.filter((j) => j.id !== job.id));
    await fetch(`/api/jobs/${job.id}`, { method: 'DELETE' }).catch(() => {});
  }

  return {
    watch,
    add(job) {
      change([...jobs, job]);
      watch();
    },
    current: () => jobs.find((job) => job.status === 'compressing'),
    finished: () => jobs.filter((job) => job.status === 'done'),
    hasEnded: () => jobs.some((job) => !isActive(job)),
    clearEnded: () => Promise.all(jobs.filter((job) => !isActive(job)).map(remove)),

    // outputActions(name) gives the buttons for a finished video.
    rows: (outputActions) => jobs.map((job) => ({
      key: job.id,
      name: job.name,
      ...describe(job),
      actions: job.status === 'done'
        ? outputActions(job.outputName)
        : [{ label: isActive(job) ? 'Cancel' : 'Remove', onClick: () => remove(job) }],
    })),
  };
}
