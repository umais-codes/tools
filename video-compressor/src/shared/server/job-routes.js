import { HttpError, sendJson } from './http.js';

// The addresses the page uses for one tool: list, add and remove its jobs.
// isReady() is false while something the tool needs is not installed.
// parse(query) checks the options before the file is read. receive(req, name) saves the file.
// createJob(upload, options) gives the fields for queue.add.
export function createJobRoutes({ name, queue, isReady, parse, receive, createJob }) {
  return [
    {
      method: 'GET',
      path: new RegExp(`^/api/${name}$`),
      handler: (req, res) => sendJson(res, 200, queue.list().map(publicJob)),
    },
    {
      method: 'POST',
      path: new RegExp(`^/api/${name}$`),
      async handler(req, res, { query }) {
        if (!isReady()) throw new HttpError(503, 'This tool is not set up yet.');
        const options = parse(query);
        const upload = await receive(req, query.get('name'));
        sendJson(res, 201, publicJob(queue.add(upload, createJob(upload, options))));
      },
    },
    {
      method: 'DELETE',
      path: new RegExp(`^/api/${name}/([0-9a-f-]{36})$`),
      handler(req, res, { params: [id] }) {
        if (!queue.remove(id)) throw new HttpError(404, 'Not found');
        sendJson(res, 200, { ok: true });
      },
    },
  ];
}

// Only what the page needs. Fields a tool does not use are left out of the answer.
function publicJob(job) {
  return {
    id: job.id,
    name: job.name,
    status: job.status,
    progress: job.progress,
    stage: job.stage,
    attempt: job.attempt,
    secondsLeft: job.secondsLeft,
    inputSize: job.inputSize,
    outputSize: job.outputSize,
    outputName: job.outputName,
    width: job.width,
    height: job.height,
    cropped: job.cropped,
    note: job.note,
    error: job.error,
  };
}
