import './config.js';
import { accessFor, effectiveTestsForMember, normalizeTests } from './access/shared.js';
import { functionsForDepartmentRow, readFunctionOverrides } from './access/function-overrides.js';

const SHEET_ID = process.env.GOOGLE_SHEETS_ID || process.env.GOOGLE_SHEET_ID || '1uaXnzKcNeOOXrQB2TU2aGrq9ZTie4AeFlAUX_FhH06M';
const SHEET_RANGE = departmentMemberSheetRange();
const GRANTS_RANGE = process.env.GOOGLE_GRANTS_RANGE || 'GRANTS!A1:F';

export function departmentMemberSheetRange(requiredColumn = 'U') {
  const range = process.env.GOOGLE_SHEETS_RANGE || process.env.GOOGLE_SHEET_RANGE || 'LISTA DEPARTAMENT!A1:U400';
  const match = /^(.*!)([A-Z]+)(\d*):([A-Z]+)(\d*)$/.exec(range);
  if (!match) return range;
  const columnNumber = column => [...column].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 64, 0);
  if (columnNumber(match[4]) >= columnNumber(requiredColumn)) return range;
  return `${match[1]}${match[2]}${match[3]}:${requiredColumn}${match[5]}`;
}

export function mapDepartmentRowToUser(row, { discordUser = null, overrides = null } = {}) {
  if (!Array.isArray(row)) return null;
  const callSignRaw = String(row?.[2] || '').trim();
  const csNum = parseInt(callSignRaw.replace(/\D/g, ''), 10) || 0;
  const rank = String(row?.[4] || '').trim();
  const dept = String(row?.[5] || '').trim();
  const functions = overrides
    ? functionsForDepartmentRow(row, overrides)
    : String(row?.[10] || '').trim();
  const discordId = discordUser?.id || String(row?.[20] || '').trim();
  const discordUsername = discordUser?.username || '';
  const discordDisplayName = discordUser?.global_name || discordUser?.username || '';
  const name = String(row?.[3] || discordUsername || '').trim();
  const access = accessFor(csNum, functions, rank, dept);

  return {
    id: String(row?.[1] || '').trim(),
    name,
    discordDisplayName,
    discordUsername,
    callsign: callSignRaw,
    callSign: callSignRaw,
    csNum,
    rank,
    dept,
    functions,
    discordId,
    avatar: '',
    allowedTests: access.allowedTests,
    eligibleSpecializations: [],
    ...access
  };
}

export async function fetchMemberGrants(discordId, apiKey = process.env.GOOGLE_API_KEY) {
  if (!apiKey || !discordId) return null;
  try {
    const grantUrl = `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent(GRANTS_RANGE)}?key=${encodeURIComponent(apiKey)}`;
    const grantResponse = await fetch(grantUrl);
    const grantPayload = await grantResponse.json().catch(() => null);
    if (!grantResponse.ok || !Array.isArray(grantPayload?.values)) return null;
    const grantRow = grantPayload.values.slice(1).find(item => Array.isArray(item) && String(item?.[0] || '').trim() === String(discordId).trim());
    if (!grantRow) return null;
    return {
      grantedTests: normalizeTests(String(grantRow?.[2] || '').split('|')),
      grantMode: String(grantRow?.[5] || '').trim()
    };
  } catch (error) {
    console.error('Granted test lookup failed:', error);
    return null;
  }
}

export async function publicUserForDiscordId(discordId) {
  const apiKey = String(process.env.GOOGLE_API_KEY || '').trim();
  if (!apiKey) throw new Error('Google Sheets API is not configured');
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent(SHEET_RANGE)}?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url);
  const payload = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(payload?.values)) throw new Error('Google Sheets lookup failed');
  const row = payload.values.slice(1).find(item => Array.isArray(item) && String(item?.[20] || '').trim() === String(discordId).trim());
  if (!row) return null;
  const overrides = await readFunctionOverrides().catch(() => new Map());
  const user = mapDepartmentRowToUser(row, { overrides });
  const grant = await fetchMemberGrants(discordId, apiKey);
  if (grant) {
    user.allowedTests = effectiveTestsForMember(user.functions, grant, user.csNum, user.rank, user.dept);
    user.grantMode = grant.grantMode || '';
    user.grantedTests = normalizeTests(grant.grantedTests || []);
  }
  return user;
}
