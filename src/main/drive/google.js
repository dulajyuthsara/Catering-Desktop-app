import { readFileSync } from 'node:fs';
import { z } from 'zod';

const SIGN_IN = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const REVOKE = 'https://oauth2.googleapis.com/revoke';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

/** Only the files this program makes. It cannot see or change anything else in the Drive. */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const FOLDER_NAME = 'Lakshitha Catering backups';
/** Marks our folder, so it is found again on a new computer or after it was renamed. */
const FOLDER_MARK = { key: 'lakshithaCatering', value: 'backups' };
const FILE_FIELDS = 'id,name,size,sha256Checksum,md5Checksum';

const ASK_MS = 30_000;
const UPLOAD_MS = 10 * 60_000;

/** A reason from `problems.js`. The answer of Google is never shown or logged, because it can hold a key. */
export class DriveError extends Error {
  constructor(code, reason = '') {
    super(reason ? `${code}: ${reason}` : code);
    this.name = 'DriveError';
    this.code = code;
    this.reason = reason;
  }
}

const clientFile = z.object({ installed: z.object({ client_id: z.string().min(1), client_secret: z.string().min(1) }) });

/**
 * The file that Google Cloud gives for a "Desktop app", under the name `google-oauth.json`. It names
 * this program to Google and opens no Drive. Null when this copy of the program has none.
 */
export function readGoogleClient(file) {
  try {
    const { installed } = clientFile.parse(JSON.parse(readFileSync(file, 'utf8')));
    return { id: installed.client_id, secret: installed.client_secret };
  } catch {
    return null;
  }
}

const refusal = z.object({
  error: z.union([z.string(), z.object({ errors: z.array(z.object({ reason: z.string() })).optional(), status: z.string().optional() })]),
});

async function reasonOf(response) {
  try {
    const { error } = refusal.parse(await response.json());
    return typeof error === 'string' ? error : error.errors?.[0]?.reason ?? error.status ?? '';
  } catch {
    return '';
  }
}

function codeFor(status, reason) {
  if (reason === 'invalid_grant') return 'RECONNECT';
  if (reason === 'storageQuotaExceeded') return 'DRIVE_FULL';
  if (status === 429 || status >= 500 || /rateLimitExceeded/i.test(reason)) return 'DRIVE_BUSY';
  return 'DRIVE_REFUSED';
}

/** The few questions this program asks Google. `fetch` is passed in, so the tests answer instead. */
export function createGoogle({ fetch, client }) {
  async function ask(url, { signal, limitMs = ASK_MS, ...options } = {}) {
    const limit = AbortSignal.timeout(limitMs);
    let response;
    try {
      response = await fetch(String(url), {
        ...options, credentials: 'omit', redirect: 'error', signal: signal ? AbortSignal.any([signal, limit]) : limit,
      });
    } catch (error) {
      throw new DriveError('OFFLINE', error.name);
    }
    if (response.ok) return response;
    const reason = await reasonOf(response);
    throw new DriveError(codeFor(response.status, reason), `${response.status} ${reason}`.trim());
  }

  async function read(shape, response) {
    let body;
    try {
      body = await response.json();
    } catch (error) {
      throw new DriveError('OFFLINE', error.name); // the connection ended in the middle of the answer
    }
    const answer = shape.safeParse(body);
    if (!answer.success) throw new DriveError('DRIVE_REFUSED', 'unexpected answer');
    return answer.data;
  }

  const form = (values) => ({ method: 'POST', body: new URLSearchParams(values).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  const withKey = (key, options = {}) => ({ ...options, headers: { ...options.headers, Authorization: `Bearer ${key}` } });
  const json = (method, value) => ({ method, body: JSON.stringify(value), headers: { 'Content-Type': 'application/json; charset=UTF-8' } });

  function address(base, values) {
    const url = new URL(base);
    for (const [name, value] of Object.entries(values)) if (value !== undefined) url.searchParams.set(name, value);
    return url;
  }

  const tokens = z.object({ access_token: z.string(), expires_in: z.number(), refresh_token: z.string().optional(), scope: z.string().default('') });
  const driveFile = z.object({
    id: z.string(), name: z.string(), size: z.coerce.number().optional(), sha256Checksum: z.string().optional(), md5Checksum: z.string().optional(),
  });

  return {
    /** `email` only fills in the account at Google. Google decides who signs in. */
    signInAddress: ({ email, redirectUri, state, challenge }) => String(address(SIGN_IN, {
      client_id: client.id, redirect_uri: redirectUri, response_type: 'code', scope: SCOPE, state,
      code_challenge: challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent', login_hint: email,
    })),

    async exchange({ code, verifier, redirectUri, signal }) {
      const answer = await read(tokens, await ask(TOKEN, {
        ...form({ client_id: client.id, client_secret: client.secret, code, code_verifier: verifier, redirect_uri: redirectUri, grant_type: 'authorization_code' }), signal,
      }));
      if (!answer.refresh_token || !answer.scope.split(' ').includes(SCOPE)) throw new DriveError('DRIVE_REFUSED', 'no lasting permission');
      return { accessKey: answer.access_token, expiresIn: answer.expires_in, refreshKey: answer.refresh_token };
    },

    async refresh(refreshKey, signal) {
      const answer = await read(tokens, await ask(TOKEN, {
        ...form({ client_id: client.id, client_secret: client.secret, refresh_token: refreshKey, grant_type: 'refresh_token' }), signal,
      }));
      return { accessKey: answer.access_token, expiresIn: answer.expires_in };
    },

    revoke: (refreshKey) => ask(REVOKE, form({ token: refreshKey })),

    async account(key, signal) {
      const shape = z.object({ user: z.object({ emailAddress: z.string() }) });
      return (await read(shape, await ask(address(`${API}/about`, { fields: 'user(emailAddress)' }), withKey(key, { signal })))).user.emailAddress;
    },

    /** The oldest one, if two computers ever made one each. A folder in the bin does not count. */
    async findFolder(key, signal) {
      const shape = z.object({ files: z.array(z.object({ id: z.string() })) });
      const q = `mimeType = '${FOLDER_TYPE}' and trashed = false and appProperties has { key='${FOLDER_MARK.key}' and value='${FOLDER_MARK.value}' }`;
      const { files } = await read(shape, await ask(address(`${API}/files`, { q, orderBy: 'createdTime', fields: 'files(id)' }), withKey(key, { signal })));
      return files[0]?.id ?? null;
    },

    async createFolder(key, signal) {
      const about = { name: FOLDER_NAME, mimeType: FOLDER_TYPE, appProperties: { [FOLDER_MARK.key]: FOLDER_MARK.value } };
      return (await read(z.object({ id: z.string() }), await ask(address(`${API}/files`, { fields: 'id' }), withKey(key, { ...json('POST', about), signal })))).id;
    },

    async list(key, folderId, signal) {
      const shape = z.object({ files: z.array(driveFile), nextPageToken: z.string().optional() });
      const files = [];
      let pageToken;
      do {
        const page = await read(shape, await ask(address(`${API}/files`, {
          q: `'${folderId}' in parents and trashed = false`, pageSize: '1000', fields: `nextPageToken,files(${FILE_FIELDS})`, pageToken,
        }), withKey(key, { signal })));
        files.push(...page.files);
        pageToken = page.nextPageToken;
      } while (pageToken);
      return files;
    },

    /** Two steps, as Google asks for files of any size. Nothing appears in the Drive until all bytes are there. */
    async upload(key, { folderId, name, bytes, signal }) {
      const start = await ask(address(UPLOAD, { uploadType: 'resumable', fields: FILE_FIELDS }), withKey(key, {
        ...json('POST', { name, parents: [folderId], mimeType: 'application/zip' }), signal,
      }));
      const target = start.headers.get('location');
      if (!target || new URL(target).origin !== new URL(UPLOAD).origin) throw new DriveError('DRIVE_REFUSED', 'no upload address');
      return read(driveFile, await ask(target, withKey(key, {
        method: 'PUT', body: bytes, headers: { 'Content-Type': 'application/zip' }, limitMs: UPLOAD_MS, signal,
      })));
    },

    /** Into the bin of the Drive, where Google keeps it for 30 days. Never deleted for good from here. */
    moveToBin: (key, fileId, signal) => ask(address(`${API}/files/${encodeURIComponent(fileId)}`, { fields: 'id' }), withKey(key, { ...json('PATCH', { trashed: true }), signal })),
  };
}
