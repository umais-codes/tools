import fsp from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

// Works on one job at a time, in the order they were added. Each tool has a queue of its own,
// so a picture never waits for a long video.
// work(job) turns job.input into job.output. To make a job stoppable it sets job.child to the
// process that does the work.
export function createJobQueue({ work, createOutput }) {
  const jobs = new Map();
  let queue = Promise.resolve();

  async function run(job) {
    let output;
    try {
      if (job.status === 'cancelled') return;
      job.status = 'working';
      output = createOutput(job.extension, job.suffix);
      job.output = output.file;
      await work(job);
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

    // fields: { extension, suffix } for the finished file, and whatever work() needs.
    add(upload, fields) {
      const job = {
        id: randomUUID(),
        ...fields,
        input: upload.file,
        inputSize: upload.size,
        name: upload.name,
        status: 'queued',
        progress: 0,
      };
      jobs.set(job.id, job);
      queue = queue.then(() => run(job));
      return job;
    },

    // Takes the job off the list and stops it if it has not ended. A finished file stays on disk.
    remove(id) {
      const job = jobs.get(id);
      if (!job) return false;
      // Its turn may be hours away, so the disk space is freed now.
      if (job.status === 'queued') fsp.rm(job.input, { force: true }).catch(() => {});
      if (job.status === 'queued' || job.status === 'working') {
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
