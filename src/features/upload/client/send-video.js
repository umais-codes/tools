// Returns the request, so the caller can abort() it. Neither callback runs after an abort.
export function sendVideo(url, file, { onProgress, onDone, onError }) {
  // XMLHttpRequest because fetch cannot report upload progress.
  const request = new XMLHttpRequest();
  request.open('POST', url);
  request.responseType = 'json';
  request.upload.onprogress = (e) => {
    onProgress((e.loaded / e.total) * 100);
  };
  request.onload = () => {
    if (request.status === 201) onDone(request.response);
    else onError(request.response?.error ?? 'The video could not be read.');
  };
  request.onerror = async () => {
    const readable = await file.slice(0, 1).arrayBuffer().then(() => true, () => false);
    onError(readable
      ? 'The connection to the app was lost. Check that it is still running and that the disk is not full.'
      : 'This video was moved or changed. Remove it and add it again.');
  };
  request.send(file);
  return request;
}
