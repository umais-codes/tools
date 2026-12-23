export function formatSize(bytes) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// How much a compressed file saves, as parts of a row.
export function describeSaving({ inputSize, outputSize, note }) {
  const saved = Math.round((1 - outputSize / inputSize) * 100);
  const sizes = `${formatSize(inputSize)} to ${formatSize(outputSize)}`;
  if (saved >= 1) return { detail: `${sizes}, ${saved}% smaller` };
  const advice = 'No smaller. It was already well compressed: keep the original or compress it more.';
  return { detail: sizes, note: [advice, note].filter(Boolean).join(' '), tone: '' };
}
