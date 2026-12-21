import { test } from 'node:test';
import assert from 'node:assert/strict';

const previousEnvironment = {
  apiKey: process.env.GOOGLE_API_KEY,
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseKey: process.env.SUPABASE_SECRET_KEY
};
process.env.GOOGLE_API_KEY = 'test-key';
process.env.SUPABASE_URL = 'https://project.supabase.co';
process.env.SUPABASE_SECRET_KEY = 'test-secret';
process.env.APP_SESSION_SECRET = 'test-session-secret';
const importedFetch = globalThis.fetch;
const redisWrites = [];
let redisReadFailure = false;
globalThis.fetch = async (url, options = {}) => {
  if (redisReadFailure) throw new Error('Redis unavailable');
  const payload = JSON.parse(options.body);
  redisWrites.push([payload.p_command, ...(payload.p_args || [])]);
  return new Response(JSON.stringify(1), { status: 200 });
};
const { default: handler, sanitizeGuideSection } = await import('../api/guide.js');
const { createAuthCookieValue } = await import('../lib/auth-session.js');
globalThis.fetch = importedFetch;

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    send(body) { this.body = body; return this; }
  };
}

function departmentRows() {
  const leader = Array(21).fill('');
  leader[2] = '001';
  leader[3] = 'Director';
  leader[20] = 'leader-id';
  const member = Array(21).fill('');
  member[2] = '105';
  member[3] = 'Medic';
  member[20] = 'member-id';
  const outsider = Array(21).fill('');
  outsider[2] = '651';
  outsider[3] = 'Outsider';
  outsider[20] = 'outsider-id';
  return [['header'], leader, member, outsider];
}
function authHeaders(discordId) {
  return {
    cookie: `medici_auth=${encodeURIComponent(createAuthCookieValue(discordId))}`,
    'sec-fetch-site': 'same-origin'
  };
}

test('guide editor strips scripts, event handlers, unsafe URLs, and dangerous inline CSS', () => {
  const sanitized = sanitizeGuideSection('<button class="jaf-btn" data-jaf="uniforme">Tab</button><img src="/assets/guide/photo.png" onerror="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)">link</a><p style="color:#fff;background:url(https://evil.test/x)">safe</p>');
  assert.match(sanitized, /data-jaf="uniforme"/);
  assert.match(sanitized, /src="\/assets\/guide\/photo\.png"/);
  assert.doesNotMatch(sanitized, /script|onerror|javascript:|url\(/i);
  assert.match(sanitized, /color:#fff/i);
});

test('guide API requires a department membership session before serving the guide', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => String(url).startsWith('https://sheets.googleapis.com/')
    ? new Response(JSON.stringify({ values: departmentRows() }), { status: 200 })
    : new Response(JSON.stringify([]), { status: 200 });
  try {
    const anonymous = createResponse();
    await handler({ method: 'GET', headers: {}, query: {} }, anonymous);
    assert.equal(anonymous.statusCode, 401);

    const outsider = createResponse();
    await handler({ method: 'GET', headers: authHeaders('outsider-id'), query: {} }, outsider);
    assert.equal(outsider.statusCode, 403);

    const member = createResponse();
    await handler({ method: 'GET', headers: authHeaders('member-id'), query: {} }, member);
    assert.equal(member.statusCode, 200);
    assert.match(member.body, /src="\/assets\/guide\/jaf%20poze\/POV%20PACIFIC%20COMPLET\.jpg"/);
    assert.doesNotMatch(member.body, /src="jaf poze\//);
    const repartitionSection = member.body.split('id="repartizare-zone" class="section">')[1]?.split('<div id="ghid-jaf" class="section">')[0] || '';
    assert.match(repartitionSection, /alt="Harta de repartizare a zonelor medicale"/);
    assert.doesNotMatch(repartitionSection, /rpLoginContainer|rpDashboard|rpLoginDiscord|rpZonesGrid|rpAdminPanel|rpMapModal/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('guide API reports a missing Google Sheets key as unavailable configuration', async () => {
  const originalApiKey = process.env.GOOGLE_API_KEY;
  delete process.env.GOOGLE_API_KEY;
  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: authHeaders('member-id'), query: {} }, response);
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.error, 'Lista membrilor nu este configurată pe server.');
  } finally {
    if (originalApiKey === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = originalApiKey;
  }
});

test('guide API reports Google Sheets network failures as an upstream error', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('upstream unavailable'); };
  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: authHeaders('member-id'), query: {} }, response);
    assert.equal(response.statusCode, 502);
    assert.equal(response.body.error, 'Lista membrilor nu a putut fi accesată momentan.');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Certificat Prim Ajutor content is returned only to leadership', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => String(url).startsWith('https://sheets.googleapis.com/')
    ? new Response(JSON.stringify({ values: departmentRows() }), { status: 200 })
    : new Response(JSON.stringify([]), { status: 200 });
  try {
    const member = createResponse();
    await handler({ method: 'GET', headers: authHeaders('member-id'), query: { section: 'certifica-trusa' } }, member);
    assert.equal(member.statusCode, 403);

    const leader = createResponse();
    await handler({ method: 'GET', headers: authHeaders('leader-id'), query: { section: 'certifica-trusa' } }, leader);
    assert.equal(leader.statusCode, 200);
    assert.match(leader.body.content.intro, /Acordarea primului ajutor/);
    assert.ok(leader.body.content.sections.length > 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('guide API serves the bundled guide when saved overrides cannot be read', async () => {
  redisReadFailure = true;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => String(url).startsWith('https://sheets.googleapis.com/')
    ? new Response(JSON.stringify({ values: departmentRows() }), { status: 200 })
    : new Response(JSON.stringify([]), { status: 200 });
  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: authHeaders('member-id'), query: {} }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers['X-Guide-Overrides-Status'], 'unavailable');
    assert.match(response.body, /id="introducere"/);
  } finally {
    globalThis.fetch = originalFetch;
    redisReadFailure = false;
  }
});

test('only leadership can save guide sections, and stored HTML is sanitized', async () => {
  const originalFetch = globalThis.fetch;
  redisWrites.length = 0;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).startsWith('https://sheets.googleapis.com/')) {
      return new Response(JSON.stringify({ values: departmentRows() }), { status: 200 });
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  try {
    const impersonation = createResponse();
    await handler({ method: 'POST', body: { requesterId: 'leader-id', section: 'uniforme', content: '<p>text</p>' } }, impersonation);
    assert.equal(impersonation.statusCode, 401);

    const denied = createResponse();
    await handler({ method: 'POST', headers: authHeaders('member-id'), body: { requesterId: 'member-id', section: 'uniforme', content: '<p>text</p>' } }, denied);
    assert.equal(denied.statusCode, 403);
    assert.equal(redisWrites.length, 0);

    const saved = createResponse();
    await handler({ method: 'POST', headers: authHeaders('leader-id'), body: { requesterId: 'leader-id', section: 'uniforme', content: '<p onclick="alert(1)">Updated</p><script>alert(1)</script>' } }, saved);
    assert.equal(saved.statusCode, 200);
    assert.equal(redisWrites.length, 1);
    assert.deepEqual(redisWrites[0].slice(0, 3), ['HSET', 'panel-medici:guide:overrides', 'uniforme']);
    assert.equal(saved.body.content, '<p>Updated</p>');
  } finally {
    globalThis.fetch = originalFetch;
    if (previousEnvironment.apiKey === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = previousEnvironment.apiKey;
    if (previousEnvironment.supabaseUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousEnvironment.supabaseUrl;
    if (previousEnvironment.supabaseKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousEnvironment.supabaseKey;
  }
});
