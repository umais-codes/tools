import { HttpError, sendJson } from '../../../shared/server/http.js';
import { createJobQueue } from './job-queue.js';
import { parseOptions } from './options.js';

export { findFfmpeg, findGpuEncoders } from './find-ffmpeg.js';

// encoders: { ffmpeg, gpuEncoders }. receiveVideo and createOutput come from the other features.
export function createCompression({ encoders, receiveVideo, createOutput }) {
  const queue = createJobQueue({ encoders, createOutput });

  return {
    stopAll: queue.stopAll,
    routes: [
      {
        method: 'GET',
        path: /^\/api\/jobs$/,
        handler: (req, res) => sendJson(res, 200, queue.list().map(publicJob)),
      },
      {
        method: 'POST',
        path: /^\/api\/jobs$/,
        async handler(req, res, { query }) {
          const options = parseOptions(query, encoders.gpuEncoders);
          const video = await receiveVideo(req, query.get('name'));
          sendJson(res, 201, publicJob(queue.add(video, options)));
        },
      },
      {
        method: 'DELETE',
        path: /^\/api\/jobs\/([0-9a-f-]{36})$/,
        handler(req, res, { params: [id] }) {
          if (!queue.remove(id)) throw new HttpError(404, 'Not found');
          sendJson(res, 200, { ok: true });
        },
      },
    ],
  };
}

function publicJob(job) {
  return {
    id: job.id,
    name: job.name,
    status: job.status,
    progress: job.progress,
    attempt: job.attempt,
    secondsLeft: job.secondsLeft,
    inputSize: job.inputSize,
    outputSize: job.outputSize,
    outputName: job.outputName,
    error: job.error,
  };
}
