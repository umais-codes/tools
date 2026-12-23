import { spawnSync } from 'node:child_process';

export function findFfmpeg() {
  const candidates = [process.env.FFMPEG_PATH, 'D:\\VideoStudio\\tools\\ffmpeg\\bin\\ffmpeg.exe', 'ffmpeg'];
  return candidates.find(
    (c) => c && spawnSync(c, ['-version'], { windowsHide: true, stdio: 'ignore' }).status === 0,
  );
}

// Being listed is not enough: a short test encode shows whether the GPU encoder really works.
function works(ffmpeg, encoder) {
  const args = ['-v', 'error', '-f', 'lavfi', '-i', 'color=black:s=640x360:r=30',
    '-frames:v', '10', '-pix_fmt', 'yuv420p', '-c:v', encoder, '-f', 'null', '-'];
  return spawnSync(ffmpeg, args, { windowsHide: true, stdio: 'ignore', timeout: 15000 }).status === 0;
}

// Returns the working graphics card encoder for each codec, such as { h264: 'h264_amf', h265: 'hevc_amf' }.
export function findGpuEncoders(ffmpeg) {
  const brand = ['nvenc', 'amf', 'qsv'].find((b) => works(ffmpeg, `h264_${b}`));
  if (!brand) return {};
  return {
    h264: `h264_${brand}`,
    ...(works(ffmpeg, `hevc_${brand}`) && { h265: `hevc_${brand}` }),
  };
}
