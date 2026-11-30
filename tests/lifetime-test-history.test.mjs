import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LEGACY_IMPORT_EVENT_ID,
  LIFETIME_HISTORY_HEADER,
  isOnOrAfterTestCountReset,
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

test('only known test catalog entries are imported and counted', () => {
  const unknown = ['tester-1', '105', 'Test Inventat', 'Admis', '2026-10-02T10:00:00.000Z', '', '', 'event-unknown'];
  assert.deepEqual(lifetimeRowsToAppend([LIFETIME_HISTORY_HEADER], [unknown]), [[LEGACY_IMPORT_EVENT_ID, '', '', '', '', '', '', '', '']]);
  assert.deepEqual(lifetimeTestCounts([LIFETIME_HISTORY_HEADER, ['event-unknown', ...unknown.slice(0, 7), '']]), []);
});
