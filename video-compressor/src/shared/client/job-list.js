import { formatSize } from './format.js';

const isActive = (job) => job.status === 'queued' || job.status === 'working';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Follows the jobs the server is working on for one tool.
// describe: { failed, working(job), done(job) } gives the wording. The functions return parts of a row.
// onConnection(false) means the app stopped answering.
// onLost(names) reports unfinished files that the app forgot because it was restarted.
export function createJobList({ url, describe, onChange, onConnection, onLost }) {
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
        const response = await fetch(url);
        if (!response.ok) throw new Error('The app did not answer');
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
    await fetch(`${url}/${job.id}`, { method: 'DELETE' }).catch(() => {});
  }

  function toRow(job) {
    if (job.status === 'queued') return { detail: `${formatSize(job.inputSize)}, waiting` };
    if (job.status === 'working') return { tone: 'active', ...describe.working(job) };
    if (job.status === 'error') return { detail: describe.failed, note: job.error, tone: 'error' };
    return { tone: 'done', note: job.note, ...describe.done(job) };
  }

  return {
    watch,
    add(job) {
      change([...jobs, job]);
      watch();
    },
    current: () => jobs.find((job) => job.status === 'working'),
    finished: () => jobs.filter((job) => job.status === 'done'),
    hasEnded: () => jobs.some((job) => !isActive(job)),
    clearEnded: () => Promise.all(jobs.filter((job) => !isActive(job)).map(remove)),

    // finishedRow(job) gives the buttons, and for a picture the image, of a finished file.
    rows: (finishedRow) => jobs.map((job) => ({
      key: job.id,
      name: job.name,
      actions: [{ label: isActive(job) ? 'Cancel' : 'Remove', onClick: () => remove(job) }],
      ...toRow(job),
      ...(job.status === 'done' && finishedRow(job)),
    })),
  };
}
