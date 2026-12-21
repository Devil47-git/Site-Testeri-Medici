import { test } from 'node:test';
import assert from 'node:assert/strict';

const environmentKeys = [
  'APP_CONFIG_JSON',
  'APP_SESSION_SECRET',
  'GOOGLE_API_KEY',
  'GOOGLE_SHEETS_RANGE',
  'SUPABASE_URL',
  'SUPABASE_SECRET_KEY'
];
const previousEnvironment = Object.fromEntries(environmentKeys.map(key => [key, process.env[key]]));
const previousFetch = globalThis.fetch;
Object.assign(process.env, {
  APP_CONFIG_JSON: '',
  APP_SESSION_SECRET: 'test-session-secret',
  GOOGLE_API_KEY: 'test-google-key',
  GOOGLE_SHEETS_RANGE: 'LISTA DEPARTAMENT!A1:T400',
  SUPABASE_URL: 'https://storage.example.test',
  SUPABASE_SECRET_KEY: 'test-storage-key'
});

const rangesRead = [];
const requesterId = '123456789012345678';
const leader = Array(22).fill('');
leader[2] = 'M-004';
leader[3] = 'Mihail Parvu';
leader[20] = requesterId;
const headers = Array(22).fill('');
headers[20] = 'DISCORD ID';

function columnNumber(column) {
  return [...column].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 64, 0);
}

globalThis.fetch = async (input, options = {}) => {
  const url = String(input);
  if (url.includes('sheets.googleapis.com')) {
    const range = decodeURIComponent(new URL(url).pathname.split('/values/')[1]);
    rangesRead.push(range);
    if (range.startsWith('GRANTS!')) return new Response(JSON.stringify({ values: [['header']] }), { status: 200 });
    const endColumn = range.match(/:([A-Z]+)\d*$/)?.[1] || 'T';
    const width = columnNumber(endColumn);
    return new Response(JSON.stringify({ values: [headers.slice(0, width), leader.slice(0, width)] }), { status: 200 });
  }
  if (url.includes('storage.example.test')) {
    const { p_command, p_args = [] } = JSON.parse(options.body || '{}');
    const result = p_command === 'HMGET' ? p_args.slice(1).map(() => null) : [];
    return new Response(JSON.stringify(result), { status: 200 });
  }
  throw new Error(`Unexpected request: ${url}`);
};

const [{ default: directoryHandler }, { default: bugfixHandler }, { createAuthCookieValue }] = await Promise.all([
  import('../api/access/directory.js?range-regression'),
  import('../api/github/bugfix.js?range-regression'),
  import('../lib/auth-session.js')
]);

function response() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

function authHeaders() {
  return { cookie: `medici_auth=${encodeURIComponent(createAuthCookieValue(requesterId))}` };
}

test('member directory and leadership panel recognize Discord IDs in column U with a stale T range override', async () => {
  const directoryResponse = response();
  await directoryHandler({
    method: 'GET',
    query: { requesterId, view: 'members' },
    headers: authHeaders()
  }, directoryResponse);
  assert.equal(directoryResponse.statusCode, 200);
  assert.equal(directoryResponse.body.members[0].discordId, requesterId);

  const bugfixResponse = response();
  await bugfixHandler({
    method: 'GET',
    query: { requesterId },
    headers: authHeaders()
  }, bugfixResponse);
  assert.equal(bugfixResponse.statusCode, 200);
  assert.deepEqual(bugfixResponse.body.drafts, []);
  assert.ok(rangesRead.includes('LISTA DEPARTAMENT!A1:V400'));
  assert.ok(rangesRead.includes('LISTA DEPARTAMENT!A1:U400'));
});

test.after(() => {
  globalThis.fetch = previousFetch;
  for (const key of environmentKeys) {
    if (previousEnvironment[key] === undefined) delete process.env[key];
    else process.env[key] = previousEnvironment[key];
  }
});
