import sharp from 'sharp';

// Pixels on the edge of the subject are a mix of the subject and the old background, which would show as a
// coloured line on a new background. This estimates both colours around every pixel, so the old one can be
// taken out. The method is "blur fusion" (Forte, 2021), on a reduced copy because the colours change slowly.
const WORKING_SIZE = 768;

// Average of the square of pixels within radius r. Running sums keep it fast for any radius.
function boxBlur(source, width, height, channels, r) {
  const rowLength = width * channels;
  const across = new Float32Array(source.length);
  const result = new Float32Array(source.length);
  for (let y = 0; y < height; y++) {
    for (let c = 0; c < channels; c++) {
      const start = y * rowLength + c;
      let sum = 0;
      let count = 0;
      for (let x = 0; x <= r && x < width; x++, count++) sum += source[start + x * channels];
      for (let x = 0; x < width; x++) {
        across[start + x * channels] = sum / count;
        if (x + r + 1 < width) { sum += source[start + (x + r + 1) * channels]; count++; }
        if (x >= r) { sum -= source[start + (x - r) * channels]; count--; }
      }
    }
  }
  const sums = new Float64Array(rowLength);
  let count = 0;
  for (let y = 0; y <= r && y < height; y++, count++) {
    for (let i = 0; i < rowLength; i++) sums[i] += across[y * rowLength + i];
  }
  for (let y = 0; y < height; y++) {
    for (let i = 0; i < rowLength; i++) result[y * rowLength + i] = sums[i] / count;
    if (y + r + 1 < height) {
      for (let i = 0; i < rowLength; i++) sums[i] += across[(y + r + 1) * rowLength + i];
      count++;
    }
    if (y >= r) {
      for (let i = 0; i < rowLength; i++) sums[i] -= across[(y - r) * rowLength + i];
      count--;
    }
  }
  return result;
}

const clamp = (value) => Math.min(255, Math.max(0, value));

// One round: blurs the subject and the background separately, each weighted by how much of it is in a pixel.
function estimate(image, subject, background, alpha, width, height, r) {
  const pixels = width * height;
  const weightedSubject = new Float32Array(pixels * 4); // red, green, blue, weight
  const weightedBackground = new Float32Array(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    const a = alpha[i];
    for (let c = 0; c < 3; c++) {
      weightedSubject[i * 4 + c] = subject[i * 3 + c] * a;
      weightedBackground[i * 4 + c] = background[i * 3 + c] * (1 - a);
    }
    weightedSubject[i * 4 + 3] = a;
    weightedBackground[i * 4 + 3] = 1 - a;
  }
  const blurredSubject = boxBlur(weightedSubject, width, height, 4, r);
  const blurredBackground = boxBlur(weightedBackground, width, height, 4, r);
  const result = {
    sharp: new Float32Array(pixels * 3), subject: new Float32Array(pixels * 3), background: new Float32Array(pixels * 3),
  };
  for (let i = 0; i < pixels; i++) {
    const a = alpha[i];
    for (let c = 0; c < 3; c++) {
      const f = blurredSubject[i * 4 + c] / (blurredSubject[i * 4 + 3] + 1e-5);
      const b = blurredBackground[i * 4 + c] / (blurredBackground[i * 4 + 3] + 1e-5);
      result.subject[i * 3 + c] = f;
      result.background[i * 3 + c] = b;
      result.sharp[i * 3 + c] = clamp(f + a * (image[i * 3 + c] - a * f - (1 - a) * b));
    }
  }
  return result;
}

// picture: { rgb, width, height }, mask: { data, width, height } with one byte per pixel.
// Returns the colours of the subject and of the old background for every pixel of the picture.
export async function estimateEdgeColours({ rgb, width, height }, mask) {
  const scale = Math.min(1, WORKING_SIZE / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const image = await sharp(rgb, { raw: { width, height, channels: 3 } }).resize(w, h, { fit: 'fill' }).raw().toBuffer();
  const smallMask = await sharp(mask.data, { raw: { width: mask.width, height: mask.height, channels: 1 } })
    .resize(w, h, { fit: 'fill', kernel: 'linear' }).toColourspace('b-w').raw().toBuffer();
  const alpha = Float32Array.from(smallMask, (value) => value / 255);

  const radius = (part) => Math.max(1, Math.round(part * Math.max(w, h)));
  const wide = estimate(image, image, image, alpha, w, h, radius(0.09));
  const fine = estimate(image, wide.sharp, wide.background, alpha, w, h, radius(0.006));

  const enlarge = (colours) => sharp(Buffer.from(Uint8Array.from(colours, clamp)), { raw: { width: w, height: h, channels: 3 } })
    .resize(width, height, { fit: 'fill', kernel: 'linear' }).raw().toBuffer();
  return { subject: await enlarge(fine.subject), background: await enlarge(fine.background) };
}
