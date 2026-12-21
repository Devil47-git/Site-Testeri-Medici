import { test } from 'node:test';
import assert from 'node:assert/strict';

const previousEnvironment = {
  apiKey: process.env.GOOGLE_API_KEY,
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseKey: process.env.SUPABASE_SECRET_KEY,
  sessionSecret: process.env.APP_SESSION_SECRET
};
process.env.GOOGLE_API_KEY = 'test-key';
process.env.SUPABASE_URL = 'https://project.supabase.co';
process.env.SUPABASE_SECRET_KEY = 'test-secret';
process.env.APP_SESSION_SECRET = 'test-session-secret';

const originalFetch = globalThis.fetch;
let storedConfig = null;
globalThis.fetch = async (url, options = {}) => {
  if (String(url).startsWith('https://sheets.googleapis.com/')) {
    return new Response(JSON.stringify({ values: departmentRows() }), { status: 200 });
  }
  const { p_command: command, p_args: args = [] } = JSON.parse(options.body || '{}');
  if (command === 'HGETALL') return new Response(JSON.stringify([]), { status: 200 });
  if (command === 'GET') return new Response(JSON.stringify(storedConfig), { status: 200 });
  if (command === 'SET') {
    storedConfig = JSON.parse(args[1]);
    return new Response(JSON.stringify('OK'), { status: 200 });
  }
  return new Response(JSON.stringify(null), { status: 200 });
};

const { default: handler } = await import('../api/report-config.js');
const { createAuthCookieValue } = await import('../lib/auth-session.js');

function departmentRows() {
  const leader = Array(21).fill('');
  leader[2] = '001';
  leader[3] = 'Director';
  leader[20] = 'leader-id';
  const member = Array(21).fill('');
  member[2] = '105';
  member[3] = 'Medic';
  member[20] = 'member-id';
  return [['header'], leader, member];
}

function response() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

function requestHeaders(discordId) {
  return {
    cookie: `medici_auth=${encodeURIComponent(createAuthCookieValue(discordId))}`,
    'sec-fetch-site': 'same-origin'
  };
}

const config = {
  interventions: [
    { id: '1.01', cat: 1, name: 'Consultație editată', t: 'Text simplu', reportText: '', enabled: true },
    { id: '1.12', cat: 1, name: 'Intervenție nouă', t: 'Text nou', reportText: '', enabled: true }
  ],
  texts: {
    brandTitle: 'ECLIPSE MEDICAL',
    brandSubtitle: 'GHID & RAPOARTE SPITAL',
    pageTitle: 'Raport de intervenție',
    footerDepartment: 'Departamentul Medical Eclipse Tower',
    footerNote: 'Datele raportului'
  }
};

test('report configuration requires an authenticated department member', async () => {
  const anonymous = response();
  await handler({ method: 'GET', headers: {}, query: {} }, anonymous);
  assert.equal(anonymous.statusCode, 401);

  const member = response();
  await handler({ method: 'GET', headers: requestHeaders('member-id'), query: {} }, member);
  assert.equal(member.statusCode, 200);
  assert.equal(member.body.canEdit, false);
  assert.equal(member.body.config, null);
});

test('only leadership can save shared report interventions and text', async () => {
  const denied = response();
  await handler({ method: 'PUT', headers: requestHeaders('member-id'), body: { config } }, denied);
  assert.equal(denied.statusCode, 403);

  const saved = response();
  await handler({ method: 'PUT', headers: requestHeaders('leader-id'), body: { config } }, saved);
  assert.equal(saved.statusCode, 200);
  assert.equal(saved.body.success, true);
  assert.equal(storedConfig.interventions[1].id, '1.12');

  const loaded = response();
  await handler({ method: 'GET', headers: requestHeaders('member-id'), query: {} }, loaded);
  assert.equal(loaded.statusCode, 200);
  assert.equal(loaded.body.config.interventions[0].name, 'Consultație editată');
});

test('report config rejects duplicate codes and mismatched categories', async () => {
  const invalid = {
    ...config,
    interventions: [
      ...config.interventions,
      { ...config.interventions[0] }
    ]
  };
  const duplicate = response();
  await handler({ method: 'PUT', headers: requestHeaders('leader-id'), body: { config: invalid } }, duplicate);
  assert.equal(duplicate.statusCode, 400);

  const mismatched = response();
  await handler({
    method: 'PUT',
    headers: requestHeaders('leader-id'),
    body: { config: { ...config, interventions: [{ ...config.interventions[0], cat: 2 }] } }
  }, mismatched);
  assert.equal(mismatched.statusCode, 400);
});

test('report config rejects cross-origin writes', async () => {
  const result = response();
  await handler({
    method: 'PUT',
    headers: { ...requestHeaders('leader-id'), 'sec-fetch-site': 'cross-site' },
    body: { config }
  }, result);
  assert.equal(result.statusCode, 403);
});

test.after(() => {
  globalThis.fetch = originalFetch;
  for (const [key, value] of Object.entries({
    GOOGLE_API_KEY: previousEnvironment.apiKey,
    SUPABASE_URL: previousEnvironment.supabaseUrl,
    SUPABASE_SECRET_KEY: previousEnvironment.supabaseKey,
    APP_SESSION_SECRET: previousEnvironment.sessionSecret
  })) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});
