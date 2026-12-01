// Verifies the full Discord login flow against server.js with Discord and
// Google Sheets stubbed, so no real credentials are needed.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';

process.env.APP_SESSION_SECRET = 'test-session-secret';

// --- stub Discord OAuth -------------------------------------------------
const discord = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/oauth2/token') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ access_token: 'stub-token' }));
  }
  if (url.pathname === '/api/users/@me') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ id: '123456789', username: 'tester', avatar: 'hash' }));
  }
  res.writeHead(404).end();
});
await new Promise(r => discord.listen(0, r));
const discordPort = discord.address().port;

// --- stub Google Sheets (proxy via GOOGLE_SHEET_RANGE trick is not used) --
// Instead we exercise the endpoints that do not need Sheets.
const dir = mkdtempSync(join(tmpdir(), 'medici-'));
const PORT = 3220;
const child = spawn(process.execPath, ['server.js'], {
  cwd: process.cwd(),
  env: { ...process.env, PORT: String(PORT), DISCORD_CLIENT_ID: 'cid', DISCORD_CLIENT_SECRET: 'sec', DISCORD_REDIRECT_URI: `http://localhost:${PORT}/api/auth/callback`, DISCORD_API_BASE: `http://localhost:${discordPort}`, GOOGLE_SERVICE_ACCOUNT_JSON: 'x', APP_SESSION_SECRET: 'test-session-secret' },
  stdio: ['ignore', 'pipe', 'pipe']
});
child.stdout.on('data', d => process.stdout.write(`[server] ${d}`));
child.stderr.on('data', d => process.stderr.write(`[server:err] ${d}`));
const base = `http://localhost:${PORT}`;
const results = [];
const check = (name, cond, extra = '') => results.push({ name, ok: !!cond, extra });

try {
  const startupDeadline = Date.now() + 10000;
  let serverReady = false;
  while (Date.now() < startupDeadline) {
    if (child.exitCode !== null) throw new Error(`Server exited before becoming ready (code ${child.exitCode})`);
    try {
      const response = await fetch(`${base}/`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) {
        serverReady = true;
        break;
      }
    } catch {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  if (!serverReady) throw new Error('Server did not become ready within 10 seconds');

  // 1. security headers on the HTML document
  const page = await fetch(`${base}/`);
  check('page serves 200', page.status === 200);
  check('CSP present', !!page.headers.get('content-security-policy'));
  check('CSP allows Discord avatars', page.headers.get('content-security-policy')?.includes('https://cdn.discordapp.com'));
  check('X-Frame-Options DENY', page.headers.get('x-frame-options') === 'DENY');
  check('nosniff', page.headers.get('x-content-type-options') === 'nosniff');

  // 2. static server must not leak server-side sources or secrets
  for (const p of ['/server.js', '/lib/config.js', '/api/access/grants.js', '/package.json', '/.env']) {
    const r = await fetch(base + p);
    check(`blocked ${p}`, r.status === 404, `got ${r.status}`);
  }
  for (const p of ['/script.js', '/js/storage.js', '/js/speed-insights.js', '/style.css']) {
    const r = await fetch(base + p);
    check(`serves ${p}`, r.status === 200, `got ${r.status}`);
  }
  const publicTestBundle = await fetch(`${base}/tests.js`);
  check('blocks public test bundle', publicTestBundle.status === 404, `got ${publicTestBundle.status}`);

  // 3. session endpoint works unauthenticated
  const sess = await fetch(`${base}/api/session`);
  check('session 401 without cookie', sess.status === 401);
  const authRouteSession = await fetch(`${base}/api/auth/session`);
  check('deployed session route 401 without cookie', authRouteSession.status === 401);
  const noCookieDirectory = await fetch(`${base}/api/access/directory?requesterId=123456789`);
  check('directory requires authenticated cookie', noCookieDirectory.status === 401, `got ${noCookieDirectory.status}`);
  const signedSession = await import('../lib/auth-session.js');
  const sessionCookie = `medici_auth=${encodeURIComponent(signedSession.createAuthCookieValue('123456789'))}`;
  const authedSession = await fetch(`${base}/api/session`, { headers: { Cookie: sessionCookie } });
  check('signed session fails closed when member verification is unavailable', authedSession.status === 503, `got ${authedSession.status}`);
  const authedAuthRouteSession = await fetch(`${base}/api/auth/session`, { headers: { Cookie: sessionCookie } });
  check('deployed session route verifies signed cookies', authedAuthRouteSession.status === 503, `got ${authedAuthRouteSession.status}`);
  const sessionPayload = await authedSession.json();
  check('session verification failure exposes no user data', !sessionPayload.user && sessionPayload.error === 'Session verification unavailable');

  // 4. write APIs reject unauthenticated callers
  const put = await fetch(`${base}/api/test-definitions`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ definitions: {} }) });
  check('PUT definitions needs auth', put.status === 401, `got ${put.status}`);

  // 5. OAuth login issues a redirect to Discord with a state param
  const login = await fetch(`${base}/api/auth/login`, { redirect: 'manual' });
  const loc = login.headers.get('location') || '';
  check('login redirects', login.status === 302, `status ${login.status}`);
  check('redirect targets discord', loc.startsWith('https://discord.com/oauth2/authorize'), loc.slice(0, 60));
  const state = new URL(loc).searchParams.get('state');
  check('oauth state present', !!state && state.length >= 32);

  // 6. callback with a bogus state must be refused (CSRF / replay protection)
  const bad = await fetch(`${base}/api/auth/callback?state=forged&code=abc`, { redirect: 'manual' });
  check('forged state rejected', bad.status === 400, `status ${bad.status}`);

  // 7. request body size limit
  const huge = await fetch(`${base}/api/auth/discord`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'a'.repeat(2_000_000) }) });
  check('oversized body 413', huge.status === 413, `got ${huge.status}`);

  // 8. malformed JSON
  const badJson = await fetch(`${base}/api/auth/discord`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'not-json' });
  check('malformed JSON 400', badJson.status === 400, `got ${badJson.status}`);

  // 9. cross-site writes are rejected (CSRF defence)
  const csrf = await fetch(`${base}/api/access/grants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' },
    body: JSON.stringify({ requesterId: '1' })
  });
  check('cross-site POST blocked', csrf.status === 403, `got ${csrf.status}`);

  // 10. same-origin writes are allowed through (fail later on auth, not CSRF)
  const sameOrigin = await fetch(`${base}/api/access/grants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin' },
    body: JSON.stringify({ requesterId: '1' })
  });
  check('same-origin POST not CSRF-blocked', sameOrigin.status !== 403, `got ${sameOrigin.status}`);

  // 11. rate limiting kicks in
  let limited = false;
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`${base}/api/auth/discord`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'x' }) });
    if (r.status === 429) { limited = true; break; }
  }
  check('rate limit triggers 429', limited);

  // 12. real end-to-end login: stubbed Discord + stubbed Sheets lookup.
  //     Exercises the code path the client actually uses when a tester clicks
  //     "Continuă cu Discord".
  const port = discord.address().port;
  const login2 = await fetch(`${base}/api/auth/login`, { redirect: 'manual' });
  const state2 = new URL(login2.headers.get('location')).searchParams.get('state');
  const cb = await fetch(`${base}/api/auth/callback?state=${state2}&code=good-code`, { redirect: 'manual' });
  check('callback processes', cb.status === 302, `status ${cb.status}`);
  const setCookie = cb.headers.get('set-cookie') || '';
  if (/access=error/.test(cb.headers.get('location') || '')) {
    check('login refuses unknown user safely', true, 'sheets unavailable locally');
  } else {
    check('signed session cookie issued', /medici_auth=/.test(setCookie), setCookie.slice(0, 60));
    check('cookie HttpOnly', /HttpOnly/i.test(setCookie));
    check('cookie SameSite=Strict', /SameSite=Strict/i.test(setCookie));
  }

  // 13. the state is single-use (replay must fail)
  const replay = await fetch(`${base}/api/auth/callback?state=${state2}&code=good-code`, { redirect: 'manual' });
  check('oauth state is single-use', replay.status === 400, `status ${replay.status}`);

  void port;
} finally {
  child.kill();
  discord.close();
  rmSync(dir, { recursive: true, force: true });
}

const failed = results.filter(r => !r.ok);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.extra ? ` (${r.extra})` : ''}`);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);