import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LEGACY_IMPORT_EVENT_ID,
  LIFETIME_HISTORY_HEADER,
  assignmentStartDatesFromGrantRows,
  isOnOrAfterTestCountReset,
  lifetimeRowsForCurrentMembers,
  lifetimeRowFromHistory,
  lifetimeRowsToAppend,
  lifetimeTestCounts,
  specialtyResultWasDelivered
} from '../lib/access/lifetime-test-history.js';

test('legacy TEST_HISTORY rows are imported once and remain deduplicated', () => {
  const activeRows = [
    ['tester-1', '105', 'Test ALS', 'Admis', '2026-10-02T10:00:00.000Z', '', '', 'event-1'],
    ['tester-1', '105', 'Test MOTO', 'Respins', '2026-10-02T10:05:00.000Z', '', '', 'event-2']
  ];
  const firstImport = lifetimeRowsToAppend([LIFETIME_HISTORY_HEADER], activeRows);
  assert.deepEqual(firstImport.slice(0, 2), activeRows.map((row, index) => lifetimeRowFromHistory(row, index + 2)));
  assert.equal(firstImport.at(-1)[0], LEGACY_IMPORT_EVENT_ID);
  assert.deepEqual(lifetimeRowsToAppend([LIFETIME_HISTORY_HEADER, ...firstImport], activeRows), []);
});

test('lifetime counts deduplicate event IDs and exclude the import marker', () => {
  const event = ['event-1', 'tester-1', '105', 'Test ALS', 'Admis', '2026-10-02T10:00:00.000Z', '', ''];
  const rows = [LIFETIME_HISTORY_HEADER, event, event, [LEGACY_IMPORT_EVENT_ID, '', '', '', '', '', '', '', '']];
  assert.deepEqual(lifetimeTestCounts(rows), [{ discordId: 'tester-1', callsign: '105', testName: 'Test ALS', count: 1 }]);
});

test('specialty test counts require a successful Discord delivery when delivery status is known', () => {
  const rows = [
    LIFETIME_HISTORY_HEADER,
    ['sent-event', 'tester-1', '105', 'Test SMULS', 'Admis', '2026-10-02T10:00:00.000Z', '', '', 'sent'],
    ['failed-event', 'tester-1', '105', 'Test SMULS', 'Respins', '2026-10-02T10:05:00.000Z', '', '', 'failed'],
    ['pending-event', 'tester-1', '105', 'Test ALS', 'Admis', '2026-10-02T10:10:00.000Z', '', '', 'pending'],
    ['legacy-event', 'tester-1', '105', 'Test MOTO', 'Admis', '2026-10-02T10:15:00.000Z', '', '', ''],
    ['ordinary-event', 'tester-1', '105', 'Test admitere', 'Admis', '2026-10-02T10:20:00.000Z', '', '', 'failed']
  ];
  assert.equal(specialtyResultWasDelivered('Test SMULS', 'sent'), true);
  assert.equal(specialtyResultWasDelivered('Test SMULS', 'failed'), false);
  assert.deepEqual(lifetimeTestCounts(rows).map(({ testName, count }) => [testName, count]), [
    ['Test SMULS', 1],
    ['Test MOTO', 1],
    ['Test admitere', 1]
  ]);
});

test('lifetime counts reset to zero before the saved reset timestamp', () => {
  const resetAt = '2026-11-30T18:00:00.000Z';
  const rows = [
    LIFETIME_HISTORY_HEADER,
    ['before-reset', 'tester-1', '105', 'Test SMULS', 'Admis', '2026-11-30T17:59:59.000Z', '', '', 'sent'],
    ['after-reset', 'tester-1', '105', 'Test SMULS', 'Admis', '2026-11-30T18:00:01.000Z', '', '', 'sent']
  ];
  assert.equal(isOnOrAfterTestCountReset('2026-11-30T17:59:59.000Z', resetAt), false);
  assert.equal(isOnOrAfterTestCountReset('2026-11-30T18:00:01.000Z', resetAt), true);
  assert.deepEqual(lifetimeTestCounts(rows, resetAt).map(({ count }) => count), [1]);
  assert.deepEqual(lifetimeTestCounts(rows, '2026-11-30T18:01:00.000Z'), []);
});

test('tester counts start at their recorded test assignment date when available', () => {
  const startsAt = assignmentStartDatesFromGrantRows([
    ['discordId', 'callsign', 'grantedTests', 'updatedAt'],
    ['tester-1', '105', 'Test ALS|Test SMULS', '2026-10-03T00:00:00.000Z']
  ]);
  const rows = [
    LIFETIME_HISTORY_HEADER,
    ['old-als', 'tester-1', '105', 'Test ALS', 'Admis', '2026-10-02T23:59:00.000Z', '', '', 'sent'],
    ['new-als', 'tester-1', '105', 'Test ALS', 'Admis', '2026-10-03T00:00:00.000Z', '', '', 'sent'],
    ['old-moto', 'tester-1', '105', 'Test MOTO', 'Admis', '2026-10-02T23:59:00.000Z', '', '', 'sent']
  ];
  assert.deepEqual([...startsAt], [
    ['tester-1\u0000Test ALS', '2026-10-03T00:00:00.000Z'],
    ['tester-1\u0000Test SMULS', '2026-10-03T00:00:00.000Z']
  ]);
  assert.deepEqual(lifetimeTestCounts(rows, '', startsAt), [
    { discordId: 'tester-1', callsign: '105', testName: 'Test ALS', count: 1, startedAt: '2026-10-03T00:00:00.000Z' },
    { discordId: 'tester-1', callsign: '105', testName: 'Test MOTO', count: 1 },
    { discordId: 'tester-1', callsign: '', testName: 'Test SMULS', count: 0, startedAt: '2026-10-03T00:00:00.000Z' }
  ]);
});

test('lifetime imports map historical results to active members and ignore departed or ambiguous callsigns', () => {
  const member = (callsign, discordId) => {
    const row = [];
    row[2] = callsign;
    row[19] = discordId;
    return row;
  };
  const sourceRows = [
    LIFETIME_HISTORY_HEADER,
    ['old-id-event', '9001', 'M-105', 'Test ALS', 'Admis', '2026-10-02T10:00:00.000Z', '', '', 'sent'],
    ['current-id-event', '9201', 'M-202', 'Test MOTO', 'Respins', '2026-10-02T10:05:00.000Z', '', '', 'sent'],
    ['departed-event', '9999', 'M-999', 'Test PILOT', 'Admis', '2026-10-02T10:10:00.000Z', '', '', 'sent'],
    ['ambiguous-event', '9001', 'M-301', 'Test SMULS', 'Admis', '2026-10-02T10:15:00.000Z', '', '', 'sent']
  ];
  const currentMembers = [
    member('M-105', '9105'),
    member('M-201', '9201'),
    member('M-301', '9301'),
    member('M-301', '9302')
  ];
  assert.deepEqual(lifetimeRowsForCurrentMembers(sourceRows, currentMembers), [
    ['old-id-event', '9105', 'M-105', 'Test ALS', 'Admis', '2026-10-02T10:00:00.000Z', '', '', 'sent'],
    ['current-id-event', '9201', 'M-201', 'Test MOTO', 'Respins', '2026-10-02T10:05:00.000Z', '', '', 'sent']
  ]);
});

test('only known test catalog entries are imported and counted', () => {
  const unknown = ['tester-1', '105', 'Test Inventat', 'Admis', '2026-10-02T10:00:00.000Z', '', '', 'event-unknown'];
  assert.deepEqual(lifetimeRowsToAppend([LIFETIME_HISTORY_HEADER], [unknown]), [[LEGACY_IMPORT_EVENT_ID, '', '', '', '', '', '', '', '']]);
  assert.deepEqual(lifetimeTestCounts([LIFETIME_HISTORY_HEADER, ['event-unknown', ...unknown.slice(0, 7), '']]), []);
});
