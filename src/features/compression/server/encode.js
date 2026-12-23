import os from 'node:os';
import { spawn } from 'node:child_process';
import { FORMATS } from './options.js';
import { videoArgs } from './video-args.js';

// Limits the short side, so portrait phone videos work too. Never enlarges, always even numbers.
function scaleFilter(limit) {
  if (!limit) return "scale=w='trunc(iw/2)*2':h='trunc(ih/2)*2'";
  return `scale=w='if(gt(iw,ih),-2,trunc(min(${limit},iw)/2)*2)':h='if(gt(iw,ih),trunc(min(${limit},ih)/2)*2,-2)'`;
}

const AUDIO_ARGS = {
  aac: ['-c:a', 'aac'],
  // Opus refuses some surround layouts, so those are converted to the closest one it accepts.
  libopus: ['-c:a', 'libopus', '-af', 'aformat=channel_layouts=7.1|6.1|5.1|5.0|quad|3.0|stereo|mono'],
};

const KNOWN_FAILURES = [
  ['Invalid data found when processing input', 'This file is damaged or is not a video.'],
  ['matches no streams', 'This file has no picture, only sound or other data.'],
  ['No space left on device', 'The disk is full. Free some space and try again.'],
];

// The message is for the page. The cause has the details from FFmpeg, for the terminal.
function failure(log, code) {
  const known = KNOWN_FAILURES.find(([text]) => log.includes(text));
  return new Error(known?.[1] ?? 'FFmpeg stopped unexpectedly. The terminal window shows the details.', {
    cause: log.trim().split('\n').slice(-5).join('\n') || `FFmpeg exited with code ${code}`,
  });
}

function parseDuration(log) {
  const m = log.match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
}

// duration is in seconds, or 0 if FFmpeg cannot tell.
export function probe(job, { ffmpeg }) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, ['-hide_banner', '-nostdin', '-i', job.input],
      { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    job.child = child;
    let log = '';
    child.stderr.on('data', (chunk) => { log += chunk; });
    child.on('error', reject);
    child.on('close', (code) => {
      const duration = parseDuration(log);
      if (!duration && log.includes(KNOWN_FAILURES[0][0])) reject(failure(log, code));
      else resolve({ duration, hasSound: /Stream #0:\d+.*: Audio:/.test(log) });
    });
  });
}

// Runs FFmpeg for one job and keeps job.progress, job.speedFactor and job.secondsLeft up to date.
// With bitrate ({ video, audio } in kbit/s) it aims for a size, otherwise for job.quality.
export function encode(job, { ffmpeg, gpuEncoders }, bitrate) {
  return new Promise((resolve, reject) => {
    if (job.status === 'cancelled') throw new Error('Cancelled');
    const { extension, audio } = FORMATS[job.format];
    const args = [
      '-hide_banner', '-nostdin', '-y',
      '-i', job.input,
      '-map', '0:v:0',
      '-vf', scaleFilter(job.resolution),
      ...videoArgs(job, gpuEncoders, bitrate?.video),
      '-pix_fmt', 'yuv420p',
      ...(job.sound === 'remove' ? [] : ['-map', '0:a:0?', ...AUDIO_ARGS[audio], '-b:a', `${bitrate?.audio || 128}k`]),
      ...(['mp4', 'mov'].includes(extension) ? ['-movflags', '+faststart'] : []),
      '-progress', 'pipe:1', '-nostats',
      job.output,
    ];
    const child = spawn(ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    job.child = child;
    try {
      // Keeps the PC usable while a long video is being compressed.
      os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
    } catch { /* not essential */ }

    let duration = 0;
    let log = '';
    child.stderr.on('data', (chunk) => {
      log = (log + chunk).slice(-8000);
      duration ||= parseDuration(log);
    });

    let pending = '';
    child.stdout.on('data', (chunk) => {
      const lines = (pending + chunk).split('\n');
      pending = lines.pop();
      for (const line of lines) {
        const [key, value] = line.trim().split('=');
        if (key === 'out_time_us' && duration && Number(value) > 0) {
          // FFmpeg may report the sound, which can be ahead of the picture. Never goes back.
          job.progress = Math.max(job.progress, Math.min(99.9, (Number(value) / 1e6 / duration) * 100));
        } else if (key === 'speed' && parseFloat(value) > 0) {
          job.speedFactor = parseFloat(value);
          if (duration) job.secondsLeft = (duration * (1 - job.progress / 100)) / job.speedFactor;
        }
      }
    });

    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(failure(log, code));
    });
  });
}
