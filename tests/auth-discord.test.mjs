import { test } from 'node:test';
import assert from 'node:assert/strict';

const environmentKeys = [
  'APP_CONFIG_JSON',
  'APP_SESSION_SECRET',
  'DISCORD_CLIENT_ID',
  'DISCORD_CLIENT_SECRET',
  'DISCORD_REDIRECT_URI',
  'GOOGLE_API_KEY',
  'GOOGLE_SHEETS_RANGE',
  'SUPABASE_URL',
  'SUPABASE_SECRET_KEY'
];
const previousEnvironment = Object.fromEntries(environmentKeys.map(key => [key, process.env[key]]));
const previousFetch = globalThis.fetch;
const previousConsoleError = console.error;

Object.assign(process.env, {
  APP_CONFIG_JSON: '',
  APP_SESSION_SECRET: 'test-session-secret',
  DISCORD_CLIENT_ID: 'test-client-id',
  DISCORD_CLIENT_SECRET: 'test-client-secret',
  DISCORD_REDIRECT_URI: 'https://site.example.test/api/auth/discord',
  GOOGLE_API_KEY: 'test-google-key',
  GOOGLE_SHEETS_RANGE: 'LISTA DEPARTAMENT!A1:T400',
  SUPABASE_URL: 'https://storage.example.test',
  SUPABASE_SECRET_KEY: 'test-storage-key'
});

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

let requestedSheetRange = '';
globalThis.fetch = async (input, options = {}) => {
  const url = String(input);
  if (url.endsWith('/oauth2/token')) return jsonResponse({ access_token: 'test-access-token' });
  if (url.endsWith('/api/users/@me')) return jsonResponse({ id: '123456789012345678', username: 'test-user' });
  if (url.includes('sheets.googleapis.com') && url.includes('GRANTS')) return jsonResponse({ values: [['discordId']] });
  if (url.includes('sheets.googleapis.com')) {
    requestedSheetRange = decodeURIComponent(new URL(url).pathname.split('/values/')[1]);
    const member = Array(21).fill('');
    member[2] = '101';
    member[3] = 'Test User';
    member[4] = 'Medic Rezident';
    member[20] = '123456789012345678';
    return jsonResponse({ values: [['header'], member] });
  }
  if (url.includes('storage.example.test')) {
    const command = JSON.parse(options.body || '{}').p_command;
    if (command === 'HGETALL') return jsonResponse({ message: 'storage unavailable' }, 503);
    if (command === 'HSET') return new Promise(() => {});
  }
  throw new Error(`Unexpected authentication request: ${url}`);
};

console.error = () => {};
const [{ default: handler }, { createOAuthStateCookieValue }] = await Promise.all([
  import('../api/auth/discord.js?test=optional-storage-failure'),
  import('../lib/auth-session.js')
]);

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('Discord login succeeds when optional function storage is unavailable', async () => {
  const state = 'valid-test-state';
  const response = createResponse();
  const cookie = `medici_oauth_state=${encodeURIComponent(createOAuthStateCookieValue(state))}`;
  await handler({
    method: 'POST',
    body: { code: 'test-auth-code', state },
    headers: { cookie }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.user.callsign, '101');
  assert.equal(requestedSheetRange, 'LISTA DEPARTAMENT!A1:V400');
  assert.match(response.headers['Set-Cookie'], /medici_auth=/);
});

test.after(() => {
  globalThis.fetch = previousFetch;
  console.error = previousConsoleError;
  for (const key of environmentKeys) {
    if (previousEnvironment[key] === undefined) delete process.env[key];
    else process.env[key] = previousEnvironment[key];
  }
});
