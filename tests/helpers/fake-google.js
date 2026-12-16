import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

const CLIENT = { id: 'test-client.apps.example', secret: 'test-client-secret' };
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const json = (status, value, headers = {}) => ({ status, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(value) });
const apiError = (status, reason) => json(status, { error: { code: status, message: reason, errors: [{ reason }] } });
const sum = (kind, bytes) => createHash(kind).update(bytes).digest('hex');

/**
 * A stand-in for Google's sign-in and Drive, as their documentation describes them. It refuses what Google
 * refuses: a wrong PKCE proof, another return address, an ended permission, a full Drive. Invented accounts only.
 */
export function createFakeGoogle({ account = 'office.test@gmail.com' } = {}) {
  const codes = new Map();
  const permissions = new Set();
  const keys = new Map();
  const uploads = new Map();
  const files = [];
  const google = {
    account, client: CLIENT, files, permissions, requests: [],
    /** null, 'offline', 'full', 'corrupt' (stores other bytes) or 'hang' (never answers an upload) */
    trouble: null,

    backups: () => files.filter((file) => !file.trashed && file.bytes),
    folders: () => files.filter((file) => !file.trashed && !file.bytes),

    /** What the person does in the browser. Returns the answer of the program's own page. */
    async visit(address, { allow = true, state, extra } = {}) {
      const url = new URL(address);
      const given = (name) => url.searchParams.get(name);
      assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
      assert.equal(given('client_id'), CLIENT.id);
      assert.equal(given('scope'), SCOPE, 'only the files this program makes');
      assert.deepEqual([given('response_type'), given('code_challenge_method'), given('access_type')], ['code', 'S256', 'offline']);
      const back = new URL(given('redirect_uri'));
      assert.equal(back.hostname, '127.0.0.1');
      const code = randomBytes(12).toString('hex');
      codes.set(code, { challenge: given('code_challenge'), redirectUri: given('redirect_uri') });
      for (const [name, value] of Object.entries({ state: state ?? given('state'), ...(allow ? { code } : { error: 'access_denied' }), ...extra })) back.searchParams.set(name, value);
      const response = await fetch(back);
      return { status: response.status, text: await response.text(), loginHint: given('login_hint') };
    },

    endPermissions: () => { permissions.clear(); keys.clear(); },

    /** The same shape as `fetch`. */
    fetch: async (url, { method = 'GET', headers = {}, body, signal } = {}) => {
      signal?.throwIfAborted();
      if (google.trouble === 'offline') throw new TypeError('net::ERR_INTERNET_DISCONNECTED');
      if (google.trouble === 'hang' && method === 'PUT') {
        await new Promise((_resolve, reject) => { signal.addEventListener('abort', () => reject(signal.reason), { once: true }); });
      }
      const answer = google.answer({ url, method, headers: Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value])), body: Buffer.from(body ?? '') });
      return new Response(answer.body, { status: answer.status, headers: answer.headers });
    },

    answer({ url: address, method, headers, body }) {
      const url = new URL(address);
      google.requests.push(`${method} ${url.origin}${url.pathname}`);
      if (url.origin === 'https://oauth2.googleapis.com') return answerSignIn(url, new URLSearchParams(body.toString()));
      assert.equal(url.origin, 'https://www.googleapis.com');
      if (!keys.has(headers.authorization?.replace('Bearer ', ''))) return apiError(401, 'authError');
      if (url.pathname.startsWith('/upload/')) return answerUpload(url, method, body);
      return answerDrive(url, method, body);
    },
  };

  function answerSignIn(url, form) {
    if (url.pathname === '/revoke') {
      return permissions.delete(form.get('token')) ? json(200, {}) : json(400, { error: 'invalid_token' });
    }
    if (form.get('client_id') !== CLIENT.id || form.get('client_secret') !== CLIENT.secret) return json(401, { error: 'invalid_client' });
    const access = randomBytes(12).toString('hex');
    if (form.get('grant_type') === 'refresh_token') {
      if (!permissions.has(form.get('refresh_token'))) return json(400, { error: 'invalid_grant' });
      keys.set(access, true);
      return json(200, { access_token: access, expires_in: 3599, scope: SCOPE, token_type: 'Bearer' });
    }
    const asked = codes.get(form.get('code'));
    codes.delete(form.get('code'));
    const proof = createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url');
    if (!asked || asked.challenge !== proof || asked.redirectUri !== form.get('redirect_uri')) return json(400, { error: 'invalid_grant' });
    const refresh = `refresh-${randomBytes(12).toString('hex')}`;
    permissions.add(refresh);
    keys.set(access, true);
    return json(200, { access_token: access, expires_in: 3599, refresh_token: refresh, scope: SCOPE, token_type: 'Bearer' });
  }

  const describe = ({ id, name, bytes }) => ({ id, name, ...(bytes ? { size: String(bytes.length), sha256Checksum: sum('sha256', bytes), md5Checksum: sum('md5', bytes) } : {}) });

  function answerUpload(url, method, body) {
    if (method === 'POST') {
      if (google.trouble === 'full') return apiError(403, 'storageQuotaExceeded');
      const session = randomBytes(8).toString('hex');
      uploads.set(session, JSON.parse(body.toString()));
      return json(200, {}, { Location: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=${session}` });
    }
    const about = uploads.get(url.searchParams.get('upload_id'));
    if (!about) return apiError(404, 'notFound');
    const file = { id: randomBytes(8).toString('hex'), ...about, bytes: google.trouble === 'corrupt' ? body.subarray(1) : body, trashed: false };
    files.push(file);
    return json(200, describe(file));
  }

  function answerDrive(url, method, body) {
    if (url.pathname === '/drive/v3/about') return json(200, { user: { emailAddress: google.account } });
    if (method === 'PATCH') {
      const file = files.find(({ id }) => id === url.pathname.split('/').at(-1));
      Object.assign(file, JSON.parse(body.toString()));
      return json(200, { id: file.id });
    }
    if (method === 'POST') {
      const folder = { id: randomBytes(8).toString('hex'), trashed: false, ...JSON.parse(body.toString()) };
      files.push(folder);
      return json(200, { id: folder.id });
    }
    const q = url.searchParams.get('q');
    const parent = /^'([^']+)' in parents and trashed = false$/.exec(q)?.[1];
    if (parent) return json(200, { files: files.filter((file) => !file.trashed && file.parents?.includes(parent)).map(describe) });
    const mark = /^mimeType = '([^']+)' and trashed = false and appProperties has \{ key='([^']+)' and value='([^']+)' \}$/.exec(q);
    assert.ok(mark, `unknown question: ${q}`);
    return json(200, { files: files.filter((file) => !file.trashed && file.mimeType === mark[1] && file.appProperties?.[mark[2]] === mark[3]).map(({ id }) => ({ id })) });
  }

  return google;
}
