import '../../lib/config.js';
import { clearOAuthStateCookie, oauthStateFromRequest, setAuthCookie } from '../../lib/auth-session.js';
import { accessFor, effectiveTestsForMember, normalizeTests } from '../../lib/access/shared.js';
import { storeDiscordAvatarHash } from '../../lib/access/avatar-store.js';
import { functionsForDepartmentRow, readFunctionOverrides } from '../../lib/access/function-overrides.js';
import { SupabaseKV } from '../../lib/storage/supabase-kv.js';
import { fetchMemberGrants } from '../../lib/public-user.js';
import { createServiceAccountSheetsClient } from '../../lib/google-sheets.js';

const SHEET_ID = process.env.GOOGLE_SHEETS_ID || '1uaXnzKcNeOOXrQB2TU2aGrq9ZTie4AeFlAUX_FhH06M';
const SHEET_RANGE = rangeIncludingColumn(process.env.GOOGLE_SHEETS_RANGE || 'LISTA DEPARTAMENT!A1:V400', 'V');
const GRANTS_RANGE = process.env.GOOGLE_GRANTS_RANGE || 'GRANTS!A1:F';
const AVATAR_RANGE = process.env.GOOGLE_AVATAR_RANGE || 'LISTA DEPARTAMENT!U:V';
const avatarRedis = new SupabaseKV();

export default async function handler(req, res) {
  const allowedOrigin = process.env.APP_ORIGIN || 'https://site-wheat-zeta-76.vercel.app';
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method === 'GET') {
    const code = typeof req.query?.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query?.state === 'string' ? req.query.state.trim() : '';
    const error = typeof req.query?.error === 'string' ? req.query.error : '';
    if (error) return res.redirect(`/?error=${encodeURIComponent(error)}`);
    if (!code) return res.status(400).json({ error: 'No code provided' });
    const expectedState = oauthStateFromRequest(req);
    if (!expectedState || state !== expectedState) return res.status(400).json({ error: 'Invalid OAuth state' });
    return res.redirect(`/?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`);
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { code, state } = req.body && typeof req.body === 'object' ? req.body : {};
  if (typeof code !== 'string' || !code.trim()) return res.status(400).json({ error: 'No code provided' });
  const expectedState = oauthStateFromRequest(req);
  if (!expectedState || typeof state !== 'string' || state !== expectedState) return res.status(400).json({ error: 'Invalid OAuth state' });
  clearOAuthStateCookie(res);
  const { DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, DISCORD_REDIRECT_URI, GOOGLE_API_KEY } = process.env;
  if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET || !DISCORD_REDIRECT_URI || !GOOGLE_API_KEY) {
    return res.status(500).json({ error: 'Missing OAuth or Google API environment variables' });
  }

  try {
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: DISCORD_CLIENT_ID, client_secret: DISCORD_CLIENT_SECRET, code, grant_type: 'authorization_code', redirect_uri: DISCORD_REDIRECT_URI, scope: 'identify' })
    });
    const token = await tokenRes.json();
    if (!tokenRes.ok || !token.access_token) return res.status(502).json({ error: 'Token exchange failed' });

    const userRes = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${token.access_token}` } });
    const discordUser = await userRes.json();
    if (!userRes.ok || !discordUser.id) return res.status(502).json({ error: 'Discord user lookup failed' });

    const sheetRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent(SHEET_RANGE)}?key=${GOOGLE_API_KEY}`);
    const sheetData = await sheetRes.json();
    if (!sheetRes.ok || !Array.isArray(sheetData.values)) return res.status(502).json({ error: 'User database lookup failed' });
    const row = sheetData.values.slice(1).filter(item => Array.isArray(item)).find(item => String(item?.[20] || '').trim() === String(discordUser.id));
    if (!row) return res.status(404).json({ error: 'not_found' });

    const [functionOverrides, grant] = await Promise.all([
      readFunctionOverrides().catch(error => {
        console.error('Member function overrides unavailable during Discord authentication:', error);
        return new Map();
      }),
      fetchMemberGrants(discordUser.id, GOOGLE_API_KEY)
    ]);
    const effectiveRow = [...row];
    effectiveRow[10] = functionsForDepartmentRow(row, functionOverrides);
    const user = mapSheetRowToUser(effectiveRow, discordUser);
    void persistAvatarHash(user, discordUser);
    if (grant) {
      user.grantMode = grant.grantMode || '';
      user.grantedTests = effectiveTestsForMember(user.functions, grant, user.csNum, user.rank, user.dept);
    }
    try {
      setAuthCookie(res, user.discordId);
    } catch (error) {
      console.error('Application session cookie could not be created:', error);
      return res.status(503).json({ error: 'Session service is not configured' });
    }
    return res.status(200).json({ success: true, user });
  } catch (error) {
    console.error('Discord authentication failed:', error);
    return res.status(500).json({ error: 'Server error' });
  }
}

function avatarUrl(discordId, hash) {
  return hash ? `https://cdn.discordapp.com/avatars/${discordId}/${hash}.png` : '';
}
function rangeIncludingColumn(range, requiredColumn) {
  const match = /^(.*!)([A-Z]+)(\d*):([A-Z]+)(\d*)$/.exec(range);
  if (!match) return range;
  const columnNumber = column => [...column].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 64, 0);
  if (columnNumber(match[4]) >= columnNumber(requiredColumn)) return range;
  return `${match[1]}${match[2]}${match[3]}:${requiredColumn}${match[5]}`;
}
/** Salvează hash-ul pozei de pe Discord în coloana V, ca să rămână în tabel după o nouă conectare. */
async function persistAvatarHash(user, discordUser) {
  const hash = String(discordUser.avatar || '').trim();
  user.avatar = avatarUrl(discordUser.id, hash);
  if (avatarRedis.isConfigured) {
    try {
      await storeDiscordAvatarHash(avatarRedis, discordUser.id, hash);
    } catch (error) {
      console.error('Discord avatar Redis persistence failed:', error);
    }
  }
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON && !process.env.GOOGLE_APPLICATION_CREDENTIALS) return;
  try {
    const sheets = await createServiceAccountSheetsClient();
    const existing = await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: AVATAR_RANGE });
    const rows = Array.isArray(existing.data.values) ? existing.data.values : [];
    const index = rows.findIndex(row => String(row?.[0] || '').trim() === String(discordUser.id));
    if (index < 0 || String(rows[index]?.[1] || '') === hash) return;
    const sheetTitle = AVATAR_RANGE.split('!')[0].replace(/^'|'$/g, '').replace(/'/g, "''");
    await sheets.spreadsheets.values.update({
      spreadsheetId: SHEET_ID,
      range: `'${sheetTitle}'!V${index + 1}`,
      valueInputOption: 'RAW',
      requestBody: { values: [[hash]] }
    });
  } catch (error) {
    console.error('Discord avatar persistence failed:', error);
  }
}

function mapSheetRowToUser(row, discordUser) {
  const callSignRaw = String(row?.[2] || '').trim();
  const csNum = parseInt(callSignRaw.replace(/\D/g, ''), 10) || 0;
  const functions = String(row?.[10] || '').trim();
  const rank = String(row?.[4] || '').trim();
  const dept = String(row?.[5] || '').trim();
  const access = accessFor(csNum, functions, rank, dept);
  return {
    id: String(row?.[1] || '').trim(),
    name: String(row?.[3] || discordUser?.username || '').trim(),
    discordDisplayName: String(discordUser?.global_name || discordUser?.username || '').trim(),
    discordUsername: String(discordUser?.username || '').trim(),
    callsign: callSignRaw,
    callSign: callSignRaw,
    csNum,
    rank,
    dept,
    functions,
    discordId: discordUser?.id || String(row?.[20] || '').trim(),
    avatar: avatarUrl(discordUser?.id, row?.[21] || discordUser?.avatar),
    ...access
  };
}
