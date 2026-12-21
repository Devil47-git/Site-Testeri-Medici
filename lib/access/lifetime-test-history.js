import { callsignNumber, catalog, normalizeTests } from './shared.js';

export const LIFETIME_HISTORY_HEADER = ['eventId', 'discordId', 'callsign', 'testName', 'result', 'createdAt', 'candidateCallsign', 'candidateName', 'notificationSent'];
export const LEGACY_IMPORT_EVENT_ID = '__legacy_test_history_imported__';
export const SPECIALTY_TEST_NAMES = new Set(['Test ALS', 'Test SMULS', 'Test MOTO', 'Test PILOT', 'Test parașutiști']);

export function specialtyResultWasDelivered(testName, notificationStatus) {
  if (!SPECIALTY_TEST_NAMES.has(testName)) return true;
  const status = String(notificationStatus || '').trim().toLowerCase();
  return !['false', 'failed', 'pending'].includes(status);
}

export function isOnOrAfterTestCountReset(createdAt, resetAt = '') {
  if (!resetAt) return true;
  const eventTime = Date.parse(String(createdAt || ''));
  const resetTime = Date.parse(String(resetAt || ''));
  return Number.isFinite(eventTime) && Number.isFinite(resetTime) && eventTime >= resetTime;
}

export function assignmentStartDatesFromGrantRows(rows) {
  const startsAt = new Map();
  for (const row of (rows || []).slice(1)) {
    const discordId = String(row?.[0] || '').trim();
    const updatedAt = String(row?.[3] || '').trim();
    if (!discordId || !Number.isFinite(Date.parse(updatedAt))) continue;
    for (const testName of normalizeTests(String(row?.[2] || '').split('|'))) {
      startsAt.set(`${discordId}\u0000${testName}`, updatedAt);
    }
  }
  return startsAt;
}

export function lifetimeRowsForCurrentMembers(rows, memberRows) {
  const memberByDiscordId = new Map();
  const membersByCallsign = new Map();
  for (const row of memberRows || []) {
    const discordId = String(row?.[20] || '').trim();
    const callsign = String(row?.[2] || '').trim();
    const callsignId = callsignNumber(callsign);
    if (!/^\d+$/.test(discordId) || !callsignId) continue;
    if (memberByDiscordId.has(discordId)) memberByDiscordId.set(discordId, null);
    else memberByDiscordId.set(discordId, { discordId, callsign });
    if (membersByCallsign.has(callsignId)) membersByCallsign.set(callsignId, null);
    else membersByCallsign.set(callsignId, { discordId, callsign });
  }

  const mappedRows = [];
  const eventIds = new Set();
  for (const [index, row] of (rows || []).slice(1).entries()) {
    const eventId = String(row?.[0] || `legacy-lifetime:${index + 2}:${String(row?.[5] || '').trim()}`).trim();
    const testName = String(row?.[3] || '').trim();
    if (!eventId || eventId === LEGACY_IMPORT_EVENT_ID || eventIds.has(eventId) || !catalog.includes(testName)) continue;
    const sourceDiscordId = String(row?.[1] || '').trim();
    const sourceCallsign = callsignNumber(row?.[2]);
    const member = memberByDiscordId.get(sourceDiscordId) || membersByCallsign.get(sourceCallsign);
    if (!member) continue;
    eventIds.add(eventId);
    mappedRows.push([
      eventId,
      member.discordId,
      member.callsign,
      testName,
      String(row?.[4] || '').trim(),
      String(row?.[5] || '').trim(),
      String(row?.[6] || '').trim(),
      String(row?.[7] || '').trim(),
      String(row?.[8] || '').trim()
    ]);
  }
  return mappedRows;
}

export function historyEventId(row, rowNumber) {
  return String(row?.[7] || `legacy:${rowNumber}:${String(row?.[4] || '').trim()}`);
}

export function lifetimeRowFromHistory(row, rowNumber) {
  return [
    historyEventId(row, rowNumber),
    ...Array.from({ length: 7 }, (_, index) => String(row?.[index] || '').trim()),
    String(row?.[8] || '').trim()
  ];
}

export function lifetimeRowForNewResult({ eventId, discordId, callsign, testName, result, createdAt, candidateCallsign = '', candidateName = '', notificationSent = '' }) {
  return [eventId, discordId, callsign, testName, result, createdAt, candidateCallsign, candidateName, notificationSent];
}

export function lifetimeRowsToAppend(existingRows, activeRows) {
  const existingIds = new Set((existingRows || []).slice(1).map(row => String(row?.[0] || '')));
  const rowsToAppend = [];
  (activeRows || []).forEach((row, index) => {
    const lifetimeRow = lifetimeRowFromHistory(row, index + 2);
    if (!lifetimeRow[1] || !catalog.includes(lifetimeRow[3]) || existingIds.has(lifetimeRow[0])) return;
    existingIds.add(lifetimeRow[0]);
    rowsToAppend.push(lifetimeRow);
  });
  if (!existingIds.has(LEGACY_IMPORT_EVENT_ID)) rowsToAppend.push([LEGACY_IMPORT_EVENT_ID, '', '', '', '', '', '', '', '']);
  return rowsToAppend;
}

export function lifetimeTestCounts(rows, resetAt = '', startsAtByTest = new Map()) {
  const counts = new Map();
  const eventIds = new Set();
  for (const row of (rows || []).slice(1)) {
    const eventId = String(row?.[0] || '');
    const discordId = String(row?.[1] || '').trim();
    const callsign = String(row?.[2] || '').trim();
    const testName = String(row?.[3] || '').trim();
    const startedAt = startsAtByTest.get(`${discordId}\u0000${testName}`) || '';
    if (!eventId || eventId === LEGACY_IMPORT_EVENT_ID || eventIds.has(eventId) || !discordId || !catalog.includes(testName) || !specialtyResultWasDelivered(testName, row?.[8]) || !isOnOrAfterTestCountReset(row?.[5], resetAt) || (startedAt && !isOnOrAfterTestCountReset(row?.[5], startedAt))) continue;
    eventIds.add(eventId);
    const key = `${discordId}\u0000${testName}`;
    const entry = counts.get(key) || { discordId, callsign, testName, count: 0, ...(startedAt ? { startedAt } : {}) };
    entry.count += 1;
    counts.set(key, entry);
  }
  for (const [key, startedAt] of startsAtByTest) {
    if (counts.has(key)) continue;
    const [discordId, testName] = key.split('\u0000');
    if (!discordId || !catalog.includes(testName)) continue;
    counts.set(key, { discordId, callsign: '', testName, count: 0, startedAt });
  }
  return [...counts.values()];
}
