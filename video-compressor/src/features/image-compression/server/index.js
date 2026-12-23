import fs from 'node:fs';
import path from 'node:path';
import { makeReadable, onlyImages } from '../../../shared/server/image-file.js';
import { createJobQueue } from '../../../shared/server/job-queue.js';
import { createJobRoutes } from '../../../shared/server/job-routes.js';
import { ROOT } from '../../../shared/server/paths.js';
import { createWorkerProcess } from '../../../shared/server/worker-process.js';
import { createJob, parseOptions } from './options.js';

// receive and createOutput come from the other features.
export function createImageCompression({ ffmpeg, receive, createOutput }) {
  const worker = createWorkerProcess(path.join(import.meta.dirname, 'worker.js'));
  const queue = createJobQueue({
    createOutput,
    async work(job) {
      await makeReadable(job, ffmpeg);
      const { input, output, type, format, quality, maxBytes, maxSide, details } = job;
      Object.assign(job, await worker.run(job, { input, output, type, format, quality, maxBytes, maxSide, details }));
    },
  });

  // False until setup.bat has been run.
  const isReady = () => fs.existsSync(path.join(ROOT, 'node_modules/sharp/package.json'));
  return {
    isReady,
    stopAll() {
      queue.stopAll();
      worker.stop();
    },
    routes: createJobRoutes({
      name: 'image-jobs', queue, isReady, receive: onlyImages(receive), parse: parseOptions, createJob,
    }),
  };
}
