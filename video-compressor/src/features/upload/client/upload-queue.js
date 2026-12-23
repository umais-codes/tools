import { formatSize } from '../../../shared/client/format.js';
import { sendVideo } from './send-video.js';

// Videos that are not on the server yet. Each is 'ready', then 'waiting', then 'reading'.
export function createUploadQueue({ onChange, onUploaded }) {
  let videos = [];
  let nextKey = 1;

  const drop = (video) => { videos = videos.filter((v) => v !== video); };

  // One at a time, so the disk is not asked to copy several big files at once.
  function sendNext() {
    if (videos.some((v) => v.state === 'reading')) return;
    const video = videos.find((v) => v.state === 'waiting');
    if (!video) return;
    Object.assign(video, { state: 'reading', percent: 0 });
    const params = new URLSearchParams({ name: video.file.name, ...video.options });
    video.request = sendVideo(`/api/jobs?${params}`, video.file, {
      onProgress(percent) {
        video.percent = percent;
        onChange();
      },
      onDone(job) {
        drop(video);
        onUploaded(job);
        sendNext();
      },
      onError(message) {
        Object.assign(video, { state: 'ready', problem: message });
        onChange();
        sendNext();
      },
    });
  }

  function remove(video) {
    video.request?.abort();
    drop(video);
    onChange();
    sendNext();
  }

  return {
    ready: () => videos.filter((v) => v.state === 'ready'),
    isBusy: () => videos.some((v) => v.state !== 'ready'),

    // Returns a message if some files could not be added.
    add(files, maxBytes) {
      const tooBig = files.filter((file) => file.size > maxBytes);
      for (const file of files) {
        const known = videos.some((v) => v.file.name === file.name && v.file.size === file.size
          && v.file.lastModified === file.lastModified);
        if (!tooBig.includes(file) && !known) videos.push({ key: `file-${nextKey++}`, file, state: 'ready' });
      }
      onChange();
      if (!tooBig.length) return undefined;
      return `Larger than the ${formatSize(maxBytes)} limit: ${tooBig.map((file) => file.name).join(', ')}`;
    },

    start(options) {
      for (const video of videos) {
        if (video.state === 'ready') Object.assign(video, { state: 'waiting', options, problem: undefined });
      }
      onChange();
      sendNext();
    },

    rows: () => videos.map((video) => ({
      key: video.key,
      name: video.file.name,
      detail: {
        ready: () => `${formatSize(video.file.size)}, ready`,
        waiting: () => `${formatSize(video.file.size)}, waiting`,
        reading: () => `Reading the video, ${Math.floor(video.percent)}%`,
      }[video.state](),
      note: video.problem,
      tone: video.problem ? 'error' : '',
      percent: video.state === 'reading' ? video.percent : undefined,
      actions: [{ label: video.state === 'ready' ? 'Remove' : 'Cancel', onClick: () => remove(video) }],
    })),
  };
}
