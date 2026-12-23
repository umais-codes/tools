import { serveImageTasks } from '../../../shared/server/image-worker.js';

serveImageTasks(async () => (await import('./encode-image.js')).encodeImage);
