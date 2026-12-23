import { FORMATS, QUALITY } from './options.js';

const CPU_ENCODERS = {
  h264: ['-c:v', 'libx264', '-preset', 'medium'],
  h265: ['-c:v', 'libx265', '-preset', 'medium', '-x265-params', 'log-level=error'],
  vp9: ['-c:v', 'libvpx-vp9', '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1'],
};

function cpuArgs(codec, { quality }, kbps) {
  const base = CPU_ENCODERS[codec];
  if (kbps) return [...base, ...bitrate(kbps)];
  const crf = ['-crf', String(QUALITY[quality][codec].cpu)];
  return codec === 'vp9' ? [...base, ...crf, '-b:v', '0'] : [...base, ...crf];
}

function gpuArgs(codec, { quality }, encoder, kbps) {
  const qp = kbps ? null : String(QUALITY[quality][codec].gpu);
  const base = ['-c:v', encoder];
  switch (encoder.split('_')[1]) {
    case 'nvenc':
      return [...base, '-rc', 'vbr', ...(kbps ? bitrate(kbps) : ['-cq', qp, '-b:v', '0'])];
    case 'amf':
      return [...base, '-quality', 'quality',
        ...(kbps ? ['-rc', 'vbr_peak', ...bitrate(kbps)] : ['-rc', 'cqp', '-qp_i', qp, '-qp_p', qp])];
    default:
      return [...base, ...(kbps ? bitrate(kbps) : ['-global_quality', qp])];
  }
}

// Aims for an average bitrate, so the size of the finished file is known in advance.
function bitrate(kbps) {
  return ['-b:v', `${kbps}k`, '-maxrate', `${kbps * 2}k`, '-bufsize', `${kbps * 4}k`];
}

// With kbps the video aims for that bitrate, otherwise for job.quality.
export function videoArgs(job, gpuEncoders, kbps) {
  const { codec, extension } = FORMATS[job.format];
  const args = job.speed === 'fast'
    ? gpuArgs(codec, job, gpuEncoders[codec], kbps)
    : cpuArgs(codec, job, kbps);
  // Without this tag Apple devices do not play H.265.
  return codec === 'h265' && extension === 'mp4' ? [...args, '-tag:v', 'hvc1'] : args;
}
