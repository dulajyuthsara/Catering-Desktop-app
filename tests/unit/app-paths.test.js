import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { clearTemp, pathsIn, prepareFolders, resolveDataFolder } from '../../src/main/app/paths.js';

function temporary(t) {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'lakshitha-paths-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

const refused = (code) => (error) => error.code === code;

describe('data folder (ADR 0005, PC-25)', () => {
  test('is under ProgramData, and --data-dir replaces it', (t) => {
    const folder = temporary(t);
    assert.equal(resolveDataFolder({ env: { ProgramData: folder } }), path.join(folder, 'Lakshitha Catering'));
    assert.equal(resolveDataFolder({ argv: ['app.exe', `--data-dir=${folder}`], env: { ProgramData: 'C:\\Never' } }), folder);
    assert.deepEqual(readdirSync(folder), [], 'resolving creates nothing');
  });

  test('never falls back to another place', () => {
    assert.throws(() => resolveDataFolder({ env: {} }), refused('DATA_FOLDER_UNKNOWN'));
    assert.throws(() => resolveDataFolder({ argv: ['--data-dir='], env: { ProgramData: 'C:\\ProgramData' } }), refused('DATA_FOLDER_UNKNOWN'));
  });

  test('refuses network folders', () => {
    for (const folder of ['\\\\server\\share\\data', '//server/share/data', '\\\\?\\UNC\\server\\share']) {
      assert.throws(() => resolveDataFolder({ argv: [`--data-dir=${folder}`] }), refused('DATA_FOLDER_NETWORK'), folder);
    }
  });

  test('refuses folders with the name of a sync program (S-06, BK-09)', (t) => {
    const folder = temporary(t);
    for (const name of ['OneDrive', 'OneDrive - Sample Company', 'Google Drive', 'My Drive', 'Dropbox', 'Dropbox (Personal)', 'iCloudDrive']) {
      const inside = path.join(folder, name, 'Catering', 'data');
      assert.throws(() => resolveDataFolder({ argv: [`--data-dir=${inside}`] }), refused('DATA_FOLDER_SYNCED'), name);
      assert.equal(existsSync(inside), false);
    }
    for (const name of ['Boxes', 'Dropbox notes', 'Drive']) {
      assert.ok(resolveDataFolder({ argv: [`--data-dir=${path.join(folder, name)}`] }), name);
    }
  });

  test('refuses the OneDrive folder whatever its name is', (t) => {
    const folder = temporary(t);
    const argv = [`--data-dir=${path.join(folder, 'cloud', 'data')}`];
    assert.throws(() => resolveDataFolder({ argv, env: { OneDriveCommercial: path.join(folder, 'cloud') } }), refused('DATA_FOLDER_SYNCED'));
    assert.ok(resolveDataFolder({ argv, env: { OneDrive: path.join(folder, 'clo') } }), 'a similar beginning is not the same folder');
  });

  test('refuses a renamed sync folder by the files the sync program leaves in it', (t) => {
    const folder = temporary(t);
    mkdirSync(path.join(folder, '.tmp.drivedownload'));
    assert.throws(() => resolveDataFolder({ argv: [`--data-dir=${path.join(folder, 'data')}`] }), refused('DATA_FOLDER_SYNCED'));
  });

  test('looks through a junction that leads into a synced folder', (t) => {
    const folder = temporary(t);
    mkdirSync(path.join(folder, 'Dropbox'));
    symlinkSync(path.join(folder, 'Dropbox'), path.join(folder, 'innocent'), 'junction');
    assert.throws(() => resolveDataFolder({ argv: [`--data-dir=${path.join(folder, 'innocent', 'data')}`] }), refused('DATA_FOLDER_SYNCED'));
  });

  test('creates its folders and clears only temp', (t) => {
    const paths = pathsIn(path.join(temporary(t), 'data'));
    prepareFolders(paths);
    writeFileSync(path.join(paths.tempDir, 'left-over'), 'x');
    writeFileSync(path.join(paths.backupsDir, 'keep.lkbackup'), 'x');
    clearTemp(paths);
    assert.deepEqual(readdirSync(paths.tempDir), []);
    assert.deepEqual(readdirSync(paths.backupsDir), ['keep.lkbackup']);
    assert.deepEqual(readdirSync(paths.folder).sort(), ['backups', 'logs', 'temp']);
  });

  test('says so when the folder cannot be used', (t) => {
    const blocked = path.join(temporary(t), 'file');
    writeFileSync(blocked, 'a file where the folder should be');
    assert.throws(() => prepareFolders(pathsIn(blocked)), refused('DATA_FOLDER_UNUSABLE'));
  });
});
