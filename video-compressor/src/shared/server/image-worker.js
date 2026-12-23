import os from 'node:os';

// What is known to go wrong, in words for the page. The original messages can contain file paths.
const KNOWN_FAILURES = [
  [/pixel limit/i, 'This picture is too large. Make it smaller in an image editor and try again.'],
  [/too large for the/i, 'This picture is too large for the chosen format. Choose JPEG or a smaller largest side.'],
  [/unsupported image format|premature end|corrupt|invalid|bad seek|truncated|out of order/i, 'This file is damaged or is not a picture that this app can open.'],
  [/ENOSPC|No space left/i, 'The disk is full. Free some space and try again.'],
  [/Cannot find (package|module)|ERR_DLOPEN_FAILED|Could not load/i, 'The image tools could not be loaded. Close the app, run setup.bat and start it again.'],
];

// An error whose message is already meant for the page.
export class ImageError extends Error {}

function explain(error) {
  if (error instanceof ImageError) return error.message;
  const known = KNOWN_FAILURES.find(([pattern]) => pattern.test(`${error.code} ${error.message}`));
  return known?.[1] ?? 'This picture could not be processed. The terminal window shows the details.';
}

// The part of a worker.js that is the same for every image tool.
// load() imports the packages. It runs at the first task, so a missing package is an answer and not a crash.
export function serveImageTasks(load) {
  try {
    // Keeps the PC usable while pictures are being processed.
    os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
  } catch { /* not essential */ }
  process.on('disconnect', () => process.exit(0)); // the app has stopped
  process.on('message', async (task) => {
    try {
      const handle = await load();
      process.send({ done: await handle(task, (stage) => process.send({ stage })) });
    } catch (error) {
      process.send({ error: explain(error), cause: error.stack });
    }
  });
}
