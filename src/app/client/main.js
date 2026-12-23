// Connects the features into one flow: add videos, send them, compress them, show the results.
import { createJobList } from '../../features/compression/client/jobs.js';
import {
  initOptions, selectedOptions, setGpuEncoders, setSourceSizes,
} from '../../features/compression/client/options.js';
import { initLibrary, outputActions, refreshLibrary } from '../../features/output/client/library.js';
import { initDropZone } from '../../features/upload/client/drop-zone.js';
import { createUploadQueue } from '../../features/upload/client/upload-queue.js';
import { $ } from '../../shared/client/dom.js';
import { renderRows } from '../../shared/client/rows.js';
import { initNavigation } from './navigation.js';
import { initTheme } from './theme.js';

const LOST_CONNECTION = 'The app has stopped. Start it again and this page will reconnect.';
let maxBytes = Infinity;
let finishedJobs = 0;
let connected = true;

// Without a message it clears the last one, but not while the app is stopped.
function showError(message = connected ? '' : LOST_CONNECTION) {
  $('error').textContent = message;
  $('error').hidden = !message;
}

const jobs = createJobList({
  onChange: render,
  onConnection(ok) {
    connected = ok;
    showError();
  },
  onLost: (names) => showError(`The app was stopped before it finished these videos. Add them again: ${names.join(', ')}`),
});
const uploads = createUploadQueue({ onChange: render, onUploaded: jobs.add });

function render() {
  const rows = [...jobs.rows(outputActions), ...uploads.rows()];
  renderRows($('videoList'), rows);
  $('drop').classList.toggle('compact', rows.length > 0);
  $('listHeader').hidden = !rows.length;
  $('clear').hidden = !jobs.hasEnded();

  const ready = uploads.ready();
  setSourceSizes(ready.map((video) => video.file.size));
  $('start').disabled = !ready.length;
  $('start').textContent = ready.length > 1 ? `Compress ${ready.length} videos` : 'Compress';

  // The progress is also visible in the taskbar while the window is minimised.
  const current = jobs.current();
  document.title = current ? `${Math.floor(current.progress)}% - Video Compressor` : 'Video Compressor';

  const finished = jobs.finished().length;
  if (finished > finishedJobs) refreshLibrary();
  finishedJobs = finished;
}

initTheme();
initNavigation();
initOptions();
initLibrary();
initDropZone((files, problem) => {
  location.hash = '#/compress';
  showError(uploads.add(files, maxBytes) ?? problem);
});
$('clear').addEventListener('click', jobs.clearEnded);
$('settings').addEventListener('submit', (e) => {
  e.preventDefault();
  showError();
  uploads.start(selectedOptions());
});
window.addEventListener('focus', jobs.watch); // a video may have been started in another window
window.addEventListener('beforeunload', (e) => {
  if (uploads.isBusy()) e.preventDefault();
});
render();

const info = await fetch('/api/info').then((r) => r.json()).catch(() => null);
if (info) {
  maxBytes = info.maxBytes;
  $('outputDir').textContent = info.outputDir;
  setGpuEncoders(info.gpuEncoders);
  jobs.watch();
  refreshLibrary();
} else {
  showError(LOST_CONNECTION);
}
