import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { AppError } from '../domain/errors.js';

const page = (text) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Lakshitha Catering</title>
<body style="font-family:'Segoe UI',sans-serif;margin:15vh auto;max-width:32rem;text-align:center"><h1>Lakshitha Catering</h1><p>${text}</p></body></html>`;

/**
 * Sign-in in the normal browser, as Google requires of desktop programs (RFC 8252, PKCE). The person
 * types the password at Google, never here. Google sends the browser back to an address that exists
 * only on this computer and only until the answer came. `state` proves that the answer belongs to
 * this question, and the verifier makes a stolen answer useless.
 */
export async function askPermission({ addressFor, openBrowser, signal, limitMs }) {
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');

  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const host = `127.0.0.1:${server.address().port}`;
  const redirectUri = `http://${host}`;

  let timer;
  let stopListening = () => {};
  try {
    const answer = new Promise((resolve, reject) => {
      const cancelled = () => reject(new AppError('CANCELLED', 'Connecting was cancelled.'));
      if (signal.aborted) cancelled();
      signal.addEventListener('abort', cancelled, { once: true });
      stopListening = () => signal.removeEventListener('abort', cancelled);
      timer = setTimeout(() => reject(new AppError('DRIVE_NO_ANSWER',
        'Google did not answer in time, so nothing was connected. Press Connect again and finish the steps in the browser.')), limitMs);
      server.on('request', (request, response) => {
        const url = URL.parse(request.url, redirectUri); // null for nonsense, which another program on this computer may send
        const finish = (status, text) => response.writeHead(status, {
          'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'Cache-Control': 'no-store', Connection: 'close',
        }).end(page(text));
        if (request.method !== 'GET' || request.headers.host !== host || url?.pathname !== '/' || url.searchParams.get('state') !== state) {
          finish(404, 'There is nothing here.');
          return;
        }
        const code = url.searchParams.get('code');
        finish(200, code ? 'Google has answered. You can close this page and go back to the program.' : 'Permission was not given. You can close this page and go back to the program.');
        if (code) resolve(code);
        else reject(new AppError('DRIVE_NOT_ALLOWED', 'Permission was not given at Google, so nothing was connected. Press Connect again and choose Allow or Continue.'));
      });
    });
    answer.catch(() => {}); // also when opening the browser fails first
    await openBrowser(addressFor({ redirectUri, state, challenge }));
    return { code: await answer, verifier, redirectUri };
  } finally {
    clearTimeout(timer);
    stopListening();
    server.close();
  }
}
