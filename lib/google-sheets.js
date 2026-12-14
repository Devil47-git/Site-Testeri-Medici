import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';

const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
const DEFAULT_SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];
const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const TOKEN_REFRESH_BUFFER_MS = 60 * 1000;

const tokenCache = new Map();

function base64UrlJson(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function normalizeCredentials(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Google Sheets service account credentials are invalid');
  const credentials = { ...raw };
  if (typeof credentials.private_key === 'string') {
    credentials.private_key = credentials.private_key.replace(/\\n/g, '\n');
  }
  if (!credentials.client_email || !credentials.private_key) {
    throw new Error('Google Sheets service account credentials are invalid');
  }
  return credentials;
}

export async function loadServiceAccountCredentials(env = process.env) {
  const inlineJson = String(env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
  if (inlineJson) {
    return normalizeCredentials(JSON.parse(inlineJson));
  }
  const credentialsPath = String(env.GOOGLE_APPLICATION_CREDENTIALS || '').trim();
  if (credentialsPath) {
    const raw = await readFile(credentialsPath, 'utf8');
    return normalizeCredentials(JSON.parse(raw));
  }
  throw new Error('Google Sheets service account is not configured');
}

export function createServiceAccountJwt(credentials, scopes = DEFAULT_SCOPES, nowMs = Date.now()) {
  const nowSeconds = Math.floor(nowMs / 1000);
  const tokenUri = credentials.token_uri || DEFAULT_TOKEN_URI;
  const header = base64UrlJson({ alg: 'RS256', typ: 'JWT' });
  const claimSet = base64UrlJson({
    iss: credentials.client_email,
    scope: scopes.join(' '),
    aud: tokenUri,
    iat: nowSeconds,
    exp: nowSeconds + 3600
  });
  const signingInput = `${header}.${claimSet}`;
  const signature = crypto.createSign('RSA-SHA256').update(signingInput).sign(credentials.private_key, 'base64url');
  return `${signingInput}.${signature}`;
}

export function createGoogleSheetsClient({
  credentials,
  scopes = DEFAULT_SCOPES,
  fetchImpl = globalThis.fetch
} = {}) {
  const normalized = normalizeCredentials(credentials);
  const scopeList = Array.isArray(scopes) && scopes.length ? scopes : DEFAULT_SCOPES;
  const tokenUri = normalized.token_uri || DEFAULT_TOKEN_URI;
  const cacheKey = `${normalized.client_email}\0${scopeList.join(' ')}\0${tokenUri}`;

  async function accessToken() {
    const now = Date.now();
    const cached = tokenCache.get(cacheKey);
    if (cached && cached.expiresAt - TOKEN_REFRESH_BUFFER_MS > now) {
      return cached.token;
    }

    const assertion = createServiceAccountJwt(normalized, scopeList, now);
    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    });
    const response = await fetchImpl(tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.access_token) {
      const detail = payload?.error_description || payload?.error || `HTTP ${response.status}`;
      throw new Error(`Google OAuth token exchange failed: ${detail}`);
    }
    const expiresInMs = Math.max(60, Number(payload.expires_in) || 3600) * 1000;
    tokenCache.set(cacheKey, { token: payload.access_token, expiresAt: now + expiresInMs });
    return payload.access_token;
  }

  async function sheetsRequest(path, { method = 'GET', query = null, body = undefined } = {}) {
    const token = await accessToken();
    const params = new URLSearchParams();
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
      }
    }
    const queryString = params.toString();
    const url = `${SHEETS_API_BASE}${path}${queryString ? `?${queryString}` : ''}`;
    const response = await fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = data?.error?.message || `Google Sheets API failed (HTTP ${response.status})`;
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return { data: data || {} };
  }

  return {
    spreadsheets: {
      get({ spreadsheetId, fields } = {}) {
        return sheetsRequest(`/${encodeURIComponent(spreadsheetId)}`, { query: { fields } });
      },
      batchUpdate({ spreadsheetId, requestBody } = {}) {
        return sheetsRequest(`/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
          method: 'POST',
          body: requestBody
        });
      },
      values: {
        get({ spreadsheetId, range } = {}) {
          return sheetsRequest(`/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`);
        },
        update({ spreadsheetId, range, valueInputOption = 'RAW', requestBody } = {}) {
          return sheetsRequest(`/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`, {
            method: 'PUT',
            query: { valueInputOption },
            body: requestBody
          });
        },
        append({ spreadsheetId, range, valueInputOption = 'RAW', insertDataOption = 'INSERT_ROWS', requestBody } = {}) {
          return sheetsRequest(`/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append`, {
            method: 'POST',
            query: { valueInputOption, insertDataOption },
            body: requestBody
          });
        },
        batchUpdate({ spreadsheetId, requestBody } = {}) {
          return sheetsRequest(`/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, {
            method: 'POST',
            body: requestBody
          });
        },
        clear({ spreadsheetId, range } = {}) {
          return sheetsRequest(`/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:clear`, {
            method: 'POST',
            body: {}
          });
        }
      }
    }
  };
}

export async function createServiceAccountSheetsClient({
  scopes = DEFAULT_SCOPES,
  env = process.env,
  fetchImpl = globalThis.fetch
} = {}) {
  const credentials = await loadServiceAccountCredentials(env);
  return createGoogleSheetsClient({ credentials, scopes, fetchImpl });
}

export function clearGoogleSheetsTokenCache() {
  tokenCache.clear();
}
