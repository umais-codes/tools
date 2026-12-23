import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

// The name starts with the id of the process that made it, so another running copy of the app
// is never robbed of its files.
const TEMP_NAME = /^(\d+)-[0-9a-f-]{36}\.temp\.\w+$/;

export const tempName = (extension) => `${process.pid}-${randomUUID()}.temp.${extension}`;
export const isTempName = (name) => TEMP_NAME.test(name);

function isRunning(pid) {
  try {
    process.kill(pid, 0); // signal 0 only asks whether the process exists
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

// Removes files left behind by a copy of the app that was closed in the middle of a job.
export function removeStaleTempFiles(folder) {
  for (const name of fs.readdirSync(folder)) {
    const pid = Number(name.match(TEMP_NAME)?.[1]);
    if (!pid || isRunning(pid)) continue;
    try {
      fs.rmSync(path.join(folder, name), { force: true });
    } catch { /* open in another program: removed at a later start */ }
  }
}
