import { serveImageTasks } from '../../../shared/server/image-worker.js';

serveImageTasks(async () => (await import('./cut-out.js')).cutOut);
