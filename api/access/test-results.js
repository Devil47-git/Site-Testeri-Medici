import '../../lib/config.js';
import { requireRequester } from '../../lib/request-auth.js';
import { sameOrigin } from '../../lib/http.js';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { catalog, callsignNumber, candidateForCallsign, effectiveTestsForMember, functionsForMember, isLeadershipRow, normalizeTests } from '../../lib/access/shared.js';
import { cooldownIsActive, failedTestCooldownExpiry, parseCooldownS } from '../../lib/access/cooldowns.js';
import { SupabaseKV } from '../../lib/storage/supabase-kv.js';
import { functionsForDepartmentRow, readFunctionOverrides } from '../../lib/access/function-overrides.js';
import { addBonusEntries, BONUS_TEST_NAMES, clearBonusEntries, importLegacyBonusEntries, listBonusEntries } from '../../lib/access/bonus-store.js';
import { LIFETIME_HISTORY_HEADER, assignmentStartDatesFromGrantRows, isOnOrAfterTestCountReset, lifetimeRowForNewResult, lifetimeRowsForCurrentMembers, lifetimeRowsToAppend, lifetimeTestCounts, specialtyResultWasDelivered } from '../../lib/access/lifetime-test-history.js';
import { createServiceAccountSheetsClient } from '../../lib/google-sheets.js';
import { departmentMemberSheetRange } from '../../lib/department-sheet.js';

const SHEET_ID = process.env.GOOGLE_SHEETS_ID || process.env.GOOGLE_SHEET_ID || '1uaXnzKcNeOOXrQB2TU2aGrq9ZTie4AeFlAUX_FhH06M';
const MEMBER_RANGE = departmentMemberSheetRange();
const GRANTS_RANGE = process.env.GOOGLE_GRANTS_RANGE || 'GRANTS!A1:F';
const RESULTS_RANGE = `${(process.env.GOOGLE_TEST_RESULTS_RANGE || 'TEST_HISTORY!A1:I').split('!')[0]}!A1:I`;
const LIFETIME_RANGE = `${(process.env.GOOGLE_TEST_LIFETIME_RANGE || 'TEST_LIFETIME!A1:I').split('!')[0]}!A1:I`;
const MEDICAL_CERTIFICATES_RANGE = process.env.GOOGLE_MEDICAL_CERTIFICATES_RANGE || 'MEDICAL_CERTIFICATES!A1:K';
const TEST_COUNT_STATE_SHEET = 'TEST_COUNT_STATE';
const RESULTS_HEADER = ['discordId', 'callsign', 'testName', 'result', 'createdAt', 'candidateCallsign', 'candidateName', 'eventId', 'notificationSent'];
const MEDICAL_CERTIFICATES_HEADER = ['number', 'testerDiscordId', 'testerName', 'candidateId', 'lastName', 'firstName', 'phone', 'hoursAccount', 'hoursCharacter', 'result', 'createdAt'];
const MEDICAL_CERTIFICATE_START_NUMBER = 7030;
const MEDICAL_CERTIFICATE_MAX_NUMBER = 30000;
const MAX_IDENTITY_IMAGE_BYTES = 2 * 1024 * 1024;
// Budget for the non-critical history writes (Sheets/Redis) inside the serverless request.
// Discord delivery happens in parallel, so a slow spreadsheet can no longer kill the notification.
const HISTORY_WRITE_TIMEOUT_MS = 6000;
const SITE_BRAND_EMBED_COLOR = 0xCD363C;
const RESULT_EMBED_COLORS = { Admis: 0x57F287, Respins: 0xED4245 };
const bonusRedis = new SupabaseKV();
const SPECIALTY_WEBHOOKS = {
  'Test ALS': 'DISCORD_ALS_WEBHOOK',
  'Test SMULS': 'DISCORD_SMULS_WEBHOOK',
  'Test MOTO': 'DISCORD_MOTO_WEBHOOK',
  'Test PILOT': 'DISCORD_PILOT_WEBHOOK',
  'Test parașutiști': 'DISCORD_PARASUTIST_WEBHOOK'
};

export const config = { api: { bodyParser: { sizeLimit: '4mb' } } };

function json(res, status, body) { return res.status(status).json(body); }

function withTimeout(promise, ms, message = 'Operation timed out') {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
function resultEmbedColor(result) { return RESULT_EMBED_COLORS[result] || SITE_BRAND_EMBED_COLOR; }
export function discordTesterMentionPayload(discordId) {
  const id = String(discordId || '').trim();
  return /^\d+$/.test(id)
    ? { content: `<@${id}>`, allowed_mentions: { parse: [], users: [id] } }
    : { allowed_mentions: { parse: [] } };
}
export function canResetTestCounts(member) {
  const callsign = callsignNumber(member?.[2]);
  return callsign >= 1 && callsign <= 20;
}

async function sheetsClient() {
  return createServiceAccountSheetsClient();
}

function sheetTitle() { return RESULTS_RANGE.split('!')[0].replace(/^'|'$/g, ''); }
function lifetimeSheetTitle() { return LIFETIME_RANGE.split('!')[0].replace(/^'|'$/g, ''); }
function departmentDateKey(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
export function bonusEntryFromRow(row, testerNames = new Map()) {
  const discordId = String(row?.[0] || '').trim();
  return {
    callsign: String(row?.[1] || '').trim(),
    testerName: String(testerNames.get(discordId) || '').trim(),
    testName: String(row?.[2] || '').trim(),
    result: String(row?.[3] || '').trim(),
    createdAt: String(row?.[4] || '').trim()
  };
}

async function ensureSheet(sheets, title) {
  const spreadsheet = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID, fields: 'sheets.properties.title' });
  if ((spreadsheet.data.sheets || []).some(sheet => sheet.properties?.title === title)) return;
  const request = { addSheet: { properties: { title } } };
  await sheets.spreadsheets.batchUpdate({ spreadsheetId: SHEET_ID, requestBody: { requests: [request] } });
}

async function ensureResultsSheet(sheets) { return ensureSheet(sheets, sheetTitle()); }

async function readValues(sheets, range) {
  const result = await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range });
  return Array.isArray(result.data.values) ? result.data.values : [];
}

async function readPublicValues(range) {
  const key = String(process.env.GOOGLE_API_KEY || '').trim();
  if (!key) throw new Error('GOOGLE_API_KEY is not configured');
  const response = await withTimeout(
    fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${encodeURIComponent(range)}?key=${encodeURIComponent(key)}`),
    HISTORY_WRITE_TIMEOUT_MS,
    'Google Sheets read timed out'
  );
  const data = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(data?.values)) throw new Error('Google Sheets read failed');
  return data.values;
}

async function readMemberRows(sheets) {
  if (sheets) {
    try {
      return await withTimeout(readValues(sheets, MEMBER_RANGE), HISTORY_WRITE_TIMEOUT_MS, 'Google Sheets member read timed out');
    } catch (error) {
      if (!String(process.env.GOOGLE_API_KEY || '').trim()) throw error;
      console.error('Service account member read failed; falling back to GOOGLE_API_KEY:', error);
    }
  }
  return readPublicValues(MEMBER_RANGE);
}

async function readGrantRows(sheets) {
  if (sheets) {
    try {
      return await withTimeout(readValues(sheets, GRANTS_RANGE), HISTORY_WRITE_TIMEOUT_MS, 'Google Sheets grants read timed out');
    } catch (error) {
      if (!String(process.env.GOOGLE_API_KEY || '').trim()) return [];
    }
  }
  return readPublicValues(GRANTS_RANGE).catch(() => []);
}

async function ensureTestCountResetRow(sheets) {
  await ensureSheet(sheets, TEST_COUNT_STATE_SHEET);
  const range = `${TEST_COUNT_STATE_SHEET}!A1:B`;
  const rows = await readValues(sheets, range);
  if (!rows.length) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SHEET_ID,
      range: `${TEST_COUNT_STATE_SHEET}!A1:B2`,
      valueInputOption: 'RAW',
      requestBody: { values: [['key', 'value'], ['resetAt', '']] }
    });
    return 2;
  }
  if (rows[0]?.[0] !== 'key' || rows[0]?.[1] !== 'value') {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SHEET_ID,
      range: `${TEST_COUNT_STATE_SHEET}!A1:B1`,
      valueInputOption: 'RAW',
      requestBody: { values: [['key', 'value']] }
    });
    rows[0] = ['key', 'value'];
  }
  const resetIndex = rows.findIndex((row, index) => index > 0 && row[0] === 'resetAt');
  if (resetIndex >= 1) return resetIndex + 1;
  const rowNumber = rows.length + 1;
  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `${TEST_COUNT_STATE_SHEET}!A${rowNumber}:B${rowNumber}`,
    valueInputOption: 'RAW',
    requestBody: { values: [['resetAt', '']] }
  });
  return rowNumber;
}

async function testCountResetAt(sheets) {
  const rowNumber = await ensureTestCountResetRow(sheets);
  const rows = await readValues(sheets, `${TEST_COUNT_STATE_SHEET}!B${rowNumber}`);
  const resetAt = String(rows[0]?.[0] || '').trim();
  if (resetAt && !Number.isFinite(Date.parse(resetAt))) throw new Error('Stored test-count reset timestamp is invalid.');
  return resetAt;
}

async function setTestCountResetAt(sheets, resetAt) {
  const rowNumber = await ensureTestCountResetRow(sheets);
  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `${TEST_COUNT_STATE_SHEET}!B${rowNumber}`,
    valueInputOption: 'RAW',
    requestBody: { values: [[resetAt]] }
  });
}

async function ensureResultsHeader(sheets) {
  await ensureResultsSheet(sheets);
  const rows = await readValues(sheets, RESULTS_RANGE);
  if (!rows.length) {
    const range = RESULTS_RANGE.split('!')[0] + '!A1:I1';
    await sheets.spreadsheets.values.update({ spreadsheetId: SHEET_ID, range, valueInputOption: 'RAW', requestBody: { values: [RESULTS_HEADER] } });
    return [RESULTS_HEADER];
  }
  if (rows[0]?.[5] !== 'candidateCallsign' || rows[0]?.[6] !== 'candidateName' || rows[0]?.[7] !== 'eventId') {
    const range = RESULTS_RANGE.split('!')[0] + '!A1:I1';
    await sheets.spreadsheets.values.update({ spreadsheetId: SHEET_ID, range, valueInputOption: 'RAW', requestBody: { values: [RESULTS_HEADER] } });
    rows[0] = RESULTS_HEADER;
  }
  if (rows[0]?.[8] !== 'notificationSent') {
    const range = RESULTS_RANGE.split('!')[0] + '!I1';
    await sheets.spreadsheets.values.update({ spreadsheetId: SHEET_ID, range, valueInputOption: 'RAW', requestBody: { values: [['notificationSent']] } });
    rows[0][8] = 'notificationSent';
  }
  let missingEventIds = false;
  rows.slice(1).forEach((row, index) => {
    if (String(row[7] || '').trim()) return;
    row[7] = `legacy:${index + 2}:${String(row[4] || '').trim()}`;
    missingEventIds = true;
  });
  if (missingEventIds) {
    const range = RESULTS_RANGE.split('!')[0] + `!H2:H${rows.length}`;
    await sheets.spreadsheets.values.update({ spreadsheetId: SHEET_ID, range, valueInputOption: 'RAW', requestBody: { values: rows.slice(1).map(row => [row[7]]) } });
  }
  return rows;
}

async function ensureLifetimeHeader(sheets) {
  await ensureSheet(sheets, lifetimeSheetTitle());
  const rows = await readValues(sheets, LIFETIME_RANGE);
  if (!rows.length || rows[0]?.[0] !== 'eventId') {
    const range = LIFETIME_RANGE.split('!')[0] + '!A1:I1';
    await sheets.spreadsheets.values.update({ spreadsheetId: SHEET_ID, range, valueInputOption: 'RAW', requestBody: { values: [LIFETIME_HISTORY_HEADER] } });
    if (!rows.length) return [LIFETIME_HISTORY_HEADER];
    rows[0] = LIFETIME_HISTORY_HEADER;
  } else if (rows[0]?.[8] !== 'notificationSent') {
    const range = LIFETIME_RANGE.split('!')[0] + '!I1';
    await sheets.spreadsheets.values.update({ spreadsheetId: SHEET_ID, range, valueInputOption: 'RAW', requestBody: { values: [['notificationSent']] } });
    rows[0][8] = 'notificationSent';
  }
  return rows;
}

async function appendLifetimeRows(sheets, rows) {
  if (!rows.length) return;
  const title = lifetimeSheetTitle().replace(/'/g, "''");
  return sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: `'${title}'!A1:I`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: rows }
  });
}

async function updateNotificationStatus(sheets, range, eventId, eventIdColumn, status) {
  const rows = await readValues(sheets, range);
  const rowIndex = rows.findIndex((row, index) => index > 0 && String(row?.[eventIdColumn] || '').trim() === eventId);
  if (rowIndex < 1) throw new Error(`Test result ${eventId} is missing from ${range.split('!')[0]}.`);
  const title = range.split('!')[0].replace(/^'|'$/g, '').replace(/'/g, "''");
  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `'${title}'!I${rowIndex + 1}`,
    valueInputOption: 'RAW',
    requestBody: { values: [[status]] }
  });
}

async function updateSpecialtyDeliveryStatus(sheets, eventId, status) {
  await updateNotificationStatus(sheets, RESULTS_RANGE, eventId, 7, status);
  await updateNotificationStatus(sheets, LIFETIME_RANGE, eventId, 0, status);
}

async function syncLifetimeHistory(sheets, activeRows) {
  const lifetimeRows = await ensureLifetimeHeader(sheets);
  const missingRows = lifetimeRowsToAppend(lifetimeRows, activeRows);
  await appendLifetimeRows(sheets, missingRows);
  return [...lifetimeRows, ...missingRows];
}

async function importLifetimeRowsForCurrentMembers(sheets) {
  const memberRows = (await readValues(sheets, MEMBER_RANGE)).slice(1);
  const lifetimeRows = await ensureLifetimeHeader(sheets);
  const rowsToImport = lifetimeRowsForCurrentMembers(lifetimeRows, memberRows);
  if (!rowsToImport.length) throw new Error('Nu am găsit rezultate valide în TEST_LIFETIME pentru membrii actuali.');

  const activeRows = await ensureResultsHeader(sheets);
  const existingRowsByEventId = new Map();
  activeRows.slice(1).forEach((row, index) => {
    const eventId = String(row?.[7] || '').trim();
    if (eventId && !existingRowsByEventId.has(eventId)) existingRowsByEventId.set(eventId, { row, rowNumber: index + 2 });
  });

  const newRows = [];
  const updates = [];
  let reassigned = 0;
  for (const sourceRow of rowsToImport) {
    const existing = existingRowsByEventId.get(sourceRow[0]);
    if (!existing) {
      newRows.push(sourceRow);
      existingRowsByEventId.set(sourceRow[0], { row: sourceRow, rowNumber: null });
      continue;
    }
    const notificationSent = String(existing.row?.[8] || '').trim() === 'sent'
      ? 'sent'
      : String(sourceRow[8] || existing.row?.[8] || '').trim();
    const row = [...sourceRow.slice(0, 8), notificationSent];
    if (String(existing.row?.[0] || '').trim() !== row[0]
      || String(existing.row?.[1] || '').trim() !== row[1]
      || String(existing.row?.[2] || '').trim() !== row[2]) reassigned += 1;
    if (row.some((value, index) => String(existing.row?.[index] || '').trim() !== String(value || '').trim())) {
      if (existing.rowNumber) {
        updates.push({ range: `'${sheetTitle().replace(/'/g, "''")}'!A${existing.rowNumber}:I${existing.rowNumber}`, values: [row] });
      } else {
        newRows.push(row);
      }
    }
  }

  for (let offset = 0; offset < updates.length; offset += 500) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: { valueInputOption: 'RAW', data: updates.slice(offset, offset + 500) }
    });
  }
  const title = sheetTitle().replace(/'/g, "''");
  for (let offset = 0; offset < newRows.length; offset += 500) {
    await sheets.spreadsheets.values.append({
      spreadsheetId: SHEET_ID,
      range: `'${title}'!A1:I`,
      valueInputOption: 'RAW',
      insertDataOption: 'INSERT_ROWS',
      requestBody: { values: newRows.slice(offset, offset + 500) }
    });
  }
  await setTestCountResetAt(sheets, '');
  return {
    imported: newRows.length,
    reassigned,
    members: new Set(rowsToImport.map(row => row[1])).size,
    skipped: Math.max(0, lifetimeRows.length - 1 - rowsToImport.length)
  };
}

async function canRecordTest(sheets, member, discordId, testName) {
  if (isLeadershipRow(member)) return true;
  if (testName === 'Adeverință medicală') return false;
  const grants = (await readGrantRows(sheets)).slice(1);
  const grant = grants.find(row => String(row[0] || '').trim() === discordId);
  const storedGrant = grant ? { grantMode: String(grant[5] || '').trim(), grantedTests: normalizeTests(String(grant[2] || '').split('|')) } : null;
  let overrides = new Map();
  try {
    overrides = await readFunctionOverrides();
  } catch (error) {
    console.error('Member function overrides unavailable; using department row functions:', error);
  }
  const functions = functionsForDepartmentRow(member, overrides);
  return effectiveTestsForMember(functionsForMember(callsignNumber(member[2]), functions), storedGrant, callsignNumber(member[2]), String(member[4] || '').trim(), String(member[5] || '').trim()).includes(testName);
}

function webhookUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    return url.protocol === 'https:'
      && ['discord.com', 'discordapp.com', 'ptb.discord.com', 'canary.discord.com'].includes(url.hostname)
      && url.pathname.startsWith('/api/webhooks/')
      ? url.toString()
      : '';
  } catch {
    return '';
  }
}

function parseIdentityImage(value) {
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(value || ''));
  if (!match) return null;
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > MAX_IDENTITY_IMAGE_BYTES) return null;
  return { buffer, mimeType: `image/${match[1]}` };
}

export function webhookIdentity(username) {
  const origin = String(process.env.APP_ORIGIN || 'https://site-wheat-zeta-76.vercel.app').trim().replace(/\/+$/, '');
  return { username, avatar_url: `${origin}/assets/hr-team.png` };
}

function webhookRequestIdentity(identity = {}) {
  return { ...identity, ...webhookIdentity(identity.username || 'HR TEAM') };
}

function admissionWebhookName({ testName, testType }) {
  return testName === 'Test transfer' ? 'Test Transfer' : `Test ${testType === 'Reintegrare' ? 'Reintegrare' : 'Admitere'}`;
}

async function sendWebhookMessage(url, embed, testerDiscordId, identity = {}) {
  const response = await fetch(webhookWaitUrl(url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...webhookRequestIdentity(identity), ...discordTesterMentionPayload(testerDiscordId), embeds: [embed] })
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

async function sendWebhookImages(url, embeds, images, testerDiscordId, identity = {}) {
  const form = new FormData();
  form.set('payload_json', JSON.stringify({ ...webhookRequestIdentity(identity), ...discordTesterMentionPayload(testerDiscordId), embeds, attachments: images.map((image, id) => ({ id, filename: image.filename })) }));
  images.forEach((image, id) => form.set(`files[${id}]`, new Blob([image.buffer], { type: image.mimeType }), image.filename));
  const response = await fetch(url, { method: 'POST', body: form });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

export function webhookComponentsUrl(value) {
  const url = new URL(value);
  url.searchParams.set('with_components', 'true');
  url.searchParams.set('wait', 'true');
  return url.toString();
}

export function webhookWaitUrl(value) {
  const url = new URL(value);
  url.searchParams.set('wait', 'true');
  return url.toString();
}

async function sendWebhookComponents(url, components, images, testerDiscordId, roleIds = [], identity = {}) {
  const form = new FormData();
  const mentionPayload = discordTesterMentionPayload(testerDiscordId);
  form.set('payload_json', JSON.stringify({
    ...webhookRequestIdentity(identity),
    allowed_mentions: roleIds.length ? { ...mentionPayload.allowed_mentions, roles: roleIds } : mentionPayload.allowed_mentions,
    flags: 1 << 15,
    components,
    attachments: images.map((image, id) => ({ id, filename: image.filename }))
  }));
  images.forEach((image, id) => form.set(`files[${id}]`, new Blob([image.buffer], { type: image.mimeType }), image.filename));
  const response = await fetch(webhookComponentsUrl(url), { method: 'POST', body: form });
  if (!response.ok) {
    const details = (await response.text().catch(() => '')).slice(0, 1000);
    console.error(`Discord tester webhook returned HTTP ${response.status}: ${details}`);
    throw new Error(`HTTP ${response.status}`);
  }
}

export function createAdmissionEmbed({ testName, testType, testerName, testerDiscordId, candidateName, result }) {
  const isTransfer = testName === 'Test transfer';
  const admissionType = testType === 'Reintegrare' ? 'Reintegrare' : 'Admitere';
  return {
    title: isTransfer ? 'Transfer' : admissionType,
    color: resultEmbedColor(result),
    fields: [
      { name: 'Nume Tester', value: discordMention(testerDiscordId, testerName), inline: false },
      { name: 'Nume Candidat', value: candidateName || '—', inline: false },
      { name: 'Rezultat', value: result || '—', inline: false }
    ]
  };
}

const ADMISSION_ROLE_IDS = ['1033692302767558717', '825071956101169202'];
export function admissionRoleMentions(result) {
  return result === 'Admis' ? ADMISSION_ROLE_IDS : ADMISSION_ROLE_IDS.slice(1);
}
export function createAdmissionTesterComponents({ testName, testType, testerName, testerDiscordId, candidateName, candidateId, candidateCallsign, result }) {
  const section = (content, filename, description) => ({
    type: 9,
    components: [{ type: 10, content }],
    accessory: { type: 11, media: { url: `attachment://${filename}` }, description }
  });
  const admissionType = testType === 'Reintegrare' ? 'Reintegrare' : 'Admitere';
  const title = testName === 'Test transfer' ? 'Test Transfer' : `Test ${admissionType}`;
  const resultDetails = `${result === 'Admis' && candidateCallsign ? `**📟 Callsign:** ${candidateCallsign}\n` : ''}**🏁 Rezultat**\n${result === 'Admis' ? '✅ Admis' : result === 'Respins' ? '❌ Respins' : result || '—'}`;
  const roleMentions = admissionRoleMentions(result).map(id => `<@&${id}>`).join(' ');
  return [{
    type: 17,
    accent_color: resultEmbedColor(result),
    components: [
      section(`## ${title}\n**👨‍⚕️ Tester**\n${discordMention(testerDiscordId, testerName)}`, 'buletin-candidat.jpg', 'Buletin candidat'),
      section(`**🧑‍⚕️ Candidat**\n${candidateName || '—'}\n**🆔 ID:** ${candidateId || '—'}`, 'fisa-medicala.jpg', 'Fișă medicală'),
      section(resultDetails, 'drug-test.jpg', 'Drug-test')
    ]
  }, { type: 10, content: roleMentions }];
}

async function sendAdmissionNotifications(details) {
  const admissionSetting = process.env.DISCORD_ADMISSION_WEBHOOK;
  const testersSetting = process.env.DISCORD_TESTERS_WEBHOOK;
  const admissionWebhook = webhookUrl(admissionSetting);
  const testersWebhook = webhookUrl(testersSetting);
  const admissionEmbed = createAdmissionEmbed(details);
  const deliveries = [];
  if (!admissionSetting) deliveries.push(Promise.resolve('Lipsește DISCORD_ADMISSION_WEBHOOK.'));
  else if (!admissionWebhook) deliveries.push(Promise.resolve('URL invalid pentru DISCORD_ADMISSION_WEBHOOK.'));
  else deliveries.push(sendWebhookMessage(admissionWebhook, admissionEmbed, undefined, webhookIdentity(admissionWebhookName(details))).then(() => null, error => `Canalul de rezultate: ${error.message.startsWith('HTTP ') ? error.message : 'eroare de rețea Discord'}.`));
  if (!testersSetting) deliveries.push(Promise.resolve('Lipsește DISCORD_TESTERS_WEBHOOK.'));
  else if (!testersWebhook) deliveries.push(Promise.resolve('URL invalid pentru DISCORD_TESTERS_WEBHOOK.'));
  else deliveries.push(sendWebhookComponents(testersWebhook, createAdmissionTesterComponents(details), [
    { ...details.identityImage, filename: 'buletin-candidat.jpg' },
    { ...details.medicalSheetImage, filename: 'fisa-medicala.jpg' },
    { ...details.drugTestImage, filename: 'drug-test.jpg' }
  ], details.testerDiscordId, admissionRoleMentions(details.result), webhookIdentity(admissionWebhookName(details))).then(() => null, error => `Canalul testerilor: ${error.message.startsWith('HTTP ') ? error.message : 'eroare de rețea Discord'}.`));
  const results = await Promise.all(deliveries);
  const errors = results.filter(Boolean);
  const successCount = results.filter(result => result === null).length;
  return {
    sent: successCount > 0,
    partial: successCount > 0 && errors.length > 0,
    error: errors.join(' ')
  };
}

function discordMention(discordId, fallbackName) {
  const id = String(discordId || '').trim();
  return /^\d+$/.test(id) ? `<@${id}>` : `**${fallbackName || '—'}**`;
}

export function createAlsResultEmbed({ testerName, testerDiscordId, candidateName, candidateDiscordId, result, cooldownExpiry = '' }) {
  const fields = [
    { name: '👨‍⚕️ Tester', value: discordMention(testerDiscordId, testerName), inline: false },
    { name: '🧑‍⚕️ Candidat', value: discordMention(candidateDiscordId, candidateName), inline: false },
    { name: '🏁 Rezultat', value: result === 'Admis' ? '✅ **Admis**' : result === 'Respins' ? '❌ **Respins**' : result || '—', inline: false }
  ];
  if (result === 'Respins' && cooldownExpiry) fields.push({ name: '⏳ Cooldown', value: `Până pe **${cooldownExpiry}**`, inline: false });
  return {
    title: 'Test ALS',
    color: resultEmbedColor(result),
    author: { name: 'Sub-Departamentul Testerilor' },
    fields,
    footer: { text: 'Rezultat oficial · DMLS' },
    timestamp: new Date().toISOString()
  };
}

export function createSpecialtyResultEmbed({ testName, testerName, testerDiscordId, candidateName, candidateDiscordId, result, cooldownExpiry = '' }) {
  const fields = [
    { name: '👨‍⚕️ Tester', value: discordMention(testerDiscordId, testerName), inline: false },
    { name: '🧑‍⚕️ Candidat', value: discordMention(candidateDiscordId, candidateName), inline: false },
    { name: '🏁 Rezultat', value: result === 'Admis' ? '✅ **Admis**' : result === 'Respins' ? '❌ **Respins**' : result || '—', inline: false }
  ];
  if (result === 'Respins' && cooldownExpiry) fields.push({ name: '⏳ Cooldown', value: `Până pe **${cooldownExpiry}**`, inline: false });
  return {
    title: testName === 'Test PILOT' ? `${testName} 🚁`     : testName === 'Test parașutiști' ? 'Test Parasutism' : testName,
    color: resultEmbedColor(result),
    author: { name: 'Sub-Departamentul Testerilor' },
    fields,
    footer: { text: 'Rezultat oficial · DMLS' },
    timestamp: new Date().toISOString()
  };
}

export function specialtyNotificationDetails(candidate, result) {
  return { candidateCallsign: String(candidate?.callsign || '').trim(), candidateName: String(candidate?.name || '').trim(), candidateDiscordId: String(candidate?.discordId || '').trim(), result };
}

async function sendSpecialtyNotification(testName, details) {
  const settingName = SPECIALTY_WEBHOOKS[testName];
  const setting = process.env[settingName];
  if (!setting) return { sent: false, error: `Lipsește ${settingName}.` };
  const url = webhookUrl(setting);
  if (!url) return { sent: false, error: `URL invalid pentru ${settingName}.` };
  try {
    const embed = testName === 'Test ALS'
      ? createAlsResultEmbed(details)
      : createSpecialtyResultEmbed({ testName, ...details });
    await sendWebhookMessage(url, embed, undefined, webhookIdentity(testName));
    return { sent: true, error: '' };
  } catch (error) {
    return { sent: false, error: `Canalul ${testName}: ${error.message.startsWith('HTTP ') ? error.message : 'eroare de rețea Discord'}.` };
  }
}

async function sendMedicalCertificateNotification(details, number, testerDiscordId) {
  const setting = process.env.DISCORD_MEDICAL_CERTIFICATES_WEBHOOK;
  if (!setting) return { sent: false, error: 'Lipsește DISCORD_MEDICAL_CERTIFICATES_WEBHOOK.' };
  const url = webhookUrl(setting);
  if (!url) return { sent: false, error: 'URL invalid pentru DISCORD_MEDICAL_CERTIFICATES_WEBHOOK.' };
  try {
    const images = [
      { ...details.identityImage, filename: 'buletin-candidat.jpg' },
      { ...details.medicalSheetImage, filename: 'fisa-medicala.jpg' }
    ];
    const logo = await readFile(join(process.cwd(), 'assets', 'logo medici medici.png')).catch(() => null);
    if (logo) images.push({ buffer: logo, mimeType: 'image/png', filename: 'logo-medici.png' });
    await sendWebhookComponents(url, createMedicalCertificateComponents(details, number, testerDiscordId), images, testerDiscordId, [], webhookIdentity('Adeverință medicală'));
    return { sent: true, error: '' };
  } catch (error) {
    return { sent: false, error: `Canalul de adeverințe: ${error.message.startsWith('HTTP ') ? error.message : 'eroare de rețea Discord'}.` };
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (req.method === 'POST' && !sameOrigin(req)) return json(res, 403, { error: 'Cross-origin request rejected' });

  const requestedId = req.method === 'GET' ? req.query?.requesterId : req.body?.requesterId;
  if (typeof requestedId !== 'string' || !requestedId.trim()) return json(res, 400, { error: 'Missing requesterId' });
  const discordId = requireRequester(req, res, requestedId);
  if (!discordId) return;

  try {
    let sheets = null;
    let sheetsInitError = '';
    try {
      sheets = await sheetsClient();
    } catch (error) {
      sheetsInitError = error.message || 'Google Sheets service account is not configured';
      console.error('Google Sheets service account unavailable:', error);
    }
    const memberRowsRaw = await readMemberRows(sheets);
    const member = memberRowsRaw.slice(1).find(row => String(row?.[20] || '').trim() === discordId) || null;
    if (!member) return json(res, 403, { error: 'Requester is not a department member' });

    if (req.method === 'GET' && req.query?.view === 'bonuses') {
      if (!sheets) throw new Error(sheetsInitError || 'Google Sheets service account is not configured');
      const requesterCallsign = callsignNumber(member[2]);
      if (requesterCallsign < 1 || requesterCallsign > 20) return json(res, 403, { error: 'Pagina Bonusuri este rezervată conducerii cu callsign între 001 și 020.' });
      const from = String(req.query?.from || '');
      const to = String(req.query?.to || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
        return json(res, 400, { error: 'Selectează un interval calendaristic valid.' });
      }
      const rows = await ensureResultsHeader(sheets);
      const members = (await readValues(sheets, MEMBER_RANGE)).slice(1);
      const names = new Map(members.map(row => [String(row[20] || '').trim(), String(row[3] || '').trim()]));
      const sheetEntries = rows.slice(1).flatMap(row => {
        const entry = bonusEntryFromRow(row, names);
        const date = departmentDateKey(entry.createdAt);
        if (!BONUS_TEST_NAMES.has(entry.testName) || date < from || date > to) return [];
        return [entry];
      });
      if (bonusRedis.isConfigured) {
        try {
          await importLegacyBonusEntries(bonusRedis, sheetEntries, from, to);
          return json(res, 200, { entries: await listBonusEntries(bonusRedis, from, to) });
        } catch (error) {
          console.error('Bonus Redis read failed; using Google Sheets history:', error);
        }
      }
      return json(res, 200, { entries: sheetEntries });
    }

    if (req.method === 'POST') {
      if (req.body?.action === 'import-lifetime-counts') {
        if (!sheets) throw new Error(sheetsInitError || 'Google Sheets service account is not configured');
        if (!canResetTestCounts(member)) return json(res, 403, { error: 'Importul testelor este rezervat conducerii cu callsign între 001 și 020.' });
        const result = await importLifetimeRowsForCurrentMembers(sheets);
        return json(res, 200, { success: true, ...result });
      }
      if (req.body?.action === 'restore-counts') {
        if (!sheets) throw new Error(sheetsInitError || 'Google Sheets service account is not configured');
        if (!canResetTestCounts(member)) return json(res, 403, { error: 'Restaurarea testelor este rezervată conducerii cu callsign între 001 și 020' });
        if (!bonusRedis.isConfigured) return json(res, 503, { error: 'Bonusurile de restaurare nu sunt disponibile în stocarea Supabase.' });
        const [dayRows] = await bonusRedis.pipeline([['SMEMBERS', 'site-testeri-medici:bonuses:v1:days']]);
        const days = Array.isArray(dayRows) ? dayRows.filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day)).sort() : [];
        if (!days.length) return json(res, 200, { success: true, restored: 0, reason: 'Nu există rezultate păstrate pentru restaurare.' });
        const daySets = await bonusRedis.pipeline(days.map(day => ['SMEMBERS', `site-testeri-medici:bonuses:v1:day:${day}`]));
        const members = (await readValues(sheets, MEMBER_RANGE)).slice(1);
        const memberByCallsign = new Map(members.map(row => [callsignNumber(row[2]), row]));
        const normalizeName = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLocaleUpperCase('ro-RO');
        const memberByName = new Map(members.map(row => [normalizeName(row[3]), row]));
        const restoredRows = [];
        const seen = new Set();
        daySets.forEach(values => {
          (values || []).forEach(value => {
            let entry;
            try { entry = typeof value === 'string' ? JSON.parse(value) : value; } catch { return; }
            if (!entry || !BONUS_TEST_NAMES.has(entry.testName)) return;
            const callsign = String(entry.callsign || '').trim();
            const memberRow = memberByCallsign.get(callsignNumber(callsign)) || memberByName.get(normalizeName(entry.testerName));
            const discordId = String(entry.discordId || memberRow?.[20] || '').trim();
            const currentCallsign = String(memberRow?.[2] || callsign).trim();
            if (!discordId || !callsignNumber(currentCallsign)) return;
            const createdAt = String(entry.createdAt || '').trim();
            const signature = `${discordId}\u0000${currentCallsign}\u0000${entry.testName}\u0000${createdAt}\u0000${entry.result || ''}`;
            if (!createdAt || seen.has(signature)) return;
            seen.add(signature);
            restoredRows.push([
              discordId,
              currentCallsign,
              String(entry.testName),
              String(entry.result || '').trim(),
              createdAt,
              '',
              '',
              randomUUID(),
              ''
            ]);
          });
        });
        restoredRows.sort((a, b) => String(a[4]).localeCompare(String(b[4])));
        const currentRows = await ensureResultsHeader(sheets);
        const existingSignatures = new Set(currentRows.slice(1).map(row =>
          `${String(row[0] || '').trim()}\u0000${String(row[1] || '').trim()}\u0000${String(row[2] || '').trim()}\u0000${String(row[4] || '').trim()}\u0000${String(row[3] || '').trim()}`
        ));
        const missingRows = restoredRows.filter(row =>
          !existingSignatures.has(`${row[0]}\u0000${row[1]}\u0000${row[2]}\u0000${row[4]}\u0000${row[3]}`)
        );
        if (missingRows.length) {
          const title = sheetTitle().replace(/'/g, "''");
          await sheets.spreadsheets.values.append({
            spreadsheetId: SHEET_ID,
            range: `'${title}'!A1:I`,
            valueInputOption: 'RAW',
            insertDataOption: 'INSERT_ROWS',
            requestBody: { values: missingRows }
          });
        }
        await ensureLifetimeHeader(sheets);
        const lifetimeRows = await readValues(sheets, LIFETIME_RANGE);
        const lifetimeMissing = lifetimeRowsToAppend(lifetimeRows, [...currentRows.slice(1), ...missingRows]);
        await appendLifetimeRows(sheets, lifetimeMissing);
        return json(res, 200, { success: true, restored: missingRows.length, preserved: currentRows.length - 1 });
      }
      if (req.body?.action === 'reset-counts') {
        if (!sheets) throw new Error(sheetsInitError || 'Google Sheets service account is not configured');
        if (!canResetTestCounts(member)) return json(res, 403, { error: 'Resetarea testelor este rezervată conducerii cu callsign între 001 și 020' });
        const resetAt = new Date().toISOString();
        await setTestCountResetAt(sheets, resetAt);
        if (bonusRedis.isConfigured) await clearBonusEntries(bonusRedis);
        const rows = await ensureResultsHeader(sheets);
        const title = sheetTitle().replace(/'/g, "''");
        await sheets.spreadsheets.values.clear({ spreadsheetId: SHEET_ID, range: `'${title}'!A2:I` });
        return json(res, 200, { success: true, cleared: Math.max(0, rows.length - 1) });
      }
      const testName = String(req.body?.testName || '').trim();
      if (!catalog.includes(testName)) return json(res, 400, { error: 'Unknown test' });
      if (!await canRecordTest(sheets, member, discordId, testName)) return json(res, 403, { error: 'This test is not assigned to the requester' });
      let admissionDetails = null;
      let specialtyDetails = null;
      let certificateDetails = null;
      if (testName === 'Test admitere' || testName === 'Test transfer') {
        const candidateName = String(req.body?.candidateName || '').trim().slice(0, 100);
        const candidateId = String(req.body?.candidateId || '').trim().slice(0, 24);
        const candidateCallsign = String(req.body?.candidateCallsign || '').trim().slice(0, 24);
        const result = String(req.body?.result || '').trim();
        const identityImage = parseIdentityImage(req.body?.identityImage);
        const medicalSheetImage = parseIdentityImage(req.body?.medicalSheetImage);
        const drugTestImage = parseIdentityImage(req.body?.drugTestImage);
        if (!['Admis', 'Respins'].includes(result)) return json(res, 400, { error: 'Invalid admission result' });
        if (!candidateName || !candidateId || !identityImage || !medicalSheetImage || !drugTestImage || (result === 'Admis' && !candidateCallsign)) {
          return json(res, 400, { error: 'Numele, ID-ul și fotografiile buletinului, fișei medicale și drug-testului sunt obligatorii; la Admis este necesar și callsign-ul.' });
        }
        admissionDetails = { testName, candidateName, candidateId, candidateCallsign, result, identityImage, medicalSheetImage, drugTestImage };
      }
      if (Object.hasOwn(SPECIALTY_WEBHOOKS, testName)) {
        const candidateCallsign = String(req.body?.candidateCallsign || '').trim().slice(0, 24);
        const result = String(req.body?.result || '').trim();
        if (!candidateCallsign) return json(res, 400, { error: 'Testul necesită callsign-ul candidatului.' });
        if (!['Admis', 'Respins'].includes(result)) return json(res, 400, { error: 'Invalid test result' });
        const candidateRows = memberRowsRaw.slice(1).filter(Array.isArray);
        const candidate = candidateForCallsign(candidateRows, candidateCallsign);
        if (!candidate) return json(res, 404, { error: 'Nu a fost găsit un candidat cu acest callsign în coloana C.' });
        const candidateIndex = candidateRows.findIndex(row => callsignNumber(row[2]) === callsignNumber(candidateCallsign));
        const candidateRow = candidateRows[candidateIndex];
        const cooldowns = parseCooldownS(candidateRow?.[18] || '');
        if (cooldownIsActive(cooldowns, testName)) {
          const expiry = new Date(cooldowns[testName]);
          const expiryDate = expiry.toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest', day: '2-digit', month: '2-digit', year: 'numeric' });
          return json(res, 403, { error: `Candidatul are CD activ la ${testName} până pe ${expiryDate}. Testarea este oprită.` });
        }
        const cooldownExpiry = result === 'Respins' ? failedTestCooldownExpiry(testName) : '';
        specialtyDetails = { ...specialtyNotificationDetails(candidate, result), cooldownExpiry };
        if (cooldownExpiry && result === 'Admis') {
          if (sheets) {
            const existingCooldowns = String(candidateRow[18] || '').trim();
            const cooldownLabel = testName.replace(/^Test\s+/i, '');
            const cooldownValue = `${existingCooldowns ? `${existingCooldowns} / ` : ''}${cooldownLabel} ${cooldownExpiry}`;
            const memberSheetRange = MEMBER_RANGE.slice(0, MEMBER_RANGE.lastIndexOf('!'));
            await sheets.spreadsheets.values.update({
              spreadsheetId: SHEET_ID,
              range: `${memberSheetRange}!S${candidateIndex + 2}`,
              valueInputOption: 'RAW',
              requestBody: { values: [[cooldownValue]] }
            });
          }
        }
      }
      if (testName === 'Adeverință medicală') {
        const details = {
          lastName: String(req.body?.lastName || '').trim().slice(0, 80),
          firstName: String(req.body?.firstName || '').trim().slice(0, 80),
          candidateId: String(req.body?.candidateId || '').trim().slice(0, 24),
          phone: String(req.body?.phone || '').trim().slice(0, 32),
          hoursAccount: String(req.body?.hoursAccount || '').trim().slice(0, 16),
          hoursCharacter: String(req.body?.hoursCharacter || '').trim().slice(0, 16),
          medicalStatus: String(req.body?.medicalStatus || '').trim(),
          identityImage: parseIdentityImage(req.body?.identityImage),
          medicalSheetImage: parseIdentityImage(req.body?.medicalSheetImage)
        };
        const validHours = value => /^\d+(?:\.\d{1,2})?$/.test(value);
        if (!details.lastName || !details.firstName || !details.candidateId || !details.phone || !validHours(details.hoursAccount) || !validHours(details.hoursCharacter) || !details.identityImage || !details.medicalSheetImage) {
          return json(res, 400, { error: 'Adeverința necesită nume, prenume, ID, telefon, ore valide și ambele imagini.' });
        }
        if (!['Admis', 'Respins'].includes(details.medicalStatus)) return json(res, 400, { error: 'Invalid medical status' });
        certificateDetails = details;
      }
      // Discord notifications must never be lost because the spreadsheet is slow or unavailable:
      // the heavy Sheets work runs in parallel with Discord and is bounded by a timeout.
      const discordNotificationsPromise = admissionDetails
        ? sendAdmissionNotifications({ testerDiscordId: discordId, testerName: String(member[3] || '').trim().slice(0, 100), ...admissionDetails })
        : specialtyDetails
          ? sendSpecialtyNotification(testName, { testerDiscordId: discordId, testerName: String(member[3] || '').trim().slice(0, 100), ...specialtyDetails })
          : Promise.resolve(undefined);
      const sheetWork = (async () => {
        if (!sheets) throw new Error(sheetsInitError || 'Google Sheets service account is not configured');
        const startedAt = Date.now();
        const rows = await withTimeout(ensureResultsHeader(sheets), HISTORY_WRITE_TIMEOUT_MS, 'Google Sheets history unavailable');
        if (rows.length) {
          try {
            await withTimeout(syncLifetimeHistory(sheets, rows.slice(1)), Math.max(1000, HISTORY_WRITE_TIMEOUT_MS - (Date.now() - startedAt)), 'Lifetime history sync timed out');
          } catch (error) {
            console.error('Lifetime test history sync failed; active history remains available for recovery:', error);
          }
        }
        return rows;
      })();
      let historySaved = false;
      let historyError = '';
      let currentRows = [];
      try {
        currentRows = await sheetWork;
      } catch (error) {
        historyError = error.message || 'Google Sheets history unavailable';
        console.error('Test history initialization failed; Discord notification remains available:', error);
      }
      const title = sheetTitle().replace(/'/g, "''");
      const eventId = randomUUID();
      const testerCallsign = String(member[2] || '').trim();
      const candidateCallsign = specialtyDetails?.candidateCallsign || String(req.body?.candidateCallsign || '').trim().slice(0, 24);
      const candidateName = specialtyDetails?.candidateName || String(req.body?.candidateName || '').trim().slice(0, 100);
      const createdAt = new Date().toISOString();
      const recordedResult = String(req.body?.result || '').slice(0, 32);
      const notificationStatus = specialtyDetails ? 'pending' : '';
      const resultRow = [discordId, testerCallsign, testName, recordedResult, createdAt, candidateCallsign, candidateName, eventId, notificationStatus];
      if (currentRows.length) {
        try {
          await withTimeout(Promise.all([
            sheets.spreadsheets.values.append({
              spreadsheetId: SHEET_ID,
              range: `'${title}'!A1:I`,
              valueInputOption: 'RAW',
              insertDataOption: 'INSERT_ROWS',
              requestBody: { values: [resultRow] }
            }),
            appendLifetimeRows(sheets, [lifetimeRowForNewResult({
              eventId,
              discordId,
              callsign: testerCallsign,
              testName,
              result: recordedResult,
              createdAt,
              candidateCallsign,
              candidateName,
              notificationSent: notificationStatus
            })]).catch(error => {
              console.error('Lifetime test history write failed; active history remains available for recovery:', error);
            })
          ]), HISTORY_WRITE_TIMEOUT_MS, 'Google Sheets history write timed out');
          historySaved = true;
        } catch (error) {
          historyError = error.message || 'Google Sheets history write failed';
          console.error('Test history write failed; Discord notification remains available:', error);
        }
      }
      if (historySaved && bonusRedis.isConfigured && BONUS_TEST_NAMES.has(testName)) {
        try {
          await withTimeout(addBonusEntries(bonusRedis, [{
            callsign: String(member[2] || '').trim(),
            testerName: String(member[3] || '').trim(),
            testName,
            result: recordedResult,
            createdAt
          }]), HISTORY_WRITE_TIMEOUT_MS, 'Redis bonus write timed out');
        } catch (error) {
          console.error('Bonus Redis write failed; the entry remains in Google Sheets:', error);
        }
      }
      const discordNotifications = admissionDetails || specialtyDetails ? await discordNotificationsPromise : undefined;
      const specialtyNotification = specialtyDetails ? discordNotifications : undefined;
      if (historySaved && specialtyDetails && specialtyNotification) {
        try {
          await withTimeout(syncLifetimeHistory(sheets, [resultRow]), HISTORY_WRITE_TIMEOUT_MS, 'Lifetime history sync timed out');
          await withTimeout(updateSpecialtyDeliveryStatus(sheets, eventId, specialtyNotification.sent ? 'sent' : 'failed'), HISTORY_WRITE_TIMEOUT_MS, 'Delivery status update timed out');
        } catch (error) {
          console.error('Specialty delivery status update failed; history row remains available:', error);
        }
      }
      let certificateNumber;
      let certificateNotification;
      if (certificateDetails) {
        if (sheets) {
          try {
            certificateNumber = await withTimeout(
              appendMedicalCertificate(sheets, certificateDetails, { discordId, name: String(member[3] || '').trim().slice(0, 100) }),
              HISTORY_WRITE_TIMEOUT_MS,
              'Google Sheets medical certificate write timed out'
            );
          } catch (error) {
            historySaved = false;
            historyError = error.message || 'Google Sheets medical certificate write failed';
            console.error('Medical certificate history write failed; Discord notification remains available:', error);
          }
        } else {
          historySaved = false;
          historyError ||= sheetsInitError || 'Google Sheets service account is not configured';
        }
        certificateNotification = await sendMedicalCertificateNotification(certificateDetails, certificateNumber || '—', discordId);
      }
      return json(res, 200, {
        success: true,
        historySaved,
        historyError,
        ...((admissionDetails || specialtyDetails) ? { discordNotificationsSent: discordNotifications.sent, discordNotificationError: discordNotifications.error } : {}),
        ...(specialtyDetails ? { discordNotificationsPartial: Boolean(discordNotifications.partial) } : {}),
        ...(certificateDetails ? { certificateNumber, discordNotificationsSent: certificateNotification.sent, discordNotificationError: certificateNotification.error } : {})
      });
    }

    if (!sheets) throw new Error(sheetsInitError || 'Google Sheets service account is not configured');
    const rows = await ensureResultsHeader(sheets);
    let lifetimeRows;
    try {
      lifetimeRows = await syncLifetimeHistory(sheets, rows.slice(1));
    } catch (error) {
      console.error('Lifetime test history sync failed; using active history for counts:', error);
      lifetimeRows = [LIFETIME_HISTORY_HEADER, ...lifetimeRowsToAppend([LIFETIME_HISTORY_HEADER], rows.slice(1))];
    }
    const memberRows = (await readValues(sheets, MEMBER_RANGE)).slice(1);
    const currentMemberIds = new Set(memberRows
      .filter(row => /^\d+$/.test(String(row?.[20] || '').trim()) && callsignNumber(row?.[2]) > 0)
      .map(row => String(row[20]).trim()));
    const currentLifetimeRows = [LIFETIME_HISTORY_HEADER, ...lifetimeRowsForCurrentMembers(lifetimeRows, memberRows)];
    const resetAt = await testCountResetAt(sheets);
    const counts = new Map();
    const activeEventIds = new Set();
    for (const row of rows.slice(1)) {
      const id = String(row[0] || '').trim();
      const testName = String(row[2] || '').trim();
      const eventId = String(row[7] || '').trim();
      if (!currentMemberIds.has(id) || !catalog.includes(testName) || !specialtyResultWasDelivered(testName, row[8]) || !isOnOrAfterTestCountReset(row[4], resetAt) || (eventId && activeEventIds.has(eventId))) continue;
      if (eventId) activeEventIds.add(eventId);
      const key = `${id}\u0000${testName}`;
      const count = counts.get(key) || { discordId: id, callsign: String(row[1] || '').trim(), testName, count: 0 };
      count.count += 1;
      counts.set(key, count);
    }
    const certificateRows = await ensureMedicalCertificatesSheet(sheets);
    const assignmentStarts = assignmentStartDatesFromGrantRows(await readGrantRows(sheets));
    const canViewAllCounts = canResetTestCounts(member);
    const allCounts = withMedicalCertificateCounts([...counts.values()], certificateRows, resetAt)
      .filter(item => currentMemberIds.has(item.discordId));
    const allProcessedCounts = withMedicalCertificateCounts(lifetimeTestCounts(currentLifetimeRows, resetAt, assignmentStarts), certificateRows, resetAt, assignmentStarts)
      .filter(item => currentMemberIds.has(item.discordId));
    const visibleCounts = canViewAllCounts ? allCounts : allCounts.filter(item => item.discordId === discordId);
    const visibleProcessedCounts = canViewAllCounts
      ? allProcessedCounts
      : allProcessedCounts.filter(item => item.discordId === discordId);
    return json(res, 200, { counts: visibleCounts, processedCounts: visibleProcessedCounts });
  } catch (error) {
    console.error('Test history failed:', error);
    return json(res, 500, { error: 'Test history unavailable' });
  }
}

export function medicalCertificateNumberForRow(rowNumber, existingRows = [MEDICAL_CERTIFICATES_HEADER]) {
  const row = Number(rowNumber);
  if (!Number.isInteger(row) || row < 2) return null;
  let lastNumber = MEDICAL_CERTIFICATE_START_NUMBER - 1;
  let lastNumberRow = 1;
  (existingRows || []).slice(1).forEach((previousRow, index) => {
    const previousNumber = Number(previousRow?.[0]);
    if (!Number.isSafeInteger(previousNumber) || previousNumber < 1) return;
    lastNumber = previousNumber;
    lastNumberRow = index + 2;
  });
  const number = Math.max(MEDICAL_CERTIFICATE_START_NUMBER, lastNumber + 1) + row - lastNumberRow - 1;
  if (number < MEDICAL_CERTIFICATE_START_NUMBER) return null;
  return number <= MEDICAL_CERTIFICATE_MAX_NUMBER ? number : null;
}

export function withMedicalCertificateCounts(testCounts, certificateRows, resetAt = '', assignmentStarts = new Map()) {
  const certificateCounts = new Map();
  const seenNumbers = new Set();
  for (const row of (certificateRows || []).slice(1)) {
    const number = String(row?.[0] || '').trim();
    const discordId = String(row?.[1] || '').trim();
    const startedAt = assignmentStarts.get(`${discordId}\u0000Adeverință medicală`) || '';
    if (!/^\d+$/.test(number) || !discordId || seenNumbers.has(number) || !isOnOrAfterTestCountReset(row?.[10], resetAt) || (startedAt && !isOnOrAfterTestCountReset(row?.[10], startedAt))) continue;
    seenNumbers.add(number);
    const count = certificateCounts.get(discordId) || {
      discordId,
      callsign: '',
      testName: 'Adeverință medicală',
      count: 0,
      ...(startedAt ? { startedAt } : {})
    };
    count.count += 1;
    certificateCounts.set(discordId, count);
  }
  for (const [key, startedAt] of assignmentStarts) {
    const [discordId, testName] = key.split('\u0000');
    if (testName === 'Adeverință medicală' && !certificateCounts.has(discordId)) {
      certificateCounts.set(discordId, { discordId, callsign: '', testName, count: 0, startedAt });
    }
  }
  return [
    ...(testCounts || []).filter(item => item.testName !== 'Adeverință medicală'),
    ...certificateCounts.values()
  ];
}

export function createMedicalCertificateComponents(details, number, testerDiscordId) {
  const [embed] = createMedicalCertificateEmbeds(details, number);
  const mention = String(testerDiscordId || '').trim();
  return [
    ...(/^\d+$/.test(mention) ? [{ type: 10, content: `<@${mention}>` }] : []),
    {
      type: 17,
      accent_color: resultEmbedColor(details.medicalStatus),
      components: [
        { type: 9, components: [{ type: 10, content: embed.description.replace('```text\n', `\`\`\`text\n${embed.title}\n\n`) }], accessory: { type: 11, media: { url: 'attachment://logo-medici.png' }, description: 'DMLS' } },
        { type: 12, items: [
          { media: { url: 'attachment://buletin-candidat.jpg' }, description: 'Buletin candidat' },
          { media: { url: 'attachment://fisa-medicala.jpg' }, description: 'Fișă medicală' }
        ] }
      ]
    }
  ];
}
export function createMedicalCertificateEmbeds(details, number) {
  const result = details.medicalStatus === 'Admis' ? 'ADMIS' : 'RESPINS';
  const description = [
    'SECTIA DE PSIHOLOGIE & PSIHIATRIE',
    'SECTIUNEA I: DETALII PERSONALE (IC-IN CHARACTER)',
    `NUME: ${details.lastName}`,
    `PRENUME: ${details.firstName}`,
    `NR DE TELEFON: ${details.phone}`,
    `REZULTAT: ${result}`,
    'ELIBERATA DE: SPITALUL MUNICIPAL ECLIPSE',
    'SECTIUNEA II: DETALII (OOC-OUT OF CHARACTER)',
    `ID (CNP): ${details.candidateId}`,
    `ORE(LUNI): ${details.hoursAccount} (cont) ${details.hoursCharacter} (character)`
  ].join('\n');
  return [{
    title: `D.M.L.S. - EVIDENTA MEDICALA NR. ${number}`,
    description: `\`\`\`text\n${description}\n\`\`\``,
    color: resultEmbedColor(details.medicalStatus),
    thumbnail: { url: 'attachment://logo-medici.png' },
    image: { url: 'attachment://buletin-candidat.jpg' },
    footer: { text: 'DMLS', icon_url: 'attachment://logo-medici.png' }
  }, {
    color: resultEmbedColor(details.medicalStatus),
    image: { url: 'attachment://fisa-medicala.jpg' }
  }];
}

async function ensureMedicalCertificatesSheet(sheets) {
  const title = MEDICAL_CERTIFICATES_RANGE.split('!')[0];
  const spreadsheet = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID, fields: 'sheets.properties.title' });
  if (!(spreadsheet.data.sheets || []).some(sheet => sheet.properties?.title === title)) {
    await sheets.spreadsheets.batchUpdate({ spreadsheetId: SHEET_ID, requestBody: { requests: [{ addSheet: { properties: { title } } }] } });
  }
  const rows = await readValues(sheets, MEDICAL_CERTIFICATES_RANGE);
  if (rows.length) return rows;
  await sheets.spreadsheets.values.update({ spreadsheetId: SHEET_ID, range: `'${title}'!A1:K1`, valueInputOption: 'RAW', requestBody: { values: [MEDICAL_CERTIFICATES_HEADER] } });
  return [MEDICAL_CERTIFICATES_HEADER];
}

async function appendMedicalCertificate(sheets, details, tester) {
  const rows = await ensureMedicalCertificatesSheet(sheets);
  if (!medicalCertificateNumberForRow(rows.length + 1, rows)) throw new Error('Numărul maxim de adeverințe, 30000, a fost atins.');
  const title = MEDICAL_CERTIFICATES_RANGE.split('!')[0].replace(/'/g, "''");
  const appended = await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: `'${title}'!A1:K`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [['', tester.discordId, tester.name, details.candidateId, details.lastName, details.firstName, details.phone, details.hoursAccount, details.hoursCharacter, details.medicalStatus, new Date().toISOString()]] }
  });
  const rowNumber = Number(appended.data.updates?.updatedRange?.match(/![A-Z]+(\d+):/i)?.[1]);
  const number = medicalCertificateNumberForRow(rowNumber, rows);
  if (!number) throw new Error('Nu s-a putut aloca numărul adeverinței.');
  await sheets.spreadsheets.values.update({ spreadsheetId: SHEET_ID, range: `'${title}'!A${rowNumber}:A${rowNumber}`, valueInputOption: 'RAW', requestBody: { values: [[number]] } });
  return number;
}
