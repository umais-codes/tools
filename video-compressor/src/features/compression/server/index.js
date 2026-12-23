import { createJobQueue } from '../../../shared/server/job-queue.js';
import { createJobRoutes } from '../../../shared/server/job-routes.js';
import { encode } from './encode.js';
import { FORMATS, parseOptions } from './options.js';
import { encodeToSize } from './size-limit.js';

export { findFfmpeg, findGpuEncoders } from './find-ffmpeg.js';

// encoders: { ffmpeg, gpuEncoders }, where ffmpeg is undefined if it is not installed. receive and createOutput come from the other features.
export function createCompression({ encoders, receive, createOutput }) {
  const queue = createJobQueue({
    createOutput,
    work: (job) => (job.maxBytes ? encodeToSize(job, encoders) : encode(job, encoders)),
  });

  const isReady = () => Boolean(encoders.ffmpeg);
  return {
    isReady,
    stopAll: queue.stopAll,
    routes: createJobRoutes({
      name: 'jobs',
      queue,
      isReady,
      receive,
      parse: (query) => parseOptions(query, encoders.gpuEncoders),
      createJob: (video, options) => ({
        ...options,
        maxBytes: options.percent ? video.size * (1 - options.percent / 100) : options.maxBytes,
        extension: FORMATS[options.format].extension,
        suffix: 'compressed',
      }),
    }),
  };
}
