import { fork } from 'node:child_process';

const IDLE_MS = 60_000; // then the process ends and its memory is free again

// Runs a feature's worker.js in a process of its own. That way the work can be stopped at any moment,
// and a crash or a missing package never reaches the server. env has extra environment variables for it.
export function createWorkerProcess(file, env = {}) {
  let child = null;
  let idleTimer;

  function start() {
    const started = fork(file, {
      execArgv: [], env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    started.on('exit', () => { if (child === started) child = null; });
    started.on('error', () => {}); // reported by run(), which also listens
    return started;
  }

  function stop() {
    clearTimeout(idleTimer);
    const stopping = child;
    child = null; // so the next task never goes to a process that is ending
    stopping?.kill();
  }

  return {
    stop,

    // Gives the task to the worker and returns its answer. onStage(stage) tells what it is doing.
    run(job, task, onStage) {
      if (job.status === 'cancelled') throw new Error('Cancelled');
      clearTimeout(idleTimer);
      child ??= start();
      const worker = child;
      job.child = worker;
      return new Promise((resolve, reject) => {
        function onMessage({ stage, done, error, cause }) {
          if (stage) return onStage(stage);
          release();
          idleTimer = setTimeout(stop, IDLE_MS).unref();
          return error ? reject(new Error(error, { cause })) : resolve(done);
        }
        // Waiting for the end of the process means Windows has let go of its files.
        function onExit(code) {
          release();
          reject(new Error('The work on this picture stopped unexpectedly. The PC may be low on memory: close some programs and try again.', { cause: `The process ended with code ${code}` }));
        }
        function release() {
          job.child = null; // the worker now waits for the next picture, so this job must not stop it
          worker.off('message', onMessage);
          worker.off('exit', onExit);
          worker.off('error', onExit);
        }
        worker.on('message', onMessage);
        worker.on('exit', onExit);
        worker.on('error', onExit);
        worker.send(task);
      });
    },
  };
}
