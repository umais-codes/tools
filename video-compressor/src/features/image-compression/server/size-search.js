// Finds the settings that give the best picture of at most maxBytes, in as few tries as possible.
// encode(quality, scale) returns { bytes, ... }. The best result that fits is returned, or null.
const MAX_TRIES = 7;
const MARGIN = 0.96; // aims a little under the limit, because a size cannot be predicted exactly

// floor: below this the picture looks bad, so its dimensions are reduced instead, at quality "comfort".
// curve: file size at each quality compared with a middle quality, measured on photos.
const FORMATS = {
  jpeg: {
    start: 75, floor: 45, comfort: 62, top: 90,
    curve: [[40, 0.5], [50, 0.6], [60, 0.73], [68, 0.86], [75, 1], [80, 1.2], [85, 1.42], [90, 1.8]],
  },
  webp: {
    start: 78, floor: 45, comfort: 62, top: 90,
    curve: [[40, 0.63], [50, 0.73], [60, 0.83], [70, 0.94], [75, 1], [80, 1.22], [85, 1.55], [90, 2.1]],
  },
  avif: {
    start: 60, floor: 35, comfort: 48, top: 75,
    curve: [[30, 0.4], [35, 0.47], [45, 0.7], [55, 1], [62, 1.29], [70, 1.72], [75, 2.05]],
  },
};

// Reads a value from the curve, on a straight line between its points and beyond its ends.
function interpolate(points, x) {
  const i = Math.max(1, points.findIndex((point) => point[0] >= x));
  const [[x0, y0], [x1, y1]] = x > points.at(-1)[0] ? points.slice(-2) : [points[i - 1], points[i]];
  return y0 + ((x - x0) * (y1 - y0)) / (x1 - x0);
}

export async function searchQuality(format, maxBytes, encode) {
  const { start, floor, comfort, top, curve } = FORMATS[format];
  const toLogSize = curve.map(([quality, size]) => [quality, Math.log(size)]);
  const toQuality = toLogSize.map(([quality, size]) => [size, quality]);
  const logSize = (quality) => interpolate(toLogSize, quality);

  let quality = start;
  let scale = 1;
  let under = null; // the highest quality that fits at this scale
  let over = null; // the lowest quality that does not
  let best = null;
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    const result = await encode(quality, scale);
    if (result.bytes <= maxBytes) {
      if (!best || result.bytes > best.bytes) best = result;
      under = quality;
      if (result.bytes >= maxBytes * 0.9 || quality >= top) break;
    } else {
      over = quality;
    }
    if (under && over && over - under <= 1) break;

    const wanted = Math.log((MARGIN * maxBytes) / result.bytes);
    let next = Math.round(interpolate(toQuality, logSize(quality) + wanted));
    if (under) next = Math.max(next, under + 1);
    if (over) next = Math.min(next, over - 1);
    if (next < floor && !under) {
      const comfortBytes = result.bytes * Math.exp(logSize(comfort) - logSize(quality));
      scale *= Math.min(0.95, Math.max(0.05, ((MARGIN * maxBytes) / comfortBytes) ** 0.625));
      quality = comfort;
      over = null;
    } else {
      quality = Math.min(top, next);
    }
  }
  return best;
}

// PNG has only a few useful qualities, so they are tried from best to worst before it is made smaller.
export async function searchPng(maxBytes, encode, qualities) {
  let result;
  for (const quality of qualities) {
    result = await encode(quality, 1);
    if (result.bytes <= maxBytes) return result;
  }
  let scale = 1;
  for (let attempt = 1; attempt <= 5; attempt++) {
    scale *= Math.min(0.95, ((MARGIN * maxBytes) / result.bytes) ** 0.6);
    result = await encode(90, scale);
    if (result.bytes <= maxBytes) return result;
  }
  return null;
}
