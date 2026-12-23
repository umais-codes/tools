// Creates the three tools and connects them to the rest of the page.
import { describeCutOut } from '../../features/background-removal/client/describe.js';
import { createBackgroundOptions } from '../../features/background-removal/client/options.js';
import { describeVideo } from '../../features/compression/client/describe.js';
import { createVideoOptions } from '../../features/compression/client/options.js';
import { describeImage } from '../../features/image-compression/client/describe.js';
import { createImageOptions } from '../../features/image-compression/client/options.js';
import {
  initLibrary, isPicture, outputActions, outputUrl, refreshLibrary,
} from '../../features/output/client/library.js';
import { initDropZone } from '../../features/upload/client/drop-zone.js';
import { $ } from '../../shared/client/dom.js';
import { initCompare, openCompare } from './compare.js';
import { currentView, initNavigation, openView } from './navigation.js';
import { initTheme } from './theme.js';
import { createTool } from './tool.js';

const LOST_CONNECTION = 'The app has stopped. Start it again and this page will reconnect.';
let connected = true;

// Without a message it clears the last one, but not while the app is stopped.
function showError(message = connected ? '' : LOST_CONNECTION) {
  $('error').textContent = message;
  $('error').hidden = !message;
}

// A finished picture gets a thumbnail and can be viewed, next to the original if there is one.
function pictureRow(name, version, original) {
  const image = outputUrl(name, version);
  return {
    image,
    actions: [
      { label: original ? 'Compare' : 'View', onClick: () => openCompare({ name, image, original }) },
      ...outputActions(name),
    ],
  };
}
// This window may not have the original any more, browsers cannot show HEIC and TIFF, and a trimmed picture
// does not line up with its original.
function finishedPicture(job, original) {
  const comparable = original && !job.cropped && !/\.(hei[cf]|tiff?)$/i.test(original.name);
  return pictureRow(job.outputName, job.id, comparable ? original : undefined);
}

const videoOptions = createVideoOptions($('settings'));
const shared = {
  onChange: showProgressInTitle,
  onError: showError,
  onFinished: refreshLibrary,
  onConnection(ok) {
    connected = ok;
    showError();
  },
};
const plural = (count, noun) => (count > 1 ? ` ${count} ${noun}s` : '');
const tools = {};
tools.compress = createTool({
  ...shared,
  view: 'compressView',
  url: '/api/jobs',
  noun: 'video',
  options: videoOptions,
  describe: describeVideo,
  startLabel: (count) => `Compress${plural(count, 'video')}`,
  finishedRow: (job) => ({ actions: outputActions(job.outputName) }),
});
tools.images = createTool({
  ...shared,
  view: 'imagesView',
  url: '/api/image-jobs',
  noun: 'picture',
  options: createImageOptions($('imageSettings')),
  describe: describeImage,
  startLabel: (count) => `Compress${plural(count, 'image')}`,
  finishedRow: finishedPicture,
});
tools.background = createTool({
  ...shared,
  view: 'backgroundView',
  url: '/api/background-jobs',
  noun: 'picture',
  options: createBackgroundOptions($('backgroundSettings')),
  describe: describeCutOut,
  startLabel: (count) => (count > 1 ? `Remove ${count} backgrounds` : 'Remove background'),
  finishedRow: finishedPicture,
});
const allTools = Object.values(tools);

// The progress is also visible in the taskbar while the window is minimised.
function showProgressInTitle() {
  const job = Object.values(tools).map((tool) => tool.current()).find((current) => current?.progress > 0);
  document.title = job ? `${Math.floor(job.progress)}% - Media Tools` : 'Media Tools';
}

const isImage = ({ type, name }) => type.startsWith('image/') || /\.(jpe?g|png|webp|avif|gif|tiff?|bmp|hei[cf])$/i.test(name);
const isVideo = ({ type, name }) => type.startsWith('video/') || /\.(mkv|avi|mov|flv|wmv|ts|m4v|mp4|webm)$/i.test(name);

// Files dropped on the window go to the open tool. A picture on the video page goes to Compress images,
// and a video on a picture page goes to Compress videos.
function toolFor(file, open) {
  if (isImage(file)) return open === 'background' ? open : 'images';
  if (isVideo(file)) return 'compress';
  return tools[open] ? open : 'compress';
}

function addDropped(files, problem) {
  const open = currentView();
  const problems = [problem];
  const chosen = files.map((file) => toolFor(file, open));
  for (const name of new Set(chosen)) {
    problems.push(tools[name].add(files.filter((_, i) => chosen[i] === name)));
  }
  if (chosen.length && !chosen.includes(open)) openView(chosen[0]);
  showError(problems.filter(Boolean).join(' ') || undefined);
}

async function loadInfo() {
  const info = await fetch('/api/info').then((r) => r.json()).catch(() => null);
  if (!info) return showError(LOST_CONNECTION);
  $('outputDir').textContent = info.outputDir;
  videoOptions.setGpuEncoders(info.gpuEncoders);
  tools.compress.setLimits(info.video);
  tools.images.setLimits(info.images);
  tools.background.setLimits(info.background);
  for (const tool of allTools) tool.watch();
  return refreshLibrary();
}

initTheme();
initNavigation();
initCompare();
initLibrary(({ name, finishedAt }) => (isPicture(name) ? pictureRow(name, finishedAt) : { actions: outputActions(name) }));
initDropZone(addDropped);
// A file may have been started in another window, or setup.bat may have finished.
window.addEventListener('focus', loadInfo);
window.addEventListener('beforeunload', (e) => {
  if (allTools.some((tool) => tool.isBusy())) e.preventDefault();
});
for (const tool of allTools) tool.render();
await loadInfo();
