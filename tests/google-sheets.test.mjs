import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  clearGoogleSheetsTokenCache,
  createGoogleSheetsClient,
  createServiceAccountJwt,
  createServiceAccountSheetsClient
} from '../lib/google-sheets.js';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

const CREDENTIALS = {
  client_email: 'sheets-bot@example.iam.gserviceaccount.com',
  private_key: privateKey.replace(/\n/g, '\\n'),
  token_uri: 'https://oauth2.googleapis.com/token'
};

test('createServiceAccountJwt produces a valid RS256 JWT', () => {
  const jwt = createServiceAccountJwt(
    { ...CREDENTIALS, private_key: privateKey },
    ['https://www.googleapis.com/auth/spreadsheets'],
    1_700_000_000_000
  );
  const parts = jwt.split('.');
  assert.equal(parts.length, 3);
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  assert.deepEqual(header, { alg: 'RS256', typ: 'JWT' });
  assert.equal(claims.iss, CREDENTIALS.client_email);
  assert.equal(claims.scope, 'https://www.googleapis.com/auth/spreadsheets');
  assert.equal(claims.iat, 1_700_000_000);
  assert.equal(claims.exp, 1_700_003_600);
  const verified = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${parts[0]}.${parts[1]}`),
    publicKey,
    Buffer.from(parts[2], 'base64url')
  );
  assert.equal(verified, true);
});

test('createGoogleSheetsClient exchanges JWT once and serves all spreadsheets methods', async () => {
  clearGoogleSheetsTokenCache();
  const requests = [];
  const fetchImpl = async (url, options = {}) => {
    requests.push({ url: String(url), method: options.method || 'GET', headers: options.headers || {}, body: options.body });
    if (String(url) === 'https://oauth2.googleapis.com/token') {
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'mock-access-token', expires_in: 3600 })
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ values: [['ok']], updates: { updatedRange: 'TEST!A2:B2' } })
    };
  };

  const sheets = createGoogleSheetsClient({ credentials: CREDENTIALS, fetchImpl });

  const got = await sheets.spreadsheets.get({ spreadsheetId: 'sheet-1', fields: 'sheets.properties.title' });
  assert.ok(got.data);
  await sheets.spreadsheets.batchUpdate({ spreadsheetId: 'sheet-1', requestBody: { requests: [] } });
  const values = await sheets.spreadsheets.values.get({ spreadsheetId: 'sheet-1', range: "'TEST'!A1:B" });
  assert.deepEqual(values.data.values, [['ok']]);
  await sheets.spreadsheets.values.update({ spreadsheetId: 'sheet-1', range: 'TEST!A1', valueInputOption: 'RAW', requestBody: { values: [['x']] } });
  const appended = await sheets.spreadsheets.values.append({ spreadsheetId: 'sheet-1', range: 'TEST!A1:B', valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values: [['a', 'b']] } });
  assert.equal(appended.data.updates.updatedRange, 'TEST!A2:B2');
  await sheets.spreadsheets.values.batchUpdate({ spreadsheetId: 'sheet-1', requestBody: { valueInputOption: 'RAW', data: [] } });
  await sheets.spreadsheets.values.clear({ spreadsheetId: 'sheet-1', range: 'TEST!A2:I' });

  const tokenCalls = requests.filter(r => r.url === 'https://oauth2.googleapis.com/token');
  assert.equal(tokenCalls.length, 1);

  const apiCalls = requests.filter(r => r.url.startsWith('https://sheets.googleapis.com/'));
  assert.equal(apiCalls.length, 7);
  for (const call of apiCalls) {
    assert.equal(call.headers.Authorization, 'Bearer mock-access-token');
  }
  assert.match(apiCalls[0].url, /\/v4\/spreadsheets\/sheet-1\?fields=sheets\.properties\.title$/);
  assert.match(apiCalls[1].url, /\/v4\/spreadsheets\/sheet-1:batchUpdate$/);
  assert.match(apiCalls[2].url, /\/v4\/spreadsheets\/sheet-1\/values\/'TEST'!A1%3AB$/);
  assert.equal(apiCalls[3].method, 'PUT');
  assert.match(apiCalls[4].url, /\/values\/TEST!A1%3AB:append\?valueInputOption=RAW&insertDataOption=INSERT_ROWS$/);
  assert.match(apiCalls[5].url, /\/values:batchUpdate$/);
  assert.match(apiCalls[6].url, /\/values\/TEST!A2%3AI:clear$/);
});

test('createServiceAccountSheetsClient throws clear error when unconfigured and propagates Sheets API error messages', async () => {
  await assert.rejects(
    () => createServiceAccountSheetsClient({ env: {} }),
    /Google Sheets service account is not configured/
  );

  clearGoogleSheetsTokenCache();
  const sheets = await createServiceAccountSheetsClient({
    env: { GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify(CREDENTIALS) },
    fetchImpl: async url => {
      if (String(url) === 'https://oauth2.googleapis.com/token') {
        return { ok: true, status: 200, json: async () => ({ access_token: 'tok', expires_in: 3600 }) };
      }
      return { ok: false, status: 400, json: async () => ({ error: { message: 'Unable to parse range: BAD!A1' } }) };
    }
  });

  await assert.rejects(
    () => sheets.spreadsheets.values.get({ spreadsheetId: 'sheet-1', range: 'BAD!A1' }),
    /Unable to parse range/
  );
});
