import { formatSize } from '../../../shared/client/format.js';
import { sendFile } from './send-file.js';

// Files that are not on the server yet. Each is 'ready', then 'waiting', then 'reading'.
// url is where the tool takes its files. noun is what they are called: 'video' or 'picture'.
export function createUploadQueue({ url, noun, onChange, onUploaded }) {
  let items = [];
  let nextKey = 1;

  const drop = (item) => { items = items.filter((v) => v !== item); };

  // One at a time, so the disk is not asked to copy several big files at once.
  function sendNext() {
    if (items.some((v) => v.state === 'reading')) return;
    const item = items.find((v) => v.state === 'waiting');
    if (!item) return;
    Object.assign(item, { state: 'reading', percent: 0 });
    const params = new URLSearchParams({ name: item.file.name, ...item.options });
    item.request = sendFile(`${url}?${params}`, item.file, {
      onProgress(percent) {
        item.percent = percent;
        onChange();
      },
      onDone(job) {
        drop(item);
        onUploaded(job, item.file);
        sendNext();
      },
      onError(message) {
        Object.assign(item, { state: 'ready', problem: message });
        onChange();
        sendNext();
      },
    });
  }

  function remove(item) {
    item.request?.abort();
    drop(item);
    onChange();
    sendNext();
  }

  return {
    ready: () => items.filter((v) => v.state === 'ready'),
    isBusy: () => items.some((v) => v.state !== 'ready'),

    // Returns a message if some files could not be added.
    add(files, maxBytes) {
      const tooBig = files.filter((file) => file.size > maxBytes);
      for (const file of files) {
        const known = items.some((v) => v.file.name === file.name && v.file.size === file.size
          && v.file.lastModified === file.lastModified);
        if (!tooBig.includes(file) && !known) items.push({ key: `file-${nextKey++}`, file, state: 'ready' });
      }
      onChange();
      if (!tooBig.length) return undefined;
      return `Larger than the ${formatSize(maxBytes)} limit: ${tooBig.map((file) => file.name).join(', ')}`;
    },

    start(options) {
      for (const item of items) {
        if (item.state === 'ready') Object.assign(item, { state: 'waiting', options, problem: undefined });
      }
      onChange();
      sendNext();
    },

    rows: () => items.map((item) => ({
      key: item.key,
      name: item.file.name,
      detail: {
        ready: () => `${formatSize(item.file.size)}, ready`,
        waiting: () => `${formatSize(item.file.size)}, waiting`,
        reading: () => `Reading the ${noun}, ${Math.floor(item.percent)}%`,
      }[item.state](),
      note: item.problem,
      tone: item.problem ? 'error' : '',
      percent: item.state === 'reading' ? item.percent : undefined,
      actions: [{ label: item.state === 'ready' ? 'Remove' : 'Cancel', onClick: () => remove(item) }],
    })),
  };
}
