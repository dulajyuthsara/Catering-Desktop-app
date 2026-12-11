import { publish, realDisk } from '../../src/main/backup/files.js';
import { restoreBackup } from '../../src/main/backup/index.js';
import { jobs } from '../../src/main/backup/jobs.js';
import { createOffice, pathsIn } from './backup-office.js';

/**
 * A second process that is killed in the middle of its work, like a power cut. Arguments:
 * `backup <folder>` makes one backup after the other until it is killed.
 * `copy <folder> <synced folder> <moment>` kills itself at that moment of the copy into the synced folder.
 * `restore <folder> <file> <step>` kills itself at that step, or works until it is killed.
 */
const [mode, folder, file, fatalStep] = process.argv.slice(2);
const start = new Date('2026-12-05T10:00:00+05:30');
const die = () => process.kill(process.pid, 'SIGKILL');

if (mode === 'backup') {
  const office = createOffice({ after() {} }, { folder, today: '2026-12-05' });
  process.send('ready');
  for (;;) {
    office.clock = new Date(office.clock.getTime() + 1000);
    office.spend();
    await office.manager.run('manual');
  }
}

if (mode === 'copy') {
  const disk = {
    ...realDisk,
    async open(...args) {
      const handle = await realDisk.open(...args);
      let calls = 0;
      return {
        write(...rest) {
          calls += 1;
          if (fatalStep === 'write' && calls === 2) die();
          return handle.write(...rest);
        },
        async sync() {
          if (fatalStep === 'flush') die();
          await handle.sync();
        },
        close: () => handle.close(),
      };
    },
    hash(target) {
      if (fatalStep === 'read back') die();
      return realDisk.hash(target);
    },
    rename(from, to) {
      if (fatalStep === 'rename') die();
      return realDisk.rename(from, to);
    },
  };
  const work = { ...jobs, publish: (input) => publish(input, input.folder === file ? disk : realDisk) };
  const office = createOffice({ after() {} }, { folder, work, today: '2026-12-05' });
  process.send('ready');
  await office.manager.run('manual');
}

if (mode === 'restore') {
  process.send('ready');
  await restoreBackup({
    file, paths: pathsIn(folder), appVersion: '1.0.0', now: () => start, operator: 'Kamala',
    logger: { info() {}, warn() {}, error() {} },
    onStep(step) {
      if (step === fatalStep) die();
    },
  });
  process.disconnect();
}
