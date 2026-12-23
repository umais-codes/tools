import fs from 'node:fs';
import path from 'node:path';
import { makeReadable, onlyImages } from '../../../shared/server/image-file.js';
import { createJobQueue } from '../../../shared/server/job-queue.js';
import { createJobRoutes } from '../../../shared/server/job-routes.js';
import { ROOT } from '../../../shared/server/paths.js';
import { createWorkerProcess } from '../../../shared/server/worker-process.js';
import { isModelReady } from './model.js';
import { createJob, parseOptions } from './options.js';

const PACKAGES = ['sharp', 'onnxruntime-node'];
// onnxruntime sends usage statistics to Microsoft unless this is set before it starts. Nothing may leave this PC.
const PRIVATE = { ORT_DISABLE_TELEMETRY: '1' };

// receive and createOutput come from the other features.
export function createBackgroundRemoval({ ffmpeg, receive, createOutput }) {
  const worker = createWorkerProcess(path.join(import.meta.dirname, 'worker.js'), PRIVATE);
  const queue = createJobQueue({
    createOutput,
    async work(job) {
      await makeReadable(job, ffmpeg);
      const { input, output, size, colour, crop, format } = job;
      const task = { input, output, size, colour, crop, format };
      Object.assign(job, await worker.run(job, task, (stage) => { job.stage = stage; }));
    },
  });

  // False until setup.bat has been run.
  const isReady = () => isModelReady()
    && PACKAGES.every((name) => fs.existsSync(path.join(ROOT, 'node_modules', name, 'package.json')));
  return {
    isReady,
    stopAll() {
      queue.stopAll();
      worker.stop();
    },
    routes: createJobRoutes({
      name: 'background-jobs', queue, isReady, receive: onlyImages(receive), parse: parseOptions, createJob,
    }),
  };
}
