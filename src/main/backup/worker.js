import { parentPort, workerData } from 'node:worker_threads';
import { jobs } from './jobs.js';

/** Runs one job and ends. Errors are sent as data, because a thrown object loses its type and code. */
const { name, input } = workerData;
try {
  parentPort.postMessage({ result: await jobs[name](input) });
} catch (error) {
  const { code, message, stack, details, syscall } = error;
  parentPort.postMessage({ error: { expected: error.name === 'AppError', code, message, stack, details, syscall } });
}
