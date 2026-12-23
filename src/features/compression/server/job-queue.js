import fsp from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { encode } from './encode.js';
import { FORMATS } from './options.js';
import { encodeToSize } from './size-limit.js';

export function createJobQueue({ encoders, createOutput }) {
  const jobs = new Map();
  let queue = Promise.resolve();

  async function run(job) {
    let output;
    try {
      if (job.status === 'cancelled') return;
      job.status = 'compressing';
      output = createOutput(FORMATS[job.format].extension);
      job.output = output.file;
      await (job.maxBytes ? encodeToSize(job, encoders) : encode(job, encoders));
      if (job.status === 'cancelled') throw new Error('Cancelled');
      job.outputSize = (await fsp.stat(output.file)).size;
      const finished = output;
      output = null; // complete, so it is not thrown away even if it cannot get its final name
      job.outputName = path.basename(await finished.save(job.name));
      job.progress = 100;
      job.status = 'done';
    } catch (error) {
      if (job.status !== 'cancelled') {
        job.status = 'error';
        job.error = error.message;
        console.error(`Failed: ${job.name}\n${error.message}\n${error.cause ?? ''}`);
      }
      await output?.discard().catch(() => {});
    } finally {
      job.child = null;
      await fsp.rm(job.input, { force: true }).catch(() => {});
    }
  }

  return {
    list: () => [...jobs.values()],

    add(video, options) {
      const job = {
        id: randomUUID(),
        ...options,
        input: video.file,
        inputSize: video.size,
        name: video.name,
        maxBytes: options.percent ? video.size * (1 - options.percent / 100) : options.maxBytes,
        status: 'queued',
        progress: 0,
      };
      jobs.set(job.id, job);
      queue = queue.then(() => run(job)); // one video at a time
      return job;
    },

    // Takes the job off the list and stops it if it has not ended. A finished video stays on disk.
    remove(id) {
      const job = jobs.get(id);
      if (!job) return false;
      // Its turn may be hours away, so the disk space is freed now.
      if (job.status === 'queued') fsp.rm(job.input, { force: true }).catch(() => {});
      if (job.status === 'queued' || job.status === 'compressing') {
        job.status = 'cancelled';
        job.child?.kill();
      }
      return jobs.delete(id);
    },

    stopAll() {
      for (const job of jobs.values()) job.child?.kill();
    },
  };
}
