import { createJobList } from '../../shared/client/job-list.js';
import { $ } from '../../shared/client/dom.js';
import { renderRows } from '../../shared/client/rows.js';
import { createUploadQueue } from '../../features/upload/client/upload-queue.js';

// The flow of one tool: add files, send them, work on them, show the results.
// view: the section in the page. url: the jobs on the server. noun: what the files are called.
// options: { selected(), setSourceSizes(sizes) }. startLabel(count) is the text of the button.
// finishedRow(job, file) gives the buttons of a finished file. file is the original, if this window has it.
export function createTool({
  view, url, noun, options, describe, startLabel, finishedRow, onChange, onFinished, onConnection, onError,
}) {
  const root = $(view);
  const part = (selector) => root.querySelector(selector);
  const originals = new Map(); // job id -> the file it was made from, to compare them
  let maxBytes = Infinity;
  let isReady = true;
  let finishedJobs = 0;

  const jobs = createJobList({
    url,
    describe,
    onConnection,
    onChange: render,
    onLost: (names) => onError(`The app was stopped before it finished these files. Add them again: ${names.join(', ')}`),
  });
  const uploads = createUploadQueue({
    url,
    noun,
    onChange: render,
    onUploaded(job, file) {
      originals.set(job.id, file);
      jobs.add(job);
    },
  });

  function render() {
    const rows = [...jobs.rows((job) => finishedRow(job, originals.get(job.id))), ...uploads.rows()];
    renderRows(part('.rows'), rows);
    part('.drop').classList.toggle('compact', rows.length > 0);
    part('.list-header').hidden = !rows.length;
    part('.clear').hidden = !jobs.hasEnded();

    const ready = uploads.ready();
    options.setSourceSizes?.(ready.map(({ file }) => file.size));
    part('.start').disabled = !ready.length || !isReady;
    part('.start').textContent = startLabel(ready.length);

    const finished = jobs.finished().length;
    if (finished > finishedJobs) onFinished();
    finishedJobs = finished;
    onChange();
  }

  part('.drop input').addEventListener('change', (e) => {
    onError(add([...e.target.files]));
    e.target.value = ''; // so the same file can be chosen again
  });
  part('.clear').addEventListener('click', jobs.clearEnded);
  part('.settings').addEventListener('submit', (e) => {
    e.preventDefault();
    onError();
    uploads.start(options.selected());
  });

  // Returns a message if some files could not be added.
  function add(files) {
    return isReady ? uploads.add(files, maxBytes) : undefined; // the page already tells what is missing
  }

  return {
    add,
    render,
    watch: jobs.watch,
    current: jobs.current,
    isBusy: uploads.isBusy,
    // limits: { ready, maxBytes } from the server. ready is false while something is not installed.
    setLimits(limits) {
      ({ ready: isReady, maxBytes } = limits);
      part('.drop').hidden = !isReady;
      part('.setup-needed').hidden = isReady;
      render();
    },
  };
}
