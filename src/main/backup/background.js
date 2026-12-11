import { Worker } from 'node:worker_threads';
import { AppError } from '../domain/errors.js';
import { jobs } from './jobs.js';

const WORKER = new URL('./worker.js', import.meta.url);

/** One thread for one job. Nothing stays open between jobs, so a restore never meets a forgotten handle. */
function runInWorker(name, input) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER, { workerData: { name, input } });
    let answer = null;
    worker.on('message', (message) => { answer = message; });
    worker.on('error', reject);
    // Waiting for the end, and not only for the answer, means that all files are closed.
    worker.on('exit', (code) => {
      if (!answer) reject(new Error(`The backup worker ended with code ${code} during ${name}`));
      else if (answer.error) reject(revive(answer.error));
      else resolve(answer.result);
    });
  });
}

function revive({ expected, code, message, stack, details, syscall }) {
  const error = expected ? new AppError(code, message, details) : Object.assign(new Error(message), { code, syscall });
  error.stack = stack;
  return error;
}

/** The jobs, each in its own thread, so the window stays responsive. */
export const background = Object.fromEntries(
  Object.keys(jobs).map((name) => [name, (input) => runInWorker(name, input)]),
);
