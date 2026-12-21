import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.APP_SESSION_SECRET ||= 'test-results-secret';

const { createAuthCookieValue } = await import('../lib/auth-session.js');
const { default: handler } = await import('../api/access/test-results.js');

const TINY_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function makeRow(fields) {
  const row = Array(21).fill('');
  row[1] = fields.id || '';
  row[2] = fields.callsign || '';
  row[3] = fields.name || '';
  row[4] = fields.rank || '';
  row[5] = fields.dept || '';
  row[10] = fields.functions || '';
  row[20] = fields.discordId || '';
  return row;
}

const SHEET_ROWS = [
  Array(21).fill('header'),
  makeRow({ id: '1', callsign: '010', name: 'Tester Conducere', rank: 'Director', dept: 'CONDUCERE', discordId: '100001' }),
  makeRow({ id: '2', callsign: '105', name: 'Tester Medic', rank: 'Medic Primar', dept: 'Spital', discordId: '100002' }),
  makeRow({ id: '3', callsign: '205', name: 'Candidat Test', rank: 'Medic Rezident', dept: 'Spital', discordId: '100003' })
];

const GRANT_ROWS = [
  ['discordId', 'callsign', 'grantedTests', 'updatedAt', 'lastSeen', 'grantMode'],
  ['100002', '105', 'Test ALS', '', '', '']
];

async function invokeHandler(requesterId, body) {
  let statusCode = 200;
  let payload;
  const res = {
    setHeader() {},
    status(code) { statusCode = code; return this; },
    json(data) { payload = data; return this; }
  };
  const cookie = createAuthCookieValue(requesterId);
  await handler({
    method: 'POST',
    body: { requesterId, ...body },
    headers: { cookie: `medici_auth=${encodeURIComponent(cookie)}` }
  }, res);
  return { statusCode, payload };
}

async function withMockedEnvAndFetch(envOverrides, callback) {
  const previousEnv = {};
  for (const key of Object.keys(envOverrides)) {
    previousEnv[key] = process.env[key];
    if (envOverrides[key] === undefined) delete process.env[key];
    else process.env[key] = envOverrides[key];
  }
  const previousFetch = globalThis.fetch;
  const webhookCalls = [];
  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target.startsWith('https://sheets.googleapis.com/')) {
      const values = target.includes(encodeURIComponent('GRANTS')) ? GRANT_ROWS : SHEET_ROWS;
      return { ok: true, status: 200, json: async () => ({ values }) };
    }
    webhookCalls.push({ url: target, options });
    return { ok: true, status: 204, text: async () => '', json: async () => ({}) };
  };
  try {
    return await callback(webhookCalls);
  } finally {
    globalThis.fetch = previousFetch;
    for (const key of Object.keys(envOverrides)) {
      if (previousEnv[key] === undefined) delete process.env[key];
      else process.env[key] = previousEnv[key];
    }
  }
}

test('specialty test sends Discord notification when Google service account is unavailable', async () => {
  await withMockedEnvAndFetch({
    GOOGLE_SERVICE_ACCOUNT_JSON: '',
    GOOGLE_APPLICATION_CREDENTIALS: '',
    GOOGLE_API_KEY: 'test-public-key',
    DISCORD_ALS_WEBHOOK: '  https://discordapp.com/api/webhooks/111/secret-token  '
  }, async webhookCalls => {
    const { statusCode, payload } = await invokeHandler('100002', {
      testName: 'Test ALS',
      candidateCallsign: '205',
      result: 'Admis'
    });
    assert.equal(statusCode, 200);
    assert.equal(payload.success, true);
    assert.equal(payload.historySaved, false);
    assert.equal(payload.discordNotificationsSent, true);
    assert.equal(webhookCalls.length, 1);
    assert.match(webhookCalls[0].url, /^https:\/\/discordapp\.com\/api\/webhooks\/111\/secret-token\?wait=true$/);
  });
});

test('admission test sends Discord notifications when Google service account fails', async () => {
  await withMockedEnvAndFetch({
    GOOGLE_SERVICE_ACCOUNT_JSON: '{invalid-json',
    GOOGLE_APPLICATION_CREDENTIALS: '',
    GOOGLE_API_KEY: 'test-public-key',
    DISCORD_ADMISSION_WEBHOOK: 'https://discord.com/api/webhooks/222/admission-token',
    DISCORD_TESTERS_WEBHOOK: 'https://discord.com/api/webhooks/333/testers-token'
  }, async webhookCalls => {
    const { statusCode, payload } = await invokeHandler('100001', {
      testName: 'Test admitere',
      candidateName: 'Ion Popescu',
      candidateId: '12345',
      candidateCallsign: '410',
      result: 'Admis',
      identityImage: TINY_PNG_DATA_URL,
      medicalSheetImage: TINY_PNG_DATA_URL,
      drugTestImage: TINY_PNG_DATA_URL
    });
    assert.equal(statusCode, 200);
    assert.equal(payload.success, true);
    assert.equal(payload.historySaved, false);
    assert.equal(payload.discordNotificationsSent, true);
    assert.equal(webhookCalls.length, 2);
  });
});

test('medical certificate sends Discord notification even when Google service account is unavailable', async () => {
  await withMockedEnvAndFetch({
    GOOGLE_SERVICE_ACCOUNT_JSON: '',
    GOOGLE_APPLICATION_CREDENTIALS: '',
    GOOGLE_API_KEY: 'test-public-key',
    DISCORD_MEDICAL_CERTIFICATES_WEBHOOK: 'https://discord.com/api/webhooks/444/cert-token'
  }, async webhookCalls => {
    const { statusCode, payload } = await invokeHandler('100001', {
      testName: 'Adeverință medicală',
      lastName: 'Popescu',
      firstName: 'Ion',
      candidateId: '12345',
      phone: '555-0100',
      hoursAccount: '10',
      hoursCharacter: '5',
      medicalStatus: 'Admis',
      identityImage: TINY_PNG_DATA_URL,
      medicalSheetImage: TINY_PNG_DATA_URL
    });
    assert.equal(statusCode, 200);
    assert.equal(payload.success, true);
    assert.equal(payload.historySaved, false);
    assert.equal(payload.discordNotificationsSent, true);
    assert.equal(webhookCalls.length, 1);
    assert.match(webhookCalls[0].url, /^https:\/\/discord\.com\/api\/webhooks\/444\/cert-token\?with_components=true&wait=true$/);
  });
});
