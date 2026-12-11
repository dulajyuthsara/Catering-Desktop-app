import * as electron from 'electron';
import { backupEngine } from './app/backup-engine.js';
import { runProgram } from './app/program.js';

runProgram({ electron, engine: backupEngine }).catch((error) => {
  // Thrown again outside the promise, so a failed start is shown like any other defect.
  setImmediate(() => { throw error; });
});
