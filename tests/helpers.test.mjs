import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { accessFor, automaticCoreTestsForMember, callsignNumber as accessCallsignNumber, canManageAttendance, candidateForCallsign, catalog as accessCatalog, coreTests, effectiveTestsForMember, functionsForMember, isLeadership, normalizeTests, testsForFunctions } from '../lib/access/shared.js';
import { canResetTestCounts, discordTesterMentionPayload, createAdmissionEmbed, createAdmissionTesterComponents, webhookComponentsUrl, webhookWaitUrl, webhookIdentity, createAlsResultEmbed, createSpecialtyResultEmbed, specialtyNotificationDetails, createMedicalCertificateComponents, createMedicalCertificateEmbeds, medicalCertificateNumberForRow, withMedicalCertificateCounts, bonusEntryFromRow } from '../api/access/test-results.js';
import { cooldownPayersFromRows, statusFromRow } from '../api/access/directory.js';
import { cooldownIsActive, failedTestCooldownExpiry, parseCooldownS } from '../lib/access/cooldowns.js';
import { adventWinnerWeight, canViewAdventParticipants, isAdventWinnerEligible, weightedAdventWinner } from '../api/access/advent-calendar.js';
import { applyBundledParachutismRequirements } from '../lib/test-definitions-store.js';

const here = dirname(fileURLToPath(import.meta.url));
const scriptSource = readFileSync(join(here, '..', 'script.js'), 'utf8');
// js/storage.js is loaded before script.js and shares its global scope;
// only consulted for helpers that were moved out of the main bundle.
const storageSource = readFileSync(join(here, '..', 'js', 'storage.js'), 'utf8');
const source = scriptSource;
const styleSource = readFileSync(join(here, '..', 'style.css'), 'utf8');
const indexSource = readFileSync(join(here, '..', 'index.html'), 'utf8');
const speedInsightsSource = readFileSync(join(here, '..', 'js', 'speed-insights.js'), 'utf8');
const packageConfig = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
const packageLock = JSON.parse(readFileSync(join(here, '..', 'package-lock.json'), 'utf8'));
const vercelConfig = JSON.parse(readFileSync(join(here, '..', 'vercel.json'), 'utf8').replace(/^\uFEFF/, ''));
const directorySource = readFileSync(join(here, '..', 'api', 'access', 'directory.js'), 'utf8');
const adventCalendarSource = readFileSync(join(here, '..', 'api', 'access', 'advent-calendar.js'), 'utf8');
const grantsSource = readFileSync(join(here, '..', 'api', 'access', 'grants.js'), 'utf8');
const testResultsSource = readFileSync(join(here, '..', 'api', 'access', 'test-results.js'), 'utf8');
const serverSource = readFileSync(join(here, '..', 'server.js'), 'utf8');
const authSessionSource = readFileSync(join(here, '..', 'lib', 'auth-session.js'), 'utf8');
const testCatalogSource = readFileSync(join(here, '..', 'lib', 'test-definitions-bundle.js'), 'utf8');
const discordAuthSource = readFileSync(join(here, '..', 'api', 'auth', 'discord.js'), 'utf8');
const guideIndexSource = readFileSync(join(here, '..', 'lib', 'guide-index.html'), 'utf8');
const testCallsignLimitsSource = scriptSource.match(/^const TEST_CALLSIGN_LIMITS = .*$/m)?.[0] || 'const TEST_CALLSIGN_LIMITS = {};';

/** Extracts a top-level function declaration by name from the app bundle. */
function extract(name) {
  const from = text => {
    const start = text.indexOf(`function ${name}(`);
    if (start === -1) return null;
    let depth = 0;
    let i = text.indexOf('{', start);
    for (; i < text.length; i += 1) {
      if (text[i] === '{') depth += 1;
      else if (text[i] === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    return text.slice(start, i + 1);
  };
  const extracted = from(scriptSource) ?? from(storageSource);
  assert.ok(extracted, `function ${name} not found in script.js or js/storage.js`);
  return extracted;
}

const catalog = ['Test admitere', 'Test transfer', 'Adeverință medicală', 'Test ALS', 'Test SMULS', 'Test MOTO', 'Test PILOT', 'Test parașutiști'];
const definitions = Object.fromEntries(catalog.map(n => [n, { name: n, questions: [] }]));

const names = ['callsignNumber', 'callsignLimitForTest', 'callsignWithinTestLimit', 'bonusTesterCallsign', 'bonusClipboardValues', 'bonusRowGroups', 'normalizeCallsign', 'cooldownPaymentAmount', 'cooldownPaymentMaxDays', 'cooldownPaymentPayerForCallsign', 'cooldownPaymentMessage', 'isAdmissionChecklistReminder', 'testNameFromHash', 'routeFromLocation', 'validSavedRoute', 'isLeadershipUser', 'canReviewAttendance', 'memberIsLeadership', 'leadershipTitleForCallsign', 'automaticTesterTests', 'allowedForUser', 'memberHasTestAccess', 'memberHasGrade', 'memberIsTester', 'memberCanGiveTest', 'docsAssignedTests', 'processedTestGroups', 'processedTestBadgesHtml', 'sortMembers', 'avatarUrlForMember', 'testTagClass', 'gradeGroupFor', 'normalizeGrantBundle', 'plausibleIdentityDetails', 'identityCardCrop', 'memberAccessTests', 'testerAccessHtml', 'profileTestTagsHtml', 'mergeTestDefinitions', 'admissionChecklistHtml', 'admissionConsentHtml', 'admissionChecksComplete', 'motoChecksComplete', 'pilotLicenseChecklistHtml', 'alsChecklistHtml', 'alsChecksComplete', 'alsCaseListHtml', 'smulsChecklistHtml', 'smulsChecksComplete', 'smulsCaseListHtml', 'memberStatus', 'testerFunctionsForDisplay', 'isTestFailed', 'canUseAdmittedVerdict', 'startVerdictButtonCooldown', 'maxWrongForTest', 'cachedUserWithinSession', 'questionItemHtml', 'evaluationStageHtml', 'parseIdentityCardText', 'mergeIdentityCardDetails', 'displayTestName', 'departmentCalendarDate', 'latestCompleteBonusPeriodIndex', 'activeBonusPeriodIndex', 'bonusPeriodFor'];
const srcs = names.map(extract).join('\n');
const pattern = source.match(/^const RESIDENT_TESTER_PATTERN = .*$/m)?.[0] || 'const RESIDENT_TESTER_PATTERN = /TESTER/;';
const normalizeTextSrc = extract('normalizeText');
const escapeHtmlSrc = extract('escapeHtml');
const fullSrc = `${pattern}\nfunction callsignNumber(value) { return Number(String(value).replace(/\\D/g, '')) || 0; }\n${testCallsignLimitsSource}\nfunction isLeadershipUser(user) { if (user?.forceNonLeadershipTest) return false; const cs = callsignNumber(user?.csNum || user?.callsign || user?.callSign); return Boolean(user?.accessLevel === 'leadership' || user?.isConducere || user?.isLeadership || (cs >= 1 && cs <= 20)); }\nfunction isLeadershipRow() { return false; }\nfunction hasLeadershipCallsign(user) { const cs = callsignNumber(user?.csNum || user?.callsign || user?.callSign); return cs >= 1 && cs <= 20; }\nconst AUTH_SCHEMA_VERSION = 6;\nconst coreTests = ['Test admitere', 'Test transfer', 'Adeverință medicală'];\nconst labels = { overview: 'Profilul tău', testers: 'Testeri', statistics: 'Statistica Teste', cooldowns: 'Cooldownuri preluate', bonuses: 'Bonusuri', settings: 'Setări' };\nconst COOLDOWN_PAYMENT_RATES = { RADIO: 25000, BLS: 30000, ALS: 30000, SMULS: 30000, PILOT: 30000, MOTO: 25000, REZIDENTIAT: 35000, PARASUTIST: 30000 };\nconst COOLDOWN_PAYMENT_LABELS = { RADIO: 'RADIO', BLS: 'BLS', ALS: 'ALS', SMULS: 'SMULS', PILOT: 'PILOT', MOTO: 'MOTO', REZIDENTIAT: 'REZIDENTIAT', PARASUTIST: 'PARAȘUTIST' };\nconst admissionRequirements = ['Verificarea ținutei', 'Verificarea tatuajelor faciale', 'Verificarea cazierului', 'Minimum 50 de ore jucate', 'Controlul cu stetoscopul (amănunțit, în salon)', 'Drug-testul'];\nconst BONUS_ANCHOR_UTC = Date.UTC(2026, 8, 21);\nconst BONUS_PERIOD_MS = 14 * 24 * 60 * 60 * 1000;\nconst motoRequirements = ['Grad Medic-Rezident', 'Certificat S.M.U.L.S.', 'Permis Categoria A'];\nconst alsRequirements = ['Verificare BLS', 'Verificare Radio', 'Au trecut minimum 3 zile de la promovarea ultimului test Radio sau BLS', 'Permis categoria B'];\n${normalizeTextSrc}\n${escapeHtmlSrc}\n${srcs}`;
const testSummaryDefinitions = [['Test SMULS'], ['Test MOTO'], ['Test PILOT'], ['Test ALS'], ['Test parașutiști']];
const residentTesterPattern = /TESTER/i;
const leadershipMax = 20;
const load = new Function(
  'catalog',
  'testDefinitions',
  'testSummaryDefinitions',
  'residentTesterPattern',
  'leadershipMax',
  `${fullSrc}\nreturn { callsignNumber, callsignLimitForTest, callsignWithinTestLimit, bonusTesterCallsign, bonusClipboardValues, bonusRowGroups, normalizeCallsign, cooldownPaymentAmount, cooldownPaymentMaxDays, cooldownPaymentPayerForCallsign, cooldownPaymentMessage, isAdmissionChecklistReminder, testNameFromHash, routeFromLocation, validSavedRoute, isLeadershipUser, canReviewAttendance, memberIsLeadership, leadershipTitleForCallsign, automaticTesterTests, allowedForUser, memberHasTestAccess, memberHasGrade, memberIsTester, memberCanGiveTest, docsAssignedTests, processedTestGroups, processedTestBadgesHtml, sortMembers, avatarUrlForMember, testTagClass, gradeGroupFor, testerAccessHtml, profileTestTagsHtml, mergeTestDefinitions, admissionChecklistHtml, admissionConsentHtml, admissionChecksComplete, motoChecksComplete, pilotLicenseChecklistHtml, alsChecklistHtml, alsChecksComplete, alsCaseListHtml, smulsChecklistHtml, smulsChecksComplete, smulsCaseListHtml, memberStatus, testerFunctionsForDisplay, isTestFailed, canUseAdmittedVerdict, startVerdictButtonCooldown, maxWrongForTest, cachedUserWithinSession, questionItemHtml, evaluationStageHtml, parseIdentityCardText, mergeIdentityCardDetails, displayTestName, departmentCalendarDate, latestCompleteBonusPeriodIndex, activeBonusPeriodIndex, bonusPeriodFor, memberAccessTests, plausibleIdentityDetails, identityCardCrop };`,
)(catalog, definitions, testSummaryDefinitions, residentTesterPattern, leadershipMax);

const { callsignNumber, callsignLimitForTest, callsignWithinTestLimit, bonusTesterCallsign, bonusClipboardValues, bonusRowGroups, normalizeCallsign, cooldownPaymentAmount, cooldownPaymentMaxDays, cooldownPaymentPayerForCallsign, cooldownPaymentMessage, isAdmissionChecklistReminder, testNameFromHash, routeFromLocation, validSavedRoute, isLeadershipUser, canReviewAttendance, memberIsLeadership, leadershipTitleForCallsign, automaticTesterTests, allowedForUser, memberHasTestAccess, memberHasGrade, memberIsTester, memberCanGiveTest, docsAssignedTests, processedTestGroups, processedTestBadgesHtml, sortMembers, avatarUrlForMember, testTagClass, gradeGroupFor, testerAccessHtml, profileTestTagsHtml, mergeTestDefinitions, admissionChecklistHtml, admissionConsentHtml, admissionChecksComplete, motoChecksComplete, pilotLicenseChecklistHtml, alsChecklistHtml, alsChecksComplete, alsCaseListHtml, smulsChecklistHtml, smulsChecksComplete, smulsCaseListHtml, memberStatus, testerFunctionsForDisplay, isTestFailed, canUseAdmittedVerdict, startVerdictButtonCooldown, maxWrongForTest, cachedUserWithinSession, questionItemHtml, evaluationStageHtml, parseIdentityCardText, mergeIdentityCardDetails, displayTestName, departmentCalendarDate, latestCompleteBonusPeriodIndex, activeBonusPeriodIndex, bonusPeriodFor, memberAccessTests, plausibleIdentityDetails, identityCardCrop } = load;
const attendanceDisplay = new Function(
  `${extract('escapeHtml')}\n${extract('attendanceLeaveCode')}\n${extract('activityWeekMetrics')}\n${extract('activityWeekCell')}\n${extract('attendanceChartScale')}\nreturn { attendanceLeaveCode, activityWeekMetrics, activityWeekCell, attendanceChartScale };`,
)();
const attendanceTimeDisplay = new Function(
  `${extract('attendanceRoundedTimestamp')}\n${extract('attendanceMinutes')}\n${extract('roundAttendanceMinutes')}\n${extract('attendanceFormatMinutes')}\n${extract('attendanceTime')}\nreturn { attendanceMinutes, attendanceFormatMinutes, attendanceTime };`,
)();
const idleTesterRowsRenderer = new Function(
  'rows',
  'testerGroups',
  'currentFilteredTesters',
  'document',
  `${extract('renderRows')}\nreturn renderRows;`,
)(null, null, () => { throw new Error('Unrendered tester containers must not filter the directory.'); }, { querySelector: () => null });

test('guide loads through the authenticated API with local media and an authorized submenu', () => {
  assert.match(source, /fetch\('\/api\/guide'\)/);
  assert.match(source, /guideDocumentUrl = new URL\('\/assets\/guide\/index\.html', window\.location\.origin\)/);
  assert.match(source, /localGuideAsset = value => \{[\s\S]*resolved\.origin !== window\.location\.origin[\s\S]*resolved\.pathname\.startsWith\('\/assets\/guide\/'\)/);
  assert.doesNotMatch(source, /fetch\(['"]\/assets\/guide\/index\.html/);
  assert.doesNotMatch(source, /GUIDE_CONTENT|Acordarea primului ajutor este foarte importantă/);
  assert.match(source, /guideSections = sectionLabels\.length \? sectionLabels : GUIDE_SECTIONS\.filter/);
  assert.match(source, /submenu\.hidden = window\.history\.state\?\.view !== 'guide'/);
  assert.doesNotMatch(source.match(/document\.querySelector\('#guide-submenu'\)\?\.addEventListener\('click',[\s\S]*?\n\}\);/)?.[0] || '', /hasLeadershipCallsign\(currentUser\)/);
  assert.match(source, /guideLoadError = error\.message/);
  assert.match(serverSource, /assets\/guide\/index\.html/);
  assert.ok(vercelConfig.rewrites.some(rewrite => rewrite.source === '/assets/guide/index.html' && rewrite.destination === '/404.html'));

  assert.match(serverSource, /import\('\.\/api\/guide\.js'\)/);
  const guideApiSource = readFileSync(join(here, '..', 'api', 'guide.js'), 'utf8');
  assert.match(guideApiSource, /fileURLToPath\(new URL\('\.\.\/lib\/guide-index\.html', import\.meta\.url\)\)/);
  assert.equal(vercelConfig.functions['api/**/*.js'].includeFiles, '{lib/guide-index.html,lib/test-definitions-bundle.js}');
  assert.match(guideApiSource, /CERTIFICATE_TRUSA_CONTENT/);
  const demoServer = readFileSync(join(here, '..', 'tests', 'dev-server.mjs'), 'utf8');
  assert.match(demoServer, /url\.pathname === '\/api\/guide'/);
  assert.match(demoServer, /import\('\.\.\/api\/guide\.js'\)/);
});

test('radio code tables fit the existing site layout without hiding their code columns', () => {
  assert.match(guideIndexSource, /class="radio-communication-table"/);
  assert.match(guideIndexSource, /class="radio-assistance-table"/);
  assert.match(styleSource, /\.guide-theme-source \.guide-official-content #coduri-radio table\{[\s\S]*?min-width:0!important[\s\S]*?table-layout:fixed!important/);
  assert.match(styleSource, /\.radio-communication-table th:last-child,[\s\S]*?width:82px!important/);
  assert.match(styleSource, /\.radio-assistance-table th:first-child,[\s\S]*?width:68px!important/);
  assert.doesNotMatch(styleSource, /\.guide-radio-content #coduri-radio h[23]\s*\{[^}]*color:/);
});

test('Vercel bundles guide assets and schedules the two-week summary', () => {
  assert.ok(vercelConfig.functions['api/**/*.js'].includeFiles.includes('lib/guide-index.html'));
  assert.ok(vercelConfig.functions['api/**/*.js'].includeFiles.includes('lib/test-definitions-bundle.js'));
  assert.ok(vercelConfig.crons.some(cron =>
    cron.path === '/api/access/attendance?task=send-bonus-summary' && cron.schedule === '0 20 * * 1'
  ));
});

test('Vercel uses Node 26 and pins object-inspect away from its missing stringWidth helper', () => {
  assert.equal(packageConfig.engines.node, '26.x');
  assert.equal(packageConfig.overrides['object-inspect'], '1.13.4');
  const lockedObjectInspectVersions = Object.entries(packageLock.packages)
    .filter(([path]) => path.endsWith('/object-inspect'))
    .map(([, packageInfo]) => packageInfo.version);
  assert.ok(lockedObjectInspectVersions.length > 0);
  assert.deepEqual([...new Set(lockedObjectInspectVersions)], ['1.13.4']);
});

test('guide navigation handlers are mapped before unsafe inline handlers are removed', () => {
  const cleanup = source.indexOf("document.querySelectorAll('[onclick], [onerror], [onload], [onchange], [oninput], [onmouseover]')");
  for (const action of ['showSection(', 'setJafTab(', 'openJafTab(']) {
    const mapping = source.indexOf(`document.querySelectorAll('[onclick*="${action}"]')`);
    assert.ok(mapping >= 0 && mapping < cleanup, `${action} must be mapped before cleanup`);
  }
  assert.match(source, /event\.target\.closest\('\[data-guide-target\]'\)/);
});

test('Advent Calendar is visible to members and keeps registration restrictions', () => {
  assert.match(indexSource, /id="advent-calendar-nav"[\s\S]*hidden/);
  const permissionsSource = extract('renderAvailableTestsSubmenu');
  const navigationSource = source.match(/function navigateTo\(view, \{ push = true \} = \{\}\) \{[\s\S]*?^\}/m)?.[0] || '';
  const adventViewSource = extract('renderAdventCalendarView');
  assert.match(permissionsSource, /adventCalendarNav\.hidden = !currentUser\?\.discordId/);
  assert.doesNotMatch(permissionsSource, /adventCalendarNav\.hidden = !hasLeadershipCallsign/);
  assert.match(navigationSource, /view === 'advent-calendar' && !currentUser\?\.discordId/);
  assert.doesNotMatch(navigationSource, /view === 'advent-calendar' && !hasLeadershipCallsign/);
  assert.doesNotMatch(adventViewSource, /Test mesaj extragere|advent-test-panel/);
  assert.match(adventCalendarSource, /if \(!member\) return json\(res, 403/);
  assert.doesNotMatch(adventCalendarSource, /preview-winner|send-test/);
  assert.match(adventCalendarSource, /nowMs < new Date\(window\.openAt\)\.getTime\(\)/);
  assert.match(adventCalendarSource, /nowMs >= new Date\(window\.closeAt\)\.getTime\(\)/);
  assert.match(adventCalendarSource, /state\.participants\.some\(participant => participant\.discordId === requesterId\)/);
});

test('only callsigns 001 through 020 receive Advent participant names', () => {
  assert.equal(canViewAdventParticipants(['', '', '001']), true);
  assert.equal(canViewAdventParticipants(['', '', '020']), true);
  assert.equal(canViewAdventParticipants(['', '', '021', '', 'Director']), false);
  assert.equal(canViewAdventParticipants(['', '', '100', '', 'Director']), false);
  assert.match(adventCalendarSource, /canViewParticipants \? \{\s*participantNames: state\.participants\.map\(participant => String\(participant\.name \|\| ''\)\.trim\(\)\)\.filter\(Boolean\)/);
  assert.match(source, /const canViewParticipants = hasLeadershipCallsign\(currentUser\)/);
  assert.match(source, /data-advent-participants aria-expanded="false"/);
  assert.match(source, /participantNames\.map\(participantName => `<li>\$\{escapeHtml\(participantName\)\}<\/li>`\)/);
});

test('Advent participant lists refresh automatically and concurrent signups are serialized', () => {
  assert.match(source, /hasLeadershipCallsign\(currentUser\)\) return;\s*loadAdventCalendar\(true\);\s*\}, 5000\)/);
  assert.match(source, /if \(adventCalendarLoading\) \{\s*adventCalendarRefreshQueued = true;\s*adventCalendarQueuedLiveOnly = adventCalendarQueuedLiveOnly && liveOnly;\s*return;/);
  assert.match(source, /dayData\.registered = true/);
  assert.match(adventCalendarSource, /withAdventRegistrationLock\(date\.year, day, async \(\) => \{/);
  assert.match(adventCalendarSource, /adventRedis\.command\('SET', lockKey, lockToken, 'NX', 'EX', '30'\)/);
  assert.match(adventCalendarSource, /req\.query\?\.view === 'participants'[\s\S]*readAdventStates\(date\.year\)/);
  assert.doesNotMatch(source, /fiecare câștig anterior reduce cumulativ/);
});

test('Vercel Speed Insights loads from the deployed built-in endpoint', () => {
  assert.match(indexSource, /src="\/js\/speed-insights\.js"/);
  assert.match(speedInsightsSource, /\/_vercel\/speed-insights\/script\.js/);
  assert.match(speedInsightsSource, /dataSet\.sdkn|dataset\.sdkn/);
  assert.match(speedInsightsSource, /dataSet\.sdkv|dataset\.sdkv/);
});

test('Discord auth preserves the Discord display name, username, and avatar', () => {
  const mapperSource = discordAuthSource.match(/function mapSheetRowToUser\(row, discordUser\) \{[\s\S]*?^\}/m)?.[0];
  assert.ok(mapperSource, 'mapSheetRowToUser must exist');
  const mapDiscordUser = new Function('accessFor', 'avatarUrl', `${mapperSource}; return mapSheetRowToUser;`)(
    accessFor,
    (discordId, hash) => hash ? `https://cdn.discordapp.com/avatars/${discordId}/${hash}.png` : '',
  );
  const sheetRow = [];
  sheetRow[1] = 'member-id';
  sheetRow[2] = '125';
  sheetRow[3] = 'Department Name';
  sheetRow[4] = 'Medic Specialist';
  sheetRow[5] = 'DMLS';
  sheetRow[10] = 'MOTO';
  const mappedUser = mapDiscordUser(sheetRow, { id: 'discord-id', username: 'discord_user', global_name: 'Discord Display Name', avatar: 'avatar-hash' });
  assert.equal(mappedUser.name, 'Department Name');
  assert.equal(mappedUser.discordDisplayName, 'Discord Display Name');
  assert.equal(mappedUser.discordUsername, 'discord_user');
  assert.equal(mappedUser.avatar, 'https://cdn.discordapp.com/avatars/discord-id/avatar-hash.png');
});

test('tester table uses each member Discord avatar and shared fixed column widths', () => {
  assert.match(source, /function avatarFor\(member\)[\s\S]*?const url = avatarUrlForMember\(member, currentUser\)/);
  assert.match(directorySource, /avatar: avatarUrlForDiscordMember\(discordId, row\[20\], avatarHashes\)/);
  assert.match(source, /tester-name-column/);
  assert.match(source, /<col class="tester-callsign-column"><col class="tester-name-column"[\s\S]*?<th>CALLSIGN<\/th><th>TESTER<\/th>/);
  assert.match(source, /return `<tr><td>\$\{escapeHtml\(normalizeCallsign\(member\.callsign\)\)\}<\/td><td><div class="tester">/);
  assert.match(source, /renderTestersView[\s\S]*testerTableHtml\(group\.members\)/);
  assert.equal(avatarUrlForMember({ discordId: 'self', avatar: '' }, { discordId: 'self', avatar: 'https://cdn.discordapp.com/avatars/self/latest.png' }), 'https://cdn.discordapp.com/avatars/self/latest.png');
  assert.equal(avatarUrlForMember({ discordId: 'other', avatar: 'https://cdn.discordapp.com/avatars/other/saved.png' }, { discordId: 'self', avatar: 'https://cdn.discordapp.com/avatars/self/latest.png' }), 'https://cdn.discordapp.com/avatars/other/saved.png');
});

test('leadership keeps the single general badge even with a specialisation rank', () => {
  // "Manager I.S.U.L.S. | S.M.U.L.S." on functii used to surface a lone
  // Test SMULS badge instead of the green general-access one every leader gets.
  const director = { discordId: '1', callsign: '001', csNum: 1, name: 'Director', functions: 'Manager I.S.U.L.S. | S.M.U.L.S.', grantedTests: [] };
  assert.deepEqual(docsAssignedTests(director), []);
  assert.match(testerAccessHtml(director), /Acces general/);
  assert.doesNotMatch(testerAccessHtml(director), /Test SMULS/);
  assert.deepEqual(badgeLabels(testerAccessHtml(director)), badgeLabels(profileTestTagsHtml(director)));
});

// Only the badge labels, ignoring the profile's remove buttons and wrappers.
function badgeLabels(html) {
  return [...String(html).matchAll(/<span class="tag[^"]*">([^<]*)<\/span>/g)].map(m => m[1].trim());
}

test('leadership general access is displayed as a distinct green badge', () => {
  const accessMarkup = source.match(/function testerAccessHtml\(member\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(source, /if \(!visibleTests\.length\) return isLeadershipUser\(member\) \? '<span class="tag green">Acces general<\/span>'/);
  const stylesheet = readFileSync(join(here, '..', 'style.css'), 'utf8');
  assert.match(stylesheet, /\.tester-access-table td:nth-child\(4\) \.tag\.green\{/);
  assert.match(stylesheet, /body\.dark-mode \.tester-access-table td:nth-child\(4\) \.tag\.green\{/);
});

test('test badges use the requested semantic colors with equal intensity', () => {
  const colors = [
    ['Tester', 'test-tester', 'FF876E'],
    ['Test ALS', 'test-als', 'FAB846'],
    ['Test SMULS', 'test-smuls', 'FF4633'],
    ['Test MOTO', 'test-moto', '33C2FF'],
    ['Test PILOT', 'test-pilot', '843AF2'],
    ['Test parașutiști', 'test-parachutism', 'FAF5F5']
  ];
  const stylesheet = readFileSync(join(here, '..', 'style.css'), 'utf8');
  for (const [testName, className, color] of colors) {
    assert.equal(testTagClass(testName), className);
    assert.match(stylesheet, new RegExp(`\\.test-tag\\.${className}\\s*\\{--test-tag-color:#${color}\\}`, 'i'));
  }
  assert.match(stylesheet, /\.tag\.test-tag\{[^}]*box-shadow:0 0 8px color-mix\(in srgb,var\(--test-tag-color\) 42%,transparent\)/);
});

test('test statistics use the same semantic colors as test badges', () => {
  assert.match(source, /statistics-test-count test-tag \$\{testTagClass\(test\)\}/);
  assert.match(source, /statistics-test-count test-tag \$\{testTagClass\('Tester'\)\}/);
  assert.match(source, /statistics-processed-badge test-tag \$\{colorClass\}/);
  assert.match(source, /const colorClass = testTagClass\(group\.label === 'Tester' \? group\.label : group\.tests\[0\]\)/);
  assert.match(styleSource, /body\.dark-mode \.statistics-test-count\.test-tag \.stat-icon\{[^}]*var\(--test-tag-color\)/);
  assert.match(styleSource, /body\.dark-mode \.statistics-test-count\.test-tag strong\{[^}]*var\(--test-tag-color\)/);
  assert.match(styleSource, /\.statistics-processed-badge\.test-tag\{[^}]*var\(--test-tag-color\)/);
});

test('all members can view the tester directory while only callsigns 001-020 can edit it', () => {
  const loadDirectorySource = source.match(/async function loadDirectory\(\) \{[\s\S]*?^\}/m)?.[0] || '';
  const testerViewSource = source.match(/function renderTestersView\(\) \{[\s\S]*?^\}/m)?.[0] || '';
  assert.match(loadDirectorySource, /testers = directoryMembers\.filter\(member => member\.isTester \|\| memberIsTester\(member\)\)/);
  assert.match(testerViewSource, /const actions = hasLeadershipCallsign\(currentUser\) \?/);
  assert.match(grantsSource, /requesterCallsign < 1 \|\| requesterCallsign > LEADERSHIP_MAX/);
});

test('leadership function edits refresh the tester directory and access roster immediately', () => {
  for (const functionName of ['saveMemberFunctions', 'useDocsMemberFunctions']) {
    const handler = extract(functionName);
    assert.match(handler, /await loadMembersRoom\(\{ force: true \}\)[\s\S]*?await loadDirectory\(\)[\s\S]*?await loadRemoteGrants\(\)/);
  }
});

test('member room omits members without a rank or grade group', () => {
  assert.equal(memberHasGrade({ rank: 'Medic Specialist' }), true);
  assert.equal(memberHasGrade({ gradeGroup: 'Medic Primar' }), true);
  assert.equal(memberHasGrade({ rank: ' ', gradeGroup: '' }), false);
  assert.equal(memberHasGrade({}), false);
  assert.match(source, /departmentMembers\.filter\(member => \{\s*if \(!memberHasGrade\(member\)\) return false;/);
  assert.match(source, /const memberCount = departmentMembers\.filter\(memberHasGrade\)\.length/);
});

test('CVV keeps its label while using the same weekly calculation as CO', () => {
  const { attendanceLeaveCode, activityWeekMetrics, activityWeekCell } = attendanceDisplay;
  assert.equal(attendanceLeaveCode('CVV'), 'CVV');
  assert.equal(attendanceLeaveCode('CCV'), 'CVV');
  assert.equal(attendanceLeaveCode('CO'), 'CO');
  assert.deepEqual(activityWeekMetrics('138/5CVV', 80), activityWeekMetrics('138/5CO', 80));
  assert.match(activityWeekCell('138/5CVV', 80), /\+5 CVV/);
  assert.match(activityWeekCell('138/5CCV', 80), /\+5 CVV/);
  assert.match(activityWeekCell('138/2CO', 80), /\+2 CO/);
  assert.match(activityWeekCell('CVV', 80), />CVV<\/strong>/);
});

test('attendance duration and clock labels round to five minutes', () => {
  const { attendanceMinutes, attendanceFormatMinutes, attendanceTime } = attendanceTimeDisplay;
  const start = Date.parse('2026-01-03T22:50:00Z');
  const end = Date.parse('2026-01-03T23:17:45Z');
  assert.equal(attendanceFormatMinutes(attendanceMinutes({ start, end })), '30 min');
  assert.equal(attendanceTime(start), '00:50');
  assert.equal(attendanceTime(end), '01:20');
  assert.equal(attendanceTime(Date.parse('2026-01-03T22:02:00Z')), '00:00');
  assert.equal(attendanceTime(Date.parse('2026-01-03T22:03:00Z')), '00:05');
  assert.equal(attendanceTime(end, false), '01:17');
  const screenshotStart = Date.parse('2026-01-03T22:03:00Z');
  const screenshotEnd = Date.parse('2026-01-03T22:47:00Z');
  assert.equal(attendanceTime(screenshotStart), '00:05');
  assert.equal(attendanceTime(screenshotEnd), '00:45');
  assert.equal(attendanceFormatMinutes(attendanceMinutes({ start: screenshotStart, end: screenshotEnd })), '40 min');
});

test('tester directory polling avoids filtering when legacy result containers are absent', () => {
  idleTesterRowsRenderer([]);
  assert.match(source, /window\.setInterval\(markPresence, 30000\)/);
});

test('radio code columns stay wide enough for their codes in dark mode', () => {
  const guide = readFileSync(join(here, '..', 'lib', 'guide-index.html'), 'utf8');
  assert.match(guide, /<table class="radio-communication-table"/);
  assert.match(guide, /<table class="radio-assistance-table"/);
  assert.match(guide, /radio-communication-table th:last-child,[\s\S]*?width: 82px !important;[\s\S]*?white-space: nowrap !important/);
  assert.match(guide, /radio-assistance-table th:first-child,[\s\S]*?width: 68px !important;[\s\S]*?white-space: nowrap !important/);
});

test('historical weekly attendance values are treated as already calculated averages', () => {
  const { activityWeekMetrics, activityWeekCell } = attendanceDisplay;
  assert.deepEqual(activityWeekMetrics('131', 80), { leaveDays: 0, average: 131, percentage: 163.75 });
  assert.deepEqual(activityWeekMetrics('182', 80), { leaveDays: 0, average: 182, percentage: 227.5 });
  assert.match(activityWeekCell('131', 80), /activity-history-value is-meets-minimum/);
  assert.match(activityWeekCell('182', 80), /activity-history-value is-meets-minimum/);
  assert.match(activityWeekCell('153/5CO', 80), /Medie 153 min · 191%/);
});

test('historical weekly attendance colors use red below 50%, yellow below 100%, and green from 100%', () => {
  const { activityWeekCell } = attendanceDisplay;
  assert.match(activityWeekCell('39.9', 80), /activity-history-value is-below-minimum/);
  assert.match(activityWeekCell('40', 80), /activity-history-value is-half-minimum/);
  assert.match(activityWeekCell('79.9', 80), /activity-history-value is-half-minimum/);
  assert.match(activityWeekCell('80', 80), /activity-history-value is-meets-minimum/);
});

test('activity directory members open an attendance detail page for department members', () => {
  assert.match(source, /data-activity-member="\$\{escapeHtml\(normalizeCallsign\(member\.callsign\)\)\}"/);
  assert.match(source, /function renderActivityMemberView\(member\)/);
  assert.match(source, /activityWeeksFor\(member\)/);
  assert.match(source, /if \(memberButton && canViewAttendanceRooms\(currentUser\)\)/);
  assert.match(source, /function openActivityMember\(member, \{ push = true, previousView: requestedPreviousView \} = \{\}\)/);
  assert.match(source, /view: 'activity-member', callsign/);
  assert.match(storageSource, /view: 'activity-member', callsign: decodeURIComponent/);
});

test('member profiles and activity table show weekly values from the department sheet', () => {
  assert.match(indexSource, /<section id="profile-attendance"><\/section>/);
  assert.match(source, /function renderAttendanceProfilePanel\(member, \{ loaded = false \} = \{\}\)/);
  assert.match(source, /if \(!member\?\.discordId \|\| \(!canViewAttendanceRooms\(currentUser\) && member\.discordId !== currentUser\?\.discordId\)\) return ''/);
  assert.match(source, /renderAttendanceProfilePanel\(profile, \{\s*loaded: activityDataLoaded/);
  assert.match(source, /renderAttendanceProfilePanel\(member, \{ loaded: activityDataLoaded \}\)/);
  assert.match(source, /async function loadOwnActivityEntries\(\)[\s\S]*?view=attendance/);
  assert.match(source, /async function loadActivityEntries\(\)[\s\S]*?view=activity/);
  assert.match(source, /if \(view === 'overview'\) loadOwnActivityEntries\(\)/);
  assert.match(source, /const headers = activityShowWeeks \? weeks\.map\(week =>/);
  assert.doesNotMatch(source, /data-attendance-manual-form|manual-add|manual-update|manual-delete/);
  const directorySource = readFileSync(join(here, '..', 'api', 'access', 'directory.js'), 'utf8');
  assert.match(directorySource, /attendanceWeeksFromRows/);
  assert.match(directorySource, /const ATTENDANCE_RANGE = process\.env\.GOOGLE_ATTENDANCE_RANGE/);
  assert.match(directorySource, /attendanceWeeks: activityView \? attendanceByCallsign\.get/);
  assert.doesNotMatch(directorySource, /if \(attendanceView && !canReviewAttendance\) return json\(res, 403/);
  assert.match(directorySource, /attendanceMember = members\.find\(row => String\(row\[19\] \|\| ''\)\.trim\(\) === requesterId\)/);
  assert.match(source, /function attendanceChartHtml\(week, title = 'Pontaj săptămânal', targetMinutes = 120\)/);
  assert.match(source, /ULTIMELE 30 DE PONTAJE/);
  assert.match(source, /const recentEntries = \[\.\.\.attendanceEntriesFor\(member\)\]/);
  assert.match(source, /attendance-profile-recent/);
  assert.match(source, /attendance-chart-total/);
  const attendanceApi = readFileSync(join(here, '..', 'api', 'access', 'attendance.js'), 'utf8');
  assert.match(attendanceApi, /req\.query\?\.view === 'own'/);
});

test('attendance sheet sync allows the previous Sunday only on Monday', () => {
  const attendanceSheetSyncAllowed = new Function(
    `${extract('attendanceDayIndex')}\n${extract('attendanceWeekStart')}\n${extract('attendanceAddDays')}\n${extract('attendanceSheetSyncAllowed')}\nreturn attendanceSheetSyncAllowed`
  )();
  assert.equal(attendanceSheetSyncAllowed('2026-03-01', '2026-03-02'), true);
  assert.equal(attendanceSheetSyncAllowed('2026-02-28', '2026-03-02'), false);
  assert.equal(attendanceSheetSyncAllowed('2026-03-01', '2026-03-03'), false);
  assert.equal(attendanceSheetSyncAllowed('2026-03-04', '2026-03-02'), true);
});

test('attendance chart scale follows the member minimum while still fitting higher totals', () => {
  const { attendanceChartScale } = attendanceDisplay;
  assert.equal(attendanceChartScale({ minutes: [20, 0, 0, 0, 0, 0, 0] }, 80), 80);
  assert.equal(attendanceChartScale({ minutes: [80, 0, 0, 0, 0, 0, 0] }, 80), 80);
  assert.equal(attendanceChartScale({ minutes: [20, 0, 0, 0, 0, 0, 0] }, 100), 100);
  assert.equal(attendanceChartScale({ minutes: [20, 0, 0, 0, 0, 0, 0] }, 120), 120);
  assert.equal(attendanceChartScale({ minutes: [130, 0, 0, 0, 0, 0, 0] }, 80), 180);
});

test('attendance loading for the activity directory requests department-wide entries with active view', () => {
  assert.match(source, /loadAttendanceRecords\(true, \{ render: false, view: 'active', dateKey: attendanceDateKey\(Date\.now\(\)\) \}\)/);
  assert.match(source, /data-attendance-action="cancel"/);
  assert.match(source, /Anulează pontaj/);
});

test('sidebar follows the requested navigation order', () => {
  const nav = indexSource.match(/<nav>([\s\S]*?)<\/nav>/)?.[1] || '';
  const itemPositions = [
    'data-view="overview"',
    'data-view="members"',
    'id="attendance-nav"',
    'id="active-attendance-nav"',
    'id="activity-nav"',
    'id="available-tests-toggle"',
    'data-view="testers"',
    'data-view="statistics"',
    'data-view="cooldowns"',
    'id="bonuses-nav"',
    'id="guide-nav"'
  ].map(item => nav.indexOf(item));
  assert.ok(itemPositions.every(position => position >= 0));
  assert.deepEqual(itemPositions, [...itemPositions].sort((first, second) => first - second));
});

test('starting attendance uses the saved response without an extra read request', () => {
  const attendanceEvents = extract('wireAttendanceEvents');
  assert.match(attendanceEvents, /attendanceActionPending \|\| !attendanceRecordsLoaded/);
  assert.match(attendanceEvents, /actionButtons\.forEach\(actionButton => \{ actionButton\.disabled = true; \}\)/);
  assert.match(attendanceEvents, /attendanceOptimisticStart = \{/);
  assert.match(attendanceEvents, /if \(action === 'start'\) refreshAttendanceView\(\)/);
  assert.match(source, /const displayEntries = attendanceOptimisticStart \? \[\.\.\.entries, attendanceOptimisticStart\] : entries/);
  assert.match(source, /attendanceActionPending \|\| Boolean\(attendanceSyncError\)/);
  assert.match(attendanceEvents, /if \(action !== 'start'\) await loadAttendanceRecords\(false, \{ render: false \}\)/);
});

test('activity table uses the available page width without a forced horizontal minimum', () => {
  assert.match(source, /classList\.toggle\('activity-wide', view === 'activity'\)/);
  assert.match(source, /<colgroup><col style="width:19%"><col style="width:6%">/);
  assert.match(source, /tableColumns/);
  assert.match(styleSource, /\.page-wrap\.activity-wide\{width:100%;max-width:none/);
  assert.match(styleSource, /\.activity-wide \.activity-panel \.activity-table-wrap\{overflow-x:hidden;overflow-y:auto\}/);
  assert.match(styleSource, /\.activity-wide \.activity-panel \.activity-table\{width:100%;min-width:0;table-layout:fixed\}/);
  assert.match(styleSource, /\.activity-wide \.activity-panel \.activity-table thead th\.activity-week-header\{min-width:0/);
  assert.match(styleSource, /\.activity-wide \.activity-panel \.activity-table \.activity-history-value\{min-width:0/);
});

test('activity table refreshes preserve page and table scroll positions', () => {
  const table = { scrollTop: 620, scrollLeft: 12 };
  let pageScrollX = 0;
  let pageScrollY = 480;
  const nextTable = { scrollTop: 0, scrollLeft: 0 };
  const viewContent = {
    querySelector: () => table,
    set innerHTML(value) {
      this.rendered = value;
      this.querySelector = () => nextTable;
    }
  };
  const browser = {
    get scrollX() { return pageScrollX; },
    get scrollY() { return pageScrollY; },
    scrollTo({ left, top }) { pageScrollX = left; pageScrollY = top; }
  };
  const render = () => '<section>activity</section>';
  const refresh = new Function(
    'viewContent',
    'window',
    'renderActivityView',
    'applyActivitySearch',
    `${extract('renderActivityViewPreservingScroll')}\nreturn renderActivityViewPreservingScroll;`,
  )(viewContent, browser, render, () => { pageScrollY = 0; });

  refresh();

  assert.equal(viewContent.rendered, '<section>activity</section>');
  assert.equal(nextTable.scrollTop, 620);
  assert.equal(nextTable.scrollLeft, 12);
  assert.equal(pageScrollY, 480);
});

test('member cards group by rank and stack callsign above the name', () => {
  assert.match(directorySource, /joinedAt: String\(row\[9\] \|\| ''\)\.trim\(\)/);
  assert.match(directorySource, /lastUp: String\(row\[8\] \|\| ''\)\.trim\(\)/);
  const memberCard = extract('memberCardHtml');
  assert.match(memberCard, /<span class="member-room-callsign">[\s\S]*?<strong title="\$\{escapeHtml\(memberName\)\}">\$\{escapeHtml\(memberName\)\}<\/strong>/);
  assert.doesNotMatch(memberCard, /member-room-rank/);
  assert.match(source, /<header class="member-grade-heading"><span>\$\{escapeHtml\(group\.label\)\}<\/span><span class="member-grade-count">\$\{group\.members\.length\}<\/span>/);
  assert.match(source, /viewContent\.innerHTML = renderMembersView\(\);\s*renderMemberCards\(\);\s*wireMembersView\(\);/);
  assert.match(styleSource, /\.member-room-identity\{display:flex;align-items:center;justify-content:flex-start;gap:9px;width:190px;max-width:100%;justify-self:center/);
  assert.match(styleSource, /\.member-room-identity strong\{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap/);
  assert.match(styleSource, /\.member-room-name-line\{display:flex;flex:1;flex-direction:column;align-items:flex-start/);
  assert.match(styleSource, /\.member-grade-heading\{display:flex;align-items:center;justify-content:center/);
  assert.match(memberCard, /memberStatusHtml\(member\)[\s\S]*ULTIMUL UP[\s\S]*DATA INTRARE/);
  assert.match(memberCard, /member-room-detail/);
  assert.match(source, /member-room-function-content"><div class="member-function-badges">/);
  assert.doesNotMatch(source, /<span>FUNCȚII<\/span>|Caută după nume, callsign sau funcție|Atribuie funcții|Nicio funcție atribuită/);
  assert.match(source, /<small><b class="activity-callsign">[\s\S]*?<\/b><\/small><strong title="\$\{escapeHtml\(member\.name\)\}">\$\{escapeHtml\(member\.name\)\}<\/strong>/);
  assert.doesNotMatch(source, /class="activity-rank"/);
  assert.match(styleSource, /\.activity-panel \.activity-member-link>span\{display:flex;flex:1;flex-direction:column;align-items:flex-start;justify-content:center;min-height:38px;min-width:0;text-align:left/);
  assert.match(styleSource, /\.activity-panel \.activity-member-link\{gap:10px;width:190px;max-width:100%;margin:0 auto;justify-content:flex-start\}/);
  assert.match(styleSource, /\.activity-panel \.activity-member-link strong\{max-width:100%;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap/);
  assert.match(styleSource, /@media\(max-width:760px\)\{\.activity-wide \.activity-panel \.activity-table-wrap\{overflow-x:auto\}\.activity-wide \.activity-panel \.activity-table\{min-width:1120px\}\}/);
  assert.match(styleSource, /\.activity-panel \.activity-table \.activity-group-row th\{position:static;text-align:center/);
  assert.match(styleSource, /\.member-room-name-line\{display:flex;flex:1;flex-direction:column;align-items:flex-start/);
  assert.match(styleSource, /\.member-room-card\{grid-template-columns:minmax\(190px,1\.1fr\) minmax\(90px,\.55fr\) minmax\(110px,\.65fr\) minmax\(110px,\.65fr\)/);
});

test('admin panel does not show the restore test counts action', () => {
  assert.doesNotMatch(indexSource, /admin-restore-tests|Restaurează Teste/);
  assert.doesNotMatch(source, /restoreTestCounts|admin-restore-tests/);
});

test('Advent repeat winners receive 10% less draw weight per win', () => {
  assert.equal(adventWinnerWeight(0), 1_000_000);
  assert.equal(adventWinnerWeight(1), 900_000);
  assert.equal(adventWinnerWeight(2), 810_000);
  const participants = [{ discordId: 'previous-winner' }, { discordId: 'new-participant' }];
  const selected = weightedAdventWinner(
    participants,
    new Map([['discord:previous-winner', 1]]),
    totalWeight => {
      assert.equal(totalWeight, 1_900_000);
      return 950_000;
    }
  );
  assert.equal(selected.discordId, 'new-participant');
  assert.match(adventCalendarSource, /weightedAdventWinner\(eligibleParticipants, previousWinsByKey\)/);
});

test('Advent leadership may register but is ineligible to win on every day', () => {
  for (let callsign = 1; callsign <= 20; callsign++) {
    const participant = { callsign: String(callsign).padStart(3, '0'), name: `Leader ${callsign}` };
    for (let day = 1; day <= 24; day++) assert.equal(isAdventWinnerEligible(participant, day), false);
  }

  for (const name of ['Marius Mark', 'Antonio Shades', 'Xender NDC', 'Mihail Parvu', 'Erwin Moretti', 'Vlad Samson', 'AlMajdi Tariq']) {
    for (let day = 1; day <= 24; day++) assert.equal(isAdventWinnerEligible({ name }, day), false);
  }

  assert.equal(isAdventWinnerEligible({ callsign: '021', name: 'Medic' }, 2), true);
  assert.equal(isAdventWinnerEligible({ callsign: '400', name: 'Medic' }, 1), false);
});

test('SMULS, Moto, Pilot, and parachutism test pages show their fixed corner logos', () => {
  assert.match(source, /class="panel view-panel\$\{isSmulsTest \? ' smuls-background-panel' : isAlsTest \? ' als-background-panel' : isAdmissionTest/);
  assert.match(source, /document\.body\.classList\.toggle\('smuls-background-mode', testName === 'Test SMULS'\)/);
  assert.match(source, /isSmulsTest \? '<img class="test-corner-logo" src="\/assets\/logo%20smuls%202\.png"/);
  assert.match(source, /: isMotoTest \? '<img class="test-corner-logo" src="\/assets\/moto%202\.png"/);
  assert.match(source, /: isPilotTest \? '<img class="test-corner-logo" src="\/assets\/logo%20pilot\.png"/);
  assert.match(source, /: isParachutismTest \? '<img class="test-corner-logo" src="\/assets\/logo%20parasuta\.png"/);
  const stylesheet = readFileSync(join(here, '..', 'style.css'), 'utf8');
  assert.match(stylesheet, /body\.smuls-background-mode::before\{[^}]*position:fixed;top:81px;left:245px;right:0;bottom:0;z-index:-1;[^}]*opacity:\.2;filter:blur\(2px\)/);
  assert.match(stylesheet, /url\("\/assets\/smuls-background\.png"\)/);
  assert.match(stylesheet, /\.test-corner-logo\{[^}]*position:fixed;right:22px;bottom:18px;z-index:8;width:132px;height:132px;[^}]*mix-blend-mode:screen/);
});

test('ALS and Moto backgrounds stay below the topbar and right of the sidebar', () => {
  assert.match(source, /document\.body\.classList\.toggle\('als-background-mode', testName === 'Test ALS'\)/);
  assert.match(source, /document\.body\.classList\.toggle\('moto-background-mode', testName === 'Test MOTO'\)/);
  assert.match(source, /isAlsTest \? ' als-background-panel' : isAdmissionTest/);
  const stylesheet = readFileSync(join(here, '..', 'style.css'), 'utf8');
  assert.match(stylesheet, /body\.als-background-mode::before\{[^}]*top:81px;left:245px;right:0;bottom:0;[^}]*url\("\/assets\/alsv2\.png"\) center calc\(100% \+ 80px\)\/cover no-repeat;[^}]*opacity:\.2;filter:blur\(2px\)/);
  assert.match(stylesheet, /@media\(max-width:760px\)\{body\.als-background-mode::before\{left:0\}\}/);
  assert.match(stylesheet, /body\.moto-background-mode::before\{[^}]*top:81px;left:245px;right:0;bottom:0;[^}]*url\("\/assets\/moto%20fundal\.png"\) center calc\(100% \+ 80px\)\/cover no-repeat;[^}]*opacity:\.2;filter:blur\(2px\)/);
  assert.match(stylesheet, /@media\(max-width:760px\)\{body\.moto-background-mode::before\{left:0\}\}/);
});

test('callsignNumber strips non-digits and returns 0 for empty', () => {
  assert.equal(callsignNumber('M-007'), 7);
  assert.equal(callsignNumber(7), 7);
  assert.equal(callsignNumber(''), 0);
  assert.equal(callsignNumber(undefined), 0);
  assert.equal(callsignNumber('abc'), 0);
});

test('bonus statistics include leadership and tester callsigns but reject invalid ranges', () => {
  assert.equal(bonusTesterCallsign('M-002'), '002');
  assert.equal(bonusTesterCallsign('M-105'), '105');
  assert.equal(bonusTesterCallsign('M-000'), '');
  assert.equal(bonusTesterCallsign('M-400'), '');
});

test('Discord webhook mention targets only the connected tester ID', () => {
  assert.deepEqual(discordTesterMentionPayload('123456789012345678'), {
    content: '<@123456789012345678>',
    allowed_mentions: { parse: [], users: ['123456789012345678'] }
  });
  assert.deepEqual(discordTesterMentionPayload(''), { allowed_mentions: { parse: [] } });
});

test('only callsigns 001 through 020 can reset test counts', () => {
  assert.equal(canResetTestCounts(['', '', '001']), true);
  assert.equal(canResetTestCounts(['', '', '020']), true);
  assert.equal(canResetTestCounts(['', '', '000']), false);
  assert.equal(canResetTestCounts(['', '', '021']), false);
  assert.equal(canResetTestCounts(['', '', '100', '', 'Director']), false);
});
test('Certifica Trusa is listed and accessible only for callsigns 001 through 020', () => {
  const hasLeadershipCallsign = new Function('callsignNumber', `${extract('hasLeadershipCallsign')}; return hasLeadershipCallsign;`)(accessCallsignNumber);
  assert.equal(hasLeadershipCallsign({ callsign: 'M-001' }), true);
  assert.equal(hasLeadershipCallsign({ callsign: 'M-020' }), true);
  assert.equal(hasLeadershipCallsign({ callsign: 'M-021' }), false);
  const submenuSource = extract('renderAvailableTestsSubmenu');
  const navigationSource = source.match(/function navigateTo\(view,[\s\S]*?^\}/m)?.[0] || '';
  assert.match(submenuSource, /if \(hasLeadershipCallsign\(currentUser\)\)[\s\S]*data-certifica-trusa/);
  assert.match(navigationSource, /view === 'certifica-trusa' && !hasLeadershipCallsign\(currentUser\)/);
  assert.match(source, /function renderCertificaTrusaView\(\)/);
  assert.match(source, /fetch\('\/api\/guide\?section=certifica-trusa'/);
  assert.match(source, /if \(event\.target\.closest\('\[data-certifica-trusa\]'\)\) return navigateTo\('certifica-trusa'\)/);
});
test('attendance rooms are available to all department members but review actions stay restricted', () => {
  const permissionsSource = source.match(/function renderAvailableTestsSubmenu\(\) \{[\s\S]*?^\}/m)?.[0] || '';
  const navigationSource = source.match(/function navigateTo\(view, \{ push = true \} = \{\}\) \{[\s\S]*?^\}/m)?.[0] || '';
  assert.match(permissionsSource, /bonusNav\.hidden = !hasLeadershipCallsign\(currentUser\)/);
  assert.match(permissionsSource, /attendanceNav\.hidden = !currentUser\?\.discordId \|\| !canViewAttendanceRooms\(currentUser\)/);
  assert.match(permissionsSource, /activeAttendanceNav\.hidden = !canViewAttendanceRooms\(currentUser\)/);
  assert.match(permissionsSource, /activityNav\.hidden = !canViewAttendanceRooms\(currentUser\)/);
  assert.match(navigationSource, /view === 'bonuses' && !hasLeadershipCallsign\(currentUser\)/);
  assert.match(navigationSource, /view === 'active-attendance' && !canViewAttendanceRooms\(currentUser\)/);
  assert.match(navigationSource, /view === 'activity' && !canViewAttendanceRooms\(currentUser\)/);
  const testResultsSource = readFileSync(join(here, '..', 'api', 'access', 'test-results.js'), 'utf8');
  assert.match(testResultsSource, /requesterCallsign < 1 \|\| requesterCallsign > 20/);
  assert.match(indexSource, /data-view="attendance"[\s\S]*data-view="active-attendance"[\s\S]*data-view="activity"/);
  const attendanceViewSource = source.match(/function renderAttendanceView\(\) \{[\s\S]*?^\}/m)?.[0] || '';
  const activeAttendanceViewSource = source.match(/function renderActiveAttendanceView\(\) \{[\s\S]*?^\}/m)?.[0] || '';
  assert.doesNotMatch(attendanceViewSource, /Pontaje active în acest moment/);
  assert.match(activeAttendanceViewSource, /<h2>Pontaje<\/h2>/);
  assert.match(activeAttendanceViewSource, /const canReview = canReviewAttendance\(currentUser\)/);
  assert.match(activeAttendanceViewSource, /const actionHeaders = canReview \? '<th>VALIDARE \/ ANULARE<\/th><th>EDITARE<\/th>' : ''/);
  assert.match(activeAttendanceViewSource, /const syncButton = canReview \?/);
  assert.doesNotMatch(activeAttendanceViewSource, /Pontaje active în acest moment|START|Anulează/);
  assert.match(source, /function openAttendanceCancellationDialog\(\{ description, requireReason \}\)/);
  assert.match(source, /openAttendanceCancellationDialog\(\{ description: 'Scrie motivul anulării\./);
  assert.doesNotMatch(source, /window\.prompt\('Scrie motivul anulării pontajului/);
  assert.match(source, /updateAttendanceReview\(targetDiscordId, entryStart, status, reason = ''\)/);
  assert.match(source, /\.\.\.\(action === 'cancel' \? \{ reason \} : \{\}\)/);
  assert.match(source, /function renderActiveAttendanceView\(\)/);
  assert.match(source, /function canViewAttendanceRooms\(user\)/);
  assert.match(source, /function attendanceMinutesForDateClient\(/);
  assert.match(source, /submitAttendanceDocs\('sync-docs-all'/);
});

test('attendance room access resolves callsign from any valid user field', () => {
  const getAttendanceCallsign = new Function('callsignNumber', `${extract('attendanceCallsignNumber')}; return attendanceCallsignNumber;`)(accessCallsignNumber);
  assert.equal(getAttendanceCallsign({ csNum: 0, callsign: 'M-106' }), 106);
  assert.equal(getAttendanceCallsign({ csNum: 700, callsign: 'M-106' }), 106);
  assert.equal(getAttendanceCallsign({ csNum: 700, callsign: 'M-701' }), 701);
});

test('normalizeCallsign pads to three digits', () => {
  assert.equal(normalizeCallsign('7'), 'M-007');
  assert.equal(normalizeCallsign('M-7'), 'M-007');
  assert.equal(normalizeCallsign('abc'), '');
  assert.equal(normalizeCallsign(undefined), '');
});

test('testNameFromHash restores URL-encoded test routes safely', () => {
  assert.equal(testNameFromHash('#test-Test%20MOTO'), 'Test MOTO');
  assert.equal(testNameFromHash('#test-Test%20PILOT'), 'Test PILOT');
  assert.equal(testNameFromHash('#statistics'), '');
  assert.equal(testNameFromHash('#test-%E0%A4%A'), '');
});

test('active page routes restore test and cooldown pages after refresh', () => {
  assert.deepEqual(routeFromLocation('#test-Test%20PILOT'), { view: 'test', testName: 'Test PILOT', previousView: 'overview' });
  assert.deepEqual(routeFromLocation('#cooldowns'), { view: 'cooldowns' });
  assert.deepEqual(validSavedRoute({ view: 'test', testName: 'Test PILOT', previousView: 'cooldowns' }), { view: 'test', testName: 'Test PILOT', previousView: 'cooldowns' });
  assert.equal(validSavedRoute({ view: 'unknown' }), null);
  assert.match(source, /routeFromLocation\(window\.location\.hash\)\s*\|\|\s*validSavedRoute\(readStored\(activeRouteStorageKey\(user\), null\)\)/);
  assert.match(source, /saveActiveRoute\(routeState\)/);
});

test('delayed startup route restoration does not override user navigation', () => {
  const enterAppSource = source.match(/async function enterApp\(user\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(source, /let navigationRevision = 0;/);
  for (const functionName of ['openTesterProfile', 'openTest', 'navigateTo']) {
    const routeFunction = source.match(new RegExp(`function ${functionName}\\([\\s\\S]*?\\n\\}`))?.[0] || '';
    assert.match(routeFunction, /navigationRevision \+= 1;/);
  }
  assert.match(enterAppSource, /const initialNavigationRevision = navigationRevision;/);
  assert.ok(enterAppSource.indexOf('if (navigationRevision !== initialNavigationRevision) return;') > enterAppSource.indexOf('await loadRemoteGrants();'));
});

test('switching test routes replaces the old guide, resets staged UI, and scrolls to the top', () => {
  const openTestSource = source.match(/function openTest\(testName, \{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(openTestSource, /document\.body\.classList\.remove\('smuls-stage-active', 'als-stage-active', 'moto-stage-active', 'pilot-stage-active', 'parachutism-stage-active'\)/);
  assert.match(openTestSource, /viewContent\.innerHTML = buildTestMarkup\(testName, definition, questions\)/);
  assert.match(openTestSource, /window\.scrollTo\(\{ top: 0, left: 0, behavior: 'instant' \}\)/);
  assert.match(openTestSource, /if \(isSameTestRoute && !push\) window\.scrollTo\(\{ top: savedScrollPosition/);
});

test('canceling a test clears saved progress and reopens its initial screen', () => {
  const testEvents = extract('wireTestEvents');
  const cancelHandler = testEvents.match(/document\.querySelector\('#cancel-test'\)\.onclick = async \(\) => \{[\s\S]*?\n  \};/)?.[0] || '';
  assert.match(source, /id="cancel-test"[^>]*>Renunță la test/);
  assert.match(indexSource, /<dialog[^>]*id="test-cancel-dialog"[\s\S]*Continuă testul[\s\S]*Renunță la test/);
  assert.match(source, /function confirmTestCancellation\(\)[\s\S]*dialog\.showModal\(\)/);
  assert.match(cancelHandler, /await confirmTestCancellation\(\)/);
  assert.ok(cancelHandler.indexOf('clearTestProgress(testName)') < cancelHandler.indexOf('openTest(testName)'));
  assert.match(styleSource, /body\.eclipse-theme \.test-cancel-dialog/);
  assert.match(styleSource, /body\.christmas-theme \.test-cancel-dialog/);
});

test('test progress, admission photos, and cooldown form choices persist without restoring payer callsign', () => {
  assert.match(storageSource, /function testProgressStorageKey\(user, testName\)/);
  assert.match(storageSource, /const TEST_PROGRESS_TTL_MS = 8 \* 60 \* 1000/);
  assert.match(storageSource, /updatedAt: Date\.now\(\)/);
  assert.match(storageSource, /Date\.now\(\) - updatedAt > TEST_PROGRESS_TTL_MS/);
  assert.match(storageSource, /filter\(control => control\.type !== 'checkbox' && control\.type !== 'radio'\)/);
  assert.match(storageSource, /control\.checked = false/);
  assert.match(storageSource, /function saveTestProgress\(testName\)/);
  assert.match(storageSource, /async function saveTestProgressPhoto\(testName, fieldId, file\)/);
  assert.match(storageSource, /media: previous\.media \|\| \{\}/);
  assert.match(source, /restoredProgress\?\.media\?\.\[field\.id\]/);
  assert.match(source, /input\.dataset\.restoringProgressPhoto = 'true'/);
  assert.match(storageSource, /function restoreTestProgress\(testName\)/);
  assert.match(source, /saveTestProgressStage\(testName, 'pilot-stage', stageIndex\)/);
  assert.match(source, /restoreSavedStageUI\(restoredProgress\)/);
  for (const stage of ['smuls-cases', 'smuls-offroad', 'als-cases', 'moto-practical', 'parachutism-practical']) {
    assert.ok(source.includes(`'${stage}'`));
  }
  assert.match(storageSource, /function cooldownDraftStorageKey\(user\)/);
  assert.match(source, /id="cooldown-payer-callsign" type="text" value=""/);
  assert.match(source, /id="cooldown-payment-reset"/);
  assert.match(storageSource, /clearCooldownDraft\(\)|function clearCooldownDraft\(\)/);
  assert.doesNotMatch(source, /id="pilot-cooldown"/);
  assert.doesNotMatch(source, /help-btn/);
});

test('test submenu selection clears when navigating away from a test', () => {
  assert.match(source, /window\.history\.state\?\.view === 'test' \? window\.history\.state\.testName : ''/);
  assert.match(source, /saveActiveRoute\(\{ view \}\);\s*renderAvailableTestsSubmenu\(\);/);
});

test('active candidate cooldown is checked across all specialty tests', () => {
  for (const testName of ['Test ALS', 'Test SMULS', 'Test MOTO', 'Test PILOT', 'Test parașutiști']) {
    assert.ok(source.includes(`'${testName}'`));
  }
  assert.match(source, /const activeCooldown = candidateCooldowns\[testName\]/);
  assert.match(source, /startCandidateCooldown\(activeCooldown, expiryDate\)/);
  assert.match(source, /candidateCooldownMessage\)/);
  assert.match(source, /Testarea nu poate continua/);
});

test('candidate lookup matches callsign in column C and returns the name from column D', () => {
  const rows = [['', '', '603', 'Antonio Shades'], ['', '', '604', 'Another Candidate']];
  assert.deepEqual(candidateForCallsign(rows, 'M-603'), { callsign: '603', name: 'Antonio Shades', discordId: '' });
  assert.equal(candidateForCallsign(rows, 'M-999'), null);
  assert.equal(candidateForCallsign(rows, ''), null);
});

test('test history counts are available for all members to leadership', () => {
  assert.match(testResultsSource, /const canViewAllCounts = canResetTestCounts\(member\)/);
  assert.match(testResultsSource, /const visibleCounts = canViewAllCounts \? allCounts : allCounts\.filter/);
  assert.match(testResultsSource, /const visibleProcessedCounts = canViewAllCounts/);
});

test('lifetime history sync failures do not block active test recording or counts', () => {
  assert.match(testResultsSource, /const rows = await withTimeout\(ensureResultsHeader\(sheets\), HISTORY_WRITE_TIMEOUT_MS[\s\S]*?await withTimeout\(syncLifetimeHistory\(sheets, rows\.slice\(1\)\)[\s\S]*?\} catch \(error\) \{\s*console\.error\('Lifetime test history sync failed; active history remains available for recovery:', error\);/);
  assert.match(testResultsSource, /currentRows = await sheetWork;\s*\} catch \(error\) \{\s*historyError = error\.message/);
  assert.match(testResultsSource, /await withTimeout\(Promise\.all\(\[\s*sheets\.spreadsheets\.values\.append/);
  const countSync = testResultsSource.match(/let lifetimeRows;([\s\S]*?)const memberRows = /);
  assert.ok(countSync);
  assert.match(countSync[1], /try \{\s*lifetimeRows = await syncLifetimeHistory\(sheets, rows\.slice\(1\)\);\s*\} catch \(error\) \{\s*console\.error\([\s\S]*?lifetimeRows = \[LIFETIME_HISTORY_HEADER, \.\.\.lifetimeRowsToAppend\(\[LIFETIME_HISTORY_HEADER\], rows\.slice\(1\)\)\];/);
});

test('discord notifications are dispatched in parallel so a slow spreadsheet cannot drop them', () => {
  assert.match(testResultsSource, /const discordNotificationsPromise = admissionDetails\s*\? sendAdmissionNotifications\([\s\S]*?: specialtyDetails\s*\? sendSpecialtyNotification\(/);
  assert.match(testResultsSource, /const discordNotifications = admissionDetails \|\| specialtyDetails \? await discordNotificationsPromise : undefined;/);
  assert.match(testResultsSource, /function withTimeout\(promise, ms, message = 'Operation timed out'\)/);
});

test('test access falls back to department functions when overrides storage fails', () => {
  assert.match(testResultsSource, /let overrides = new Map\(\);\s*try \{\s*overrides = await readFunctionOverrides\(\);\s*\} catch \(error\) \{\s*console\.error\('Member function overrides unavailable; using department row functions:', error\);\s*\}/);
  assert.match(testResultsSource, /functionsForDepartmentRow\(member, overrides\)/);
});

test('cooldown payment model calculates daily rates and formats a Discord mention', () => {
  const member = { callsign: 'M-507', discordId: '123456789', name: 'Cartier Mohammed', rank: 'Brancardier' };
  assert.equal(cooldownPaymentAmount('ALS', 3), 90000);
  assert.equal(cooldownPaymentAmount('RADIO', 3), 75000);
  assert.equal(cooldownPaymentAmount('REZIDENTIAT', 5), 175000);
  assert.equal(cooldownPaymentAmount('BLS', 1), 30000);
  assert.equal(cooldownPaymentAmount('SMULS', 1), 30000);
  assert.equal(cooldownPaymentAmount('PILOT', 1), 30000);
  assert.equal(cooldownPaymentAmount('MOTO', 1), 25000);
  assert.equal(cooldownPaymentAmount('PARASUTIST', 1), 30000);
  assert.equal(cooldownPaymentMaxDays('ALS'), 3);
  assert.equal(cooldownPaymentMaxDays('BLS'), 3);
  assert.equal(cooldownPaymentMaxDays('RADIO'), 3);
  assert.equal(cooldownPaymentMaxDays('PILOT'), 5);
  assert.equal(cooldownPaymentAmount('ALS', 4), null);
  assert.equal(cooldownPaymentAmount('RADIO', 4), null);
  assert.equal(cooldownPaymentAmount('PILOT', 6), null);
  assert.equal(cooldownPaymentAmount('ALS', 0), null);
  assert.equal(cooldownPaymentAmount('UNKNOWN', 3), null);
  assert.match(styleSource, /\.parachutism-photo-grid\{display:grid/);
  const directory = [member, { ...member, callsign: 'M-199' }];
  assert.equal(cooldownPaymentPayerForCallsign('M-507', directory), member);
  assert.equal(cooldownPaymentPayerForCallsign('M-199', directory), directory[1]);
  assert.equal(
    cooldownPaymentMessage(member, 'ALS', 3),
    'CANDIDAT: <@123456789>\nGrad: Brancardier\nCalificare: ALS\nNr. zile: 3\nSuma: 90.000$'
  );
  assert.equal(cooldownPaymentMessage({ ...member, callsign: 'M-007' }, 'ALS', 3), 'CANDIDAT: <@123456789>\nGrad: Brancardier\nCalificare: ALS\nNr. zile: 3\nSuma: 90.000$');
});

test('cooldown qualification picker uses a theme-aware custom menu', () => {
  assert.match(source, /data-cooldown-custom-select/);
  assert.match(source, /role="listbox"/);
  assert.match(source, /data-cooldown-test-option="\$\{value\}"/);
  assert.match(source, /testSelect\.dispatchEvent\(new Event\('change', \{ bubbles: true \}\)\)/);
  assert.match(styleSource, /body\.dark-mode \.cooldown-custom-select-trigger/);
  assert.match(styleSource, /body\.eclipse-theme\.dark-mode \.cooldown-custom-select-menu/);
  assert.match(styleSource, /body\.christmas-theme\.dark-mode \.cooldown-custom-select-trigger/);
});

test('parachutism photos are equal-sized thumbnails that open in the image viewer', () => {
  assert.match(styleSource, /\.parachutism-photo-slot\{[^}]*aspect-ratio:4\/3/);
  assert.match(styleSource, /\.parachutism-photo-slot img\{[^}]*cursor:zoom-in/);
  assert.match(styleSource, /\.view-panel img:not\(\.test-corner-logo\)\{cursor:zoom-in\}/);
  assert.match(source, /IMAGE_VIEWER_TRIGGER_SELECTOR = '\.view-panel img:not\(\.test-corner-logo\)'/);
  assert.match(source, /openImageViewer\(testImage\.currentSrc \|\| testImage\.src, testImage\.alt\)/);
  assert.match(source, /if \(!testImage \|\| testImage\.closest\('\[data-paste-for\]'\)\) return/);
  assert.match(styleSource, /\.cooldown-payment-panel \.cooldown-payment-grid select\{border:1px solid var\(--surface-border\);border-radius:6px;box-shadow:none\}/);
});

test('failed specialty tests set their cooldown expiry dates automatically', () => {
  const now = new Date('2026-10-05T09:00:00.000Z');
  assert.equal(failedTestCooldownExpiry('Test ALS', now), '08.10.2026');
  for (const testName of ['Test SMULS', 'Test MOTO', 'Test PILOT', 'Test parașutiști']) {
    assert.equal(failedTestCooldownExpiry(testName, now), '10.10.2026');
  }
  assert.equal(failedTestCooldownExpiry('Test admitere', now), '');
  assert.match(testResultsSource, /result === 'Respins' \? failedTestCooldownExpiry\(testName\) : ''/);
  const specialtyResultHandler = testResultsSource.match(/if \(Object\.hasOwn\(SPECIALTY_WEBHOOKS, testName\)\) \{[\s\S]*?\n      \}/)?.[0] || '';
  assert.match(specialtyResultHandler, /if \(cooldownExpiry && result === 'Admis'\)/);
  assert.doesNotMatch(specialtyResultHandler, /if \(cooldownExpiry\) \{/);
  assert.match(source, /function parseIdentityCardText\(text\)[\s\S]*?cleanedWords = words\.filter/);
  assert.match(testResultsSource, /range: `\$\{memberSheetRange\}!S\$\{candidateIndex \+ 2\}`/);
  assert.match(testResultsSource, /cooldownLabel\} \$\{cooldownExpiry\}/);
  assert.match(testResultsSource, /if \(result === 'Respins' && cooldownExpiry\) fields\.push\(\{ name: '⏳ Cooldown', value: `Până pe \*\*\$\{cooldownExpiry\}\*\*`/);
});

test('cooldown payer lookup supports any department callsign', () => {
  const row = [];
  row[2] = 'M-507';
  row[3] = 'Cartier Mohammed';
  row[4] = 'Brancardier';
  row[19] = '123456789';
  const otherPayer = [...row];
  otherPayer[2] = 'M-007';
  const noDiscordId = [...row];
  noDiscordId[19] = '';

  assert.deepEqual(cooldownPayersFromRows([row, otherPayer, noDiscordId]), [{
    discordId: '123456789',
    name: 'Cartier Mohammed',
    callsign: 'M-507',
    rank: 'Brancardier'
  }, {
    discordId: '123456789',
    name: 'Cartier Mohammed',
    callsign: 'M-007',
    rank: 'Brancardier'
  }]);
  assert.match(directorySource, /cooldownPayersFromRows\(members\)/);
  assert.match(directorySource, /requesterCallsign >= 1 && requesterCallsign <= 299/);
  assert.match(source, /function canAccessCooldowns\(user\)/);
  assert.match(source, /view === 'cooldowns' && !canAccessCooldowns\(currentUser\)/);
  assert.match(source, /cooldownNav\.hidden = !canAccessCooldowns\(currentUser\)/);
  assert.match(source, /<span aria-hidden="true">M-<\/span><input id="cooldown-payer-callsign"/);
  assert.doesNotMatch(source, /minimum 200/);
  assert.doesNotMatch(source, /callsignNumber\(enteredCallsign\) < 200/);
});

test('column S cooldown parsing supports shared and per-test dates and SMULS variants', () => {
  const now = new Date('2026-10-02T12:00:00.000Z');
  const shared = parseCooldownS('Parasutist / Moto/Pilot 20.10', now);
  assert.equal(shared['Test parașutiști'], shared['Test MOTO']);
  assert.equal(shared['Test MOTO'], shared['Test PILOT']);
  assert.equal(new Date(shared['Test MOTO']).toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest' }), '20.10.2026');
  assert.equal(parseCooldownS('Parașutist 20.10', now)['Test parașutiști'], shared['Test MOTO']);

  const separate = parseCooldownS('moto 10.10 / pilot 12.10 / smuls t 12.10 / smuls p 11.10 / parasutist 10.10', now);
  assert.equal(new Date(separate['Test MOTO']).toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest' }), '10.10.2026');
  assert.equal(new Date(separate['Test PILOT']).toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest' }), '12.10.2026');
  assert.equal(new Date(separate['Test SMULS']).toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest' }), '12.10.2026');
  assert.equal(new Date(separate['Test parașutiști']).toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest' }), '10.10.2026');
  assert.equal(cooldownIsActive(separate, 'Test PILOT', Date.parse('2026-10-11T12:00:00.000Z')), true);
  assert.equal(cooldownIsActive(separate, 'Test PILOT', Date.parse('2026-10-11T21:00:00.000Z')), false);
  const expiresToday = parseCooldownS('pilot 02.10', now);
  assert.equal(cooldownIsActive(expiresToday, 'Test PILOT', now.getTime()), false);
  const monthEnd = parseCooldownS('moto 31.10', now);
  assert.equal(cooldownIsActive(monthEnd, 'Test MOTO', Date.parse('2026-10-30T21:59:59.000Z')), true);
  assert.equal(cooldownIsActive(monthEnd, 'Test MOTO', Date.parse('2026-10-30T22:00:00.000Z')), false);
});

test('separate medical screening panel and its gates are removed', () => {
  assert.doesNotMatch(source, /medicalScreeningHtml|medicalConditionsInText|data-medical-sheet-reviewed|data-medical-condition|data-stethoscope-check|data-medical-rejection/);
  assert.doesNotMatch(source, /certificate-hours-account[^>]+value=/);
  assert.match(source, /admissionChecksComplete\(checks\.map\(check => check\.checked\)\)/);
  assert.match(source, /Rezultat<select id="certificate-medical-status" hidden><option value="Admis">Admis<\/option><option value="Respins">Respins<\/option><\/select>.*data-certificate-result-choice="Admis".*data-certificate-result-choice="Respins"/);
});

test('admission and medical result dropdowns keep blue styling and centered text', () => {
  assert.match(styleSource, /body\.dark-mode select\{color-scheme:dark;-webkit-appearance:auto;appearance:auto;background-color:#0a1128;color:#fff;border:2px solid rgba\(43,140,255,\.55\);border-radius:12px;box-shadow:0 0 12px rgba\(43,140,255,\.3\)\}/);
  assert.match(styleSource, /\.admission-candidate-grid select\{text-align:center;text-align-last:center\}/);
  assert.match(styleSource, /body\.dark-mode #admission-type option,body\.dark-mode #certificate-medical-status option\{text-align:center\}/);
  assert.match(styleSource, /body\.dark-mode #admission-type option,body\.dark-mode #certificate-medical-status option\{background-color:#0a1128;color:#fff;font-weight:700\}/);
  assert.match(styleSource, /body\.dark-mode #admission-type option:checked,body\.dark-mode #certificate-medical-status option:checked,body\.dark-mode #admission-type option:hover,body\.dark-mode #certificate-medical-status option:hover\{background-color:#2b8cff;color:#fff\}/);
  assert.doesNotMatch(styleSource, /body\.dark-mode #admission-type,body\.dark-mode #certificate-medical-status\{border:2px solid transparent/);
});

test('bonus periods follow two-week cycles and include September 21 through October 4', () => {
  assert.deepEqual(bonusPeriodFor(0), { index: 0, from: '2026-09-21', to: '2026-10-04' });
  assert.equal(activeBonusPeriodIndex(new Date('2026-10-02T12:00:00.000Z')), 0);
  assert.equal(activeBonusPeriodIndex(new Date('2026-10-05T00:00:00.000Z')), 1);
  assert.deepEqual(bonusPeriodFor(activeBonusPeriodIndex(new Date('2026-10-05T00:00:00.000Z'))), { index: 1, from: '2026-10-05', to: '2026-10-18' });
  assert.equal(latestCompleteBonusPeriodIndex(new Date('2026-10-04T20:00:00.000Z')), -1);
  assert.equal(latestCompleteBonusPeriodIndex(new Date('2026-10-04T22:00:00.000Z')), 0);
  assert.equal(latestCompleteBonusPeriodIndex(new Date('2026-10-18T22:00:00.000Z')), 1);
});

test('bonus history attributes specialty results to the tester', () => {
  const testerNames = new Map([['tester-discord', 'Tester Name']]);
  assert.deepEqual(bonusEntryFromRow(['tester-discord', '001', 'Test ALS', 'Admis', '2026-10-02T09:00:00.000Z', '210', 'Elena Stan'], testerNames), {
    callsign: '001', testerName: 'Tester Name', testName: 'Test ALS', result: 'Admis', createdAt: '2026-10-02T09:00:00.000Z'
  });
  const legacy = bonusEntryFromRow(['tester-discord', '105', 'Test ALS', 'Admis', '2026-10-02T09:00:00.000Z'], testerNames);
  assert.equal(legacy.callsign, '105');
  assert.equal(legacy.testerName, 'Tester Name');
});

test('saved test definitions inherit newly shipped practical stages and cases', () => {
  const defaults = {
    'Test MOTO': { title: 'MOTO', practicalStage: { title: 'Proba 2', imageSlots: 1, images: [{ label: 'Hartă', url: '/assets/moto-map.png' }] }, questions: [{ text: 'Q' }] },
    'Test SMULS': { cases: [{ title: 'Descarcerare' }], images: [{ url: '/assets/map.png' }] },
    'Test parașutiști': { practical: [
      { name: 'Ușoară', imageSlots: 3, images: [{ url: '/assets/jump1.png' }, { url: '/assets/jump2.png' }, { url: '/assets/jump3.png' }] },
      { name: 'Medie', imageSlots: 2, images: [{ url: '/assets/medium-heli.png' }, { url: '/assets/medium-landing.png' }] },
      { name: 'Dificilă', imageSlots: 3, images: [{ url: '/assets/hard1.png' }, { url: '/assets/hard2.png' }, { url: '/assets/hard3.png' }] }
    ] },
    'Test PILOT': { evaluationStages: [
      { title: 'PROBA 2' },
      { title: 'PROBA 3', imageSlots: 3, images: [{ url: '/assets/one.png' }, { url: '/assets/two.png' }, { url: '/assets/three.png' }] },
      { title: 'PROBA 4', imageSlots: 2 }
    ] }
  };
  const merged = mergeTestDefinitions(defaults, {
    'Test MOTO': { title: 'MOTO personalizat' },
    'Test SMULS': { description: 'Text salvat' },
    'Test parașutiști': { practical: [{ name: 'Ușoară personalizată', images: [] }, { name: 'Medie personalizată', images: [] }, { name: 'Dificilă personalizată', imageSlots: 2, images: [] }] },
    'Test PILOT': { evaluationStages: [{ title: 'Proba 2 salvată' }, { title: 'Proba 3 salvată', imageSlots: 2 }, { title: 'Proba 4 salvată' }] }
  });
  assert.equal(merged['Test MOTO'].title, 'MOTO personalizat');
  assert.deepEqual(merged['Test MOTO'].practicalStage, defaults['Test MOTO'].practicalStage);
  assert.deepEqual(merged['Test MOTO'].questions, defaults['Test MOTO'].questions);
  assert.deepEqual(merged['Test SMULS'].cases, defaults['Test SMULS'].cases);
  assert.deepEqual(merged['Test SMULS'].images, defaults['Test SMULS'].images);
  assert.equal(merged['Test SMULS'].description, 'Text salvat');
  assert.equal(merged['Test parașutiști'].practical.length, 3);
  assert.equal(merged['Test parașutiști'].practical[0].name, 'Ușoară personalizată');
  assert.equal(merged['Test parașutiști'].practical[0].imageSlots, 3);
  assert.deepEqual(merged['Test parașutiști'].practical[0].images.map(image => image.url), ['/assets/jump1.png', '/assets/jump2.png', '/assets/jump3.png']);
  assert.equal(merged['Test parașutiști'].practical[1].imageSlots, 2);
  assert.deepEqual(merged['Test parașutiști'].practical[1].images.map(image => image.url), ['/assets/medium-heli.png', '/assets/medium-landing.png']);
  assert.equal(merged['Test parașutiști'].practical[2].imageSlots, 3);
  assert.equal(merged['Test parașutiști'].practical[2].name, 'Dificilă personalizată');
  assert.equal(merged['Test parașutiști'].practical[2].images.length, 3);
  assert.equal(merged['Test parașutiști'].practical[2].imageSlots, 3);
  assert.equal(merged['Test PILOT'].evaluationStages[1].title, 'Proba 3 salvată');
  assert.equal(merged['Test PILOT'].evaluationStages[1].imageSlots, 3);
  assert.deepEqual(merged['Test PILOT'].evaluationStages[1].images.map(image => image.url), ['/assets/one.png', '/assets/two.png', '/assets/three.png']);
  assert.equal(merged['Test PILOT'].evaluationStages[2].imageSlots, 2);
});

test('isLeadershipUser accepts csNum 1-20 and leadership flags', () => {
  assert.equal(isLeadershipUser({ csNum: 1 }), true);
  assert.equal(isLeadershipUser({ csNum: 15 }), true);
  assert.equal(isLeadershipUser({ csNum: 16 }), true);
  assert.equal(isLeadershipUser({ csNum: 20 }), true);
  assert.equal(isLeadershipUser({ csNum: 21 }), false);
  assert.equal(isLeadershipUser({ csNum: 10 }), true);
  assert.equal(isLeadershipUser({ csNum: 11 }), true);
  assert.equal(isLeadershipUser({ accessLevel: 'leadership', csNum: 900 }), true);
  assert.equal(isLeadershipUser(null), false);
});

test('memberIsLeadership mirrors isLeadershipUser', () => {
  assert.equal(memberIsLeadership({ csNum: 3 }), isLeadershipUser({ csNum: 3 }));
  assert.equal(memberIsLeadership({}), isLeadershipUser({}));
});

test('leadershipTitleForCallsign maps ranges', () => {
  assert.equal(leadershipTitleForCallsign('1'), 'Director General');
  assert.equal(leadershipTitleForCallsign('3'), 'Director Adjunct');
  assert.equal(leadershipTitleForCallsign('6'), 'Medic Inspector');
  assert.equal(leadershipTitleForCallsign('12'), '');
  assert.equal(leadershipTitleForCallsign('10'), 'Medic Chirurg');
  assert.equal(leadershipTitleForCallsign('50'), '');
});

test('allowedForUser returns full catalog for leadership', () => {
  assert.deepEqual(allowedForUser({ csNum: 2 }), catalog);
});

test('allowedForUser filters to known, defined tests only', () => {
  const allowed = allowedForUser({ grantedTests: ['Test MOTO', 'Inventat'] });
  assert.deepEqual(allowed, ['Test MOTO']);
});

test('leadership access lists include matching testers but exclude leadership', () => {
  assert.equal(memberHasTestAccess({ functions: 'TESTER' }, 'Test admitere'), false);
  assert.equal(memberHasTestAccess({ functions: 'A.L.S.' }, 'Test ALS'), false);
  assert.equal(memberHasTestAccess({ grantedTests: ['Test MOTO'] }, 'Test MOTO'), true);
  assert.equal(memberHasTestAccess({ functions: 'A.L.S.' }, 'Test SMULS'), false);
  assert.equal(memberHasTestAccess({ csNum: 2, isLeadership: true, grantedTests: ['Test ALS'] }, 'Test ALS'), false);
});

test('leadership access button label remains the tester count after toggling', () => {
  assert.match(source, /Vezi cine are acces \(\$\{accessibleMembers\.length\}\)/);
  assert.doesNotMatch(source, /Ascunde cine are acces/);
});

test('member status follows the status value from column H', () => {
  assert.equal(statusFromRow(['', '', '', '', '', '', '', 'Activ']), 'Activ');
  assert.equal(statusFromRow(['', '', '', '', '', '', '', 'Inactiv']), 'Inactiv');
  assert.equal(statusFromRow(['', '', '', '', '', '', '', 'Concediu']), 'Concediu');
  assert.equal(statusFromRow(['', '', '', '', '', '', '', 'Co Civil']), 'Co Civil');
  assert.equal(memberStatus({ status: 'Activ', lastSeen: 0 }), 'Activ');
  assert.equal(memberStatus({ status: 'Inactiv', lastSeen: Date.now() }), 'Inactiv');
  assert.equal(memberStatus({ status: 'Concediu' }), 'Concediu');
  assert.equal(memberStatus({ status: 'Co Civil' }), 'Co Civil');
  assert.equal(memberStatus({ status: '' }), 'Inactiv');
});

test('member directory shows only the requested tester specializations', () => {
  assert.equal(testerFunctionsForDisplay({ functions: 'Manager M.M.L.S. | A.L.S. | S.M.U.L.S. | TESTER | MOTO | PILOT | PARASUTIST' }), 'A.L.S. | S.M.U.L.S. | Tester | Moto | Pilot');
  assert.equal(testerFunctionsForDisplay({ functions: 'Manager M.M.L.S.' }), '—');
  assert.equal(testerFunctionsForDisplay({ grantedTests: ['Test parașutiști'] }), 'Test Parasutism');
});

test('parachutism requires a manual grant while leadership keeps full access', () => {
  assert.equal(accessFor(221, 'PARASUTIST', 'Medic Specialist', '').grantedTests.includes('Test parașutiști'), false);
  assert.equal(memberHasTestAccess({ grantedTests: ['Test parașutiști'] }, 'Test parașutiști'), true);
  assert.deepEqual(accessFor(2, '', 'Director Adjunct', '').allowedTests, accessCatalog);
});

test('parachutism access label is displayed as Test Parasutism', () => {
  assert.equal(displayTestName('Test parașutiști'), 'Test Parasutism');
});

test('parachutism theory verdict controls the separate practical panel', () => {
  assert.match(source, /data-parachutism-theory-result="Admis">Admis Test Teoretic/);
  assert.match(source, /data-parachutism-theory-result="Respins">Respins Test Teoretic/);
  assert.match(source, /parachutismPracticalStage[\s\S]*?id="parachutism-practical-stage" hidden/);
  assert.match(source, /practicalStage\.hidden = false/);
  assert.match(source, /parachutismResultStageFlow/);
  assert.match(source, /class="evaluation-stage-image-slot parachutism-photo-slot" role="img" aria-label="Imagine \$\{imageIndex \+ 1\} pentru/);
  assert.match(source, /parachutism-photo-empty">Imagine \$\{imageIndex \+ 1\}/);
  const stylesheet = readFileSync(join(here, '..', 'style.css'), 'utf8');
  assert.doesNotMatch(source, /data-parachutism-photo|encodeTestReferencePhoto/);
  assert.doesNotMatch(stylesheet, /\.parachutism-photo-slot[^}]*cursor:pointer/);
});

test('parachutism requirements, information cards, and jump photo slots are configured', () => {
  const parachutismDefinition = testCatalogSource.split('"Test parașutiști":')[1].split('"Test ')[0];
  assert.match(parachutismDefinition, /"eligibilityCriteria": \[[\s\S]*?Minim Medic Rezident[\s\S]*?Licență Pilot[\s\S]*?"candidateInformation":/);
  assert.doesNotMatch(parachutismDefinition, /Medic-Specialist|Minim Medic Specialist/);
  assert.match(testCatalogSource, /"candidateInformation": \[[\s\S]*?Testarea pentru certificatul de parașutism va conține două probe\./);
  assert.match(testCatalogSource, /"testerInformation": \[[\s\S]*?Filmarea nu trebuie să lipsească\./);
  assert.match(testCatalogSource, /"name": "Săritura ușoară"[\s\S]*?"imageSlots": 3[\s\S]*?"name": "Săritura medie"[\s\S]*?"imageSlots": 2[\s\S]*?"name": "Săritura dificilă"[\s\S]*?"imageSlots": 3/);
  assert.match(testCatalogSource, /"url": "\/assets\/Saritura_Usoara_Aterizare\.png"[\s\S]*?"url": "\/assets\/Saritura_Usoara_Heli\.png"[\s\S]*?"url": "\/assets\/Saritura_Usoara_Pozitie\.png"/);
  assert.match(testCatalogSource, /"name": "Săritura medie"[\s\S]*?"url": "\/assets\/Saritura_Medie_Heli\.png"[\s\S]*?"url": "\/assets\/Saritura_Medie_Aterizare\.png"/);
  assert.match(testCatalogSource, /"name": "Săritura dificilă"[\s\S]*?"url": "\/assets\/Saritura_Grea_Heli\.png"[\s\S]*?"url": "\/assets\/helipad_mediu\.png"[\s\S]*?"url": "\/assets\/Saritura_Usoara_Pozitie\.png"/);
  assert.match(source, /data-parachutism-check/);
  assert.match(source, /parachutism-test-content/);
  assert.doesNotMatch(source, /data-parachutism-photo/);
  assert.match(source, /parachutismInformationHtml/);
});

test('parachutism candidate callsigns are accepted through 399', () => {
  assert.equal(callsignLimitForTest('Test parașutiști'), 399);
  assert.equal(callsignWithinTestLimit('299', 'Test parașutiști'), true);
  assert.equal(callsignWithinTestLimit('300', 'Test parașutiști'), true);
  assert.equal(callsignWithinTestLimit('399', 'Test parașutiști'), true);
  assert.equal(callsignWithinTestLimit('400', 'Test parașutiști'), false);
  assert.equal(callsignWithinTestLimit('0', 'Test parașutiști'), false);
});

test('saved parachutism definitions adopt the shipped eligibility requirements', () => {
  const saved = {
    'Test parașutiști': {
      instructions: 'Grad minim Medic-Specialist',
      eligibilityCriteria: ['Minim Medic Specialist', 'Licență Pilot'],
      testerInformation: ['Verificați gradul minim Medic-Specialist.'],
      questions: [{ text: 'Întrebare personalizată', answer: 'Răspuns' }]
    }
  };
  const bundled = {
    'Test parașutiști': {
      instructions: 'Grad minim Medic-Rezident',
      eligibilityCriteria: ['Minim Medic Rezident', 'Licență Pilot'],
      testerInformation: ['Verificați gradul minim Medic-Rezident.']
    }
  };
  const migrated = applyBundledParachutismRequirements(saved, bundled);
  assert.deepEqual(migrated['Test parașutiști'].eligibilityCriteria, bundled['Test parașutiști'].eligibilityCriteria);
  assert.equal(migrated['Test parașutiști'].instructions, bundled['Test parașutiști'].instructions);
  assert.deepEqual(migrated['Test parașutiști'].testerInformation, bundled['Test parașutiști'].testerInformation);
  assert.deepEqual(migrated['Test parașutiști'].questions, saved['Test parașutiști'].questions);
});

test('non-leadership users receive document specializations, manual grants, and automatic Tester access for callsigns 100-299', () => {
  const assigned = ['Test MOTO'];
  assert.deepEqual(allowedForUser({ allowedTests: accessCatalog, eligibleSpecializations: ['Test ALS'], grantedTests: assigned }), [...assigned, 'Test ALS']);
  assert.deepEqual(allowedForUser({ functions: 'S.M.U.L.S.', grantedTests: [] }), []);
  assert.deepEqual(accessFor(320, 'MOTO', 'Medic Rezident', '').allowedTests, []);
  assert.deepEqual(accessFor(320, 'S.M.U.L.S. | A.L.S.', 'Medic Rezident', '').grantedTests, []);
});

test('callsigns 100-299 automatically receive the Tester bundle, excluding leadership and adjacent ranges', () => {
  assert.deepEqual(automaticCoreTestsForMember(99), []);
  assert.deepEqual(automaticCoreTestsForMember(100, 'Medic Specialist', ''), coreTests);
  assert.deepEqual(automaticCoreTestsForMember(101, 'Medic Primar', ''), coreTests);
  assert.deepEqual(effectiveTestsForMember('', null, 200, 'Medic Specialist'), coreTests);
  assert.deepEqual(effectiveTestsForMember('', null, 201, 'Medic Specialist'), coreTests);
  assert.deepEqual(automaticCoreTestsForMember(299, 'Medic Specialist', ''), coreTests);
  assert.deepEqual(effectiveTestsForMember('', { grantMode: 'override', grantedTests: [] }, 150, 'Medic Specialist'), coreTests);
  assert.deepEqual(accessFor(101, '', 'Medic Primar', '').grantedTests, coreTests);
  assert.deepEqual(automaticCoreTestsForMember(300, 'Medic Specialist', ''), []);
  assert.deepEqual(accessFor(300, '', 'Medic Specialist', '').grantedTests, []);
  assert.deepEqual(automaticCoreTestsForMember(205, 'Director Adjunct', ''), []);
  assert.deepEqual(accessFor(205, '', 'Director Adjunct', '').grantedTests, []);
  assert.deepEqual(allowedForUser({ csNum: 150, grantMode: 'override', grantedTests: [] }), coreTests);
  assert.deepEqual(allowedForUser({ csNum: 4, rank: 'Director Adjunct', grantedTests: [] }), catalog);
  assert.deepEqual(automaticTesterTests({ csNum: 205, isLeadership: true }), []);
  assert.equal(memberIsTester({ csNum: 150, grantMode: 'override', grantedTests: [] }), true);
  assert.equal(memberIsTester({ csNum: 205, grantedTests: [] }), true);
  assert.equal(memberIsTester({ csNum: 205, isLeadership: true, grantedTests: [] }), true);
  assert.deepEqual(memberAccessTests({ csNum: 150, grantMode: 'override', grantedTests: [] }), ['Tester']);
  assert.doesNotMatch(profileTestTagsHtml({ csNum: 150, grantMode: 'override', grantedTests: [] }, true), /data-remove-profile-test="Tester"/);
});

test('leadership alone receives general catalog access', () => {
  assert.deepEqual(accessFor(1, '', 'Medic Inspector', '').allowedTests, accessCatalog);
  assert.deepEqual(accessFor(16, '', 'Medic Chirurg', '').allowedTests, accessCatalog);
  assert.deepEqual(accessFor(20, '', 'Medic Chirurg', '').allowedTests, accessCatalog);
  assert.equal(isLeadership(21, 'Medic Specialist', 'Departamentul Medical'), false);
  assert.deepEqual(allowedForUser({ csNum: 1, grantedTests: [] }), catalog);
  assert.equal(isLeadership(210, 'Medic Specialist', 'Departamentul Medical'), false);
  assert.equal(isLeadership(4, 'Director Adjunct', 'Departamentul Medical'), true);
});

test('H.R. function enables attendance management without leadership test access', () => {
  for (const label of ['H.R.', 'HR', 'Manager HR']) {
    assert.equal(canManageAttendance(label), true);
    assert.equal(accessFor(101, label, 'Medic Specialist', '').canManageAttendance, true);
  }
  assert.equal(canManageAttendance('Resurse Umane'), false);
  assert.equal(canManageAttendance('P.R.'), false);
  assert.deepEqual(accessFor(101, 'H.R.', 'Medic Specialist', '').allowedTests, coreTests);
  assert.equal(canReviewAttendance({ csNum: 101, canManageAttendance: true }), true);
  assert.equal(canReviewAttendance({ csNum: 101, functions: 'H.R.' }), true);
  assert.equal(canReviewAttendance({ csNum: 101, functions: 'Resurse Umane' }), false);
  assert.equal(canReviewAttendance({ csNum: 101 }), false);
});

test('eligible specialization functions restore document-based tests without granting a generic tester role', () => {
  assert.deepEqual(testsForFunctions('TESTER'), []);
  assert.deepEqual(testsForFunctions('TESTER | A.L.S.'), ['Test ALS']);
  assert.deepEqual(testsForFunctions('Manager I.S.U.L.S. | S.M.U.L.S.'), []);
  assert.deepEqual(testsForFunctions('Adjunct I.S.U.L.S. | S.M.U.L.S.'), []);
  assert.deepEqual(normalizeTests(['Test transfer']), ['Test transfer']);
  assert.deepEqual(effectiveTestsForMember('TESTER', { grantMode: 'override', grantedTests: ['Test transfer'] }), ['Test transfer']);
});

test('specialty access is inferred from eligible document functions, with automatic core access only for callsigns 100-299', () => {
  assert.equal(functionsForMember(101, ''), '');
  assert.equal(functionsForMember(230, 'A.L.S.'), 'A.L.S.');
  assert.equal(functionsForMember(205, 'TESTER | MOTO'), 'TESTER | MOTO');
  assert.equal(functionsForMember(300, ''), '');
  assert.deepEqual(accessFor(105, '', 'Medic Primar', '').grantedTests, coreTests);
  assert.deepEqual(accessFor(205, '', 'Medic Specialist', '').grantedTests, coreTests);
});

test('eligible specializations remain suppressed by an explicit leadership override', () => {
  assert.deepEqual(allowedForUser({ eligibleSpecializations: ['Test MOTO'], grantMode: 'override', grantedTests: [] }), []);
});

test('document specializations restore access unless leadership explicitly overrides them', () => {
  assert.deepEqual(effectiveTestsForMember('S.M.U.L.S.', { grantMode: 'override', grantedTests: [] }), []);
  assert.deepEqual(effectiveTestsForMember('S.M.U.L.S.', { grantMode: 'override', grantedTests: ['Test ALS'] }), ['Test ALS']);
  assert.deepEqual(effectiveTestsForMember('S.M.U.L.S.', { grantedTests: ['Test ALS'] }), ['Test SMULS', 'Test ALS']);
  assert.deepEqual(effectiveTestsForMember('S.M.U.L.S.', null), ['Test SMULS']);
  assert.deepEqual(effectiveTestsForMember('S.M.U.L.S.', null, 320, 'Medic Rezident'), ['Test SMULS']);
});

test('explicit grant overrides keep revoked Docs specializations hidden', () => {
  const revoked = { csNum: 320, functions: 'S.M.U.L.S.', grantMode: 'override', grantedTests: [] };
  assert.deepEqual(docsAssignedTests(revoked), []);
  assert.deepEqual(allowedForUser(revoked), []);
  assert.equal(memberCanGiveTest(revoked, 'Test SMULS'), false);
  const restored = { ...revoked, grantedTests: ['Test SMULS'] };
  assert.deepEqual(allowedForUser(restored), ['Test SMULS']);
  assert.equal(memberCanGiveTest(restored, 'Test SMULS'), true);
});

test('document tester specializations reappear in the roster without receiving automatic function assignments', () => {
  assert.deepEqual(docsAssignedTests({ eligibleSpecializations: ['Test MOTO'] }), ['Test MOTO']);
  assert.equal(memberIsTester({ eligibleSpecializations: ['Test MOTO'] }), true);
  assert.equal(memberIsTester({ functions: 'TESTER', grantedTests: [] }), false);
  assert.match(directorySource, /eligibleSpecializations: testsForFunctions\(functions\)/);
});

test('memberIsTester handles missing csNum without NaN', () => {
  assert.equal(memberIsTester({ grantedTests: ['Test MOTO'] }), true);
  assert.equal(memberIsTester({ csNum: 250 }), true);
  assert.equal(memberIsTester({ csNum: 205 }), true);
  assert.equal(automaticTesterTests({ csNum: 205, isLeadership: true }).length, 0);
  assert.equal(memberIsTester({ csNum: 400 }), false);
  assert.equal(memberIsTester({ csNum: 101 }), true);
  assert.equal(memberIsTester({ csNum: 115 }), true);
  assert.equal(memberIsTester({ csNum: 100 }), true);
  assert.equal(memberIsTester({ csNum: 299 }), true);
  assert.equal(memberIsTester({ csNum: 300 }), false);
  assert.equal(memberIsTester({ csNum: 50 }), false);
  assert.equal(memberIsTester({ csNum: 320, functions: 'MOTO' }), false);
  assert.equal(memberIsTester({ csNum: 320, functions: 'AMBULANTA' }), false);
  assert.equal(memberIsTester({ csNum: 340, functions: 'PILOT' }), false);
  assert.equal(memberIsTester({ csNum: 341, functions: 'PILOT' }), false);
  assert.equal(memberIsTester({ functions: 'tester' }), false);
  assert.equal(memberIsTester({}), false);
});

test('function names no longer grant tests without a leadership grant', () => {
  assert.equal(memberCanGiveTest({ functions: 'Manager I.S.U.L.S. | S.M.U.L.S.' }, 'Test SMULS'), false);
  assert.equal(memberCanGiveTest({ functions: 'S.M.U.L.S.' }, 'Test SMULS'), false);
  assert.equal(memberCanGiveTest({ functions: 'A.L.S.' }, 'Test ALS'), false);
  assert.equal(memberCanGiveTest({ functions: 'MOTO' }, 'Test MOTO'), false);
  assert.equal(memberCanGiveTest({ functions: 'PILOT' }, 'Test PILOT'), false);
  assert.equal(memberCanGiveTest({ functions: 'PARASUTIST' }, 'Test parașutiști'), false);
  assert.equal(memberCanGiveTest({ functions: 'MOTO' }, 'Test ALS'), false);
  assert.equal(memberCanGiveTest({ grantedTests: ['Test parașutiști'] }, 'Test parașutiști'), true);
});

test('processed test badges show only assigned tests and aggregate the Tester bundle', () => {
  const tester = { discordId: '105', functions: 'TESTER | A.L.S.', grantedTests: [...coreTests, 'Test ALS'] };
  assert.deepEqual(processedTestGroups(tester), [
    { label: 'Tester', tests: coreTests },
    { label: 'Test ALS', tests: ['Test ALS'] }
  ]);
  const markup = processedTestBadgesHtml(tester, {
    '105': { 'Test admitere': 2, 'Test transfer': 1, 'Adeverință medicală': 3, 'Test ALS': 4, 'Test MOTO': 99 }
  });
  assert.match(markup, /Tester[\s\S]*<strong>6<\/strong>/);
  assert.match(markup, /Test ALS[\s\S]*<strong>4<\/strong>/);
  assert.doesNotMatch(markup, /Test MOTO/);
  const override = { discordId: '220', grantMode: 'override', functions: 'TESTER | A.L.S.', grantedTests: ['Test PILOT'] };
  assert.deepEqual(processedTestGroups(override), [{ label: 'Test PILOT', tests: ['Test PILOT'] }]);
  assert.equal(processedTestBadgesHtml({ discordId: '1', callsign: '001', csNum: 1, grantMode: 'override', grantedTests: ['Test SMULS'] }, {}), '<span class="statistics-no-processed-tests">—</span>');
  assert.match(processedTestBadgesHtml({ discordId: '2', callsign: '002', csNum: 202, forceNonLeadershipTest: true, grantMode: 'override', grantedTests: ['Test SMULS'] }, {}), /Test SMULS/);
  assert.match(processedTestBadgesHtml({ discordId: '3', callsign: '003', csNum: 203, forceNonLeadershipTest: true, grantMode: 'override', grantedTests: ['Test SMULS'] }, {}), /Test SMULS/);
  assert.match(source, /<th>TESTE PROCESATE<\/th>/);
  assert.match(source, /class="outline site-guide-frame statistics-tests-toggle"/);
});

test('test form ignores concurrent submissions while a result is being saved', () => {
  const handler = source.match(/let testFormSubmissionInProgress = false;\s*const form = document\.querySelector\('#test-form'\); if \(form\) form\.onsubmit = async event => \{([\s\S]*?)\n  \};/)?.[1] || '';
  assert.match(handler, /event\.preventDefault\(\);\s*if \(testFormSubmissionInProgress\) return;\s*testFormSubmissionInProgress = true;/);
  assert.match(handler, /finally \{\s*if \(submissionButton\) \{[\s\S]*?submissionButton\.textContent = submissionButtonLabel;\s*\}\s*testFormSubmissionInProgress = false;\s*\}/);
});

test('Discord notifications remain available when Google history saving fails', () => {
  assert.match(testResultsSource, /historySaved = false;/);
  assert.match(testResultsSource, /historySaved,\s*historyError/);
  assert.match(testResultsSource, /if \(historySaved && specialtyDetails && specialtyNotification\)/);
  assert.match(source, /if \(payload\.historySaved !== false\)/);
  assert.match(source, /function testRunNotificationStatus\(saved\)/);
  assert.match(source, /Mesajul Discord a fost trimis, dar numărătoarea nu s-a salvat/);
});

test('reset clears active counts without erasing lifetime tester counts', () => {
  const resetHandler = testResultsSource.match(/if \(req\.body\?\.action === 'reset-counts'\) \{[\s\S]*?return json\(res, 200, \{ success: true, cleared:/)?.[0] || '';
  assert.match(resetHandler, /values\.clear\([\s\S]*!A2:I/);
  assert.match(resetHandler, /setTestCountResetAt\(sheets, resetAt\)/);
  assert.doesNotMatch(resetHandler, /lifetimeTitle|TEST_LIFETIME/);
  assert.match(testResultsSource, /lifetimeTestCounts\(currentLifetimeRows, resetAt\)/);
  assert.match(testResultsSource, /withMedicalCertificateCounts\(\[\.\.\.counts\.values\(\)\], certificateRows, resetAt\)/);
  assert.match(testResultsSource, /processedCounts: visibleProcessedCounts/);
  const devServerSource = readFileSync(join(here, '..', 'tests', 'dev-server.mjs'), 'utf8');
  assert.match(devServerSource, /testResults\.length = 0/);
  assert.doesNotMatch(devServerSource, /testResults\.length = 0; lifetimeTestResults\.length = 0/);
});

test('lifetime archive import is not exposed in the site UI', () => {
  assert.doesNotMatch(indexSource, /admin-import-lifetime-tests|Importă Testele din Arhivă/);
  assert.doesNotMatch(source, /importLifetimeTestCounts|import-lifetime-counts/);
  assert.match(testResultsSource, /action === 'import-lifetime-counts'[\s\S]*canResetTestCounts\(member\)/);
  assert.match(testResultsSource, /lifetimeRowsForCurrentMembers\(lifetimeRows, memberRows\)/);
  assert.match(testResultsSource, /setTestCountResetAt\(sheets, ''\)/);
});

test('sortMembers places leadership first, then by csNum', () => {
  const sorted = sortMembers([{ csNum: 250 }, { csNum: 20 }, { csNum: 5 }]).map(m => m.csNum);
  assert.deepEqual(sorted, [5, 20, 250]);
});

test('gradeGroupFor splits conducere, primari and specialisti', () => {
  assert.equal(gradeGroupFor(1), 'Conducerea departamentului');
  assert.equal(gradeGroupFor(10), 'Conducerea departamentului');
  assert.equal(gradeGroupFor(15), 'Conducerea departamentului');
  assert.equal(gradeGroupFor(16), 'Conducerea departamentului');
  assert.equal(gradeGroupFor(20), 'Conducerea departamentului');
  assert.equal(gradeGroupFor(21), '');
  assert.equal(gradeGroupFor(101), 'Medici Primari (101-115)');
  assert.equal(gradeGroupFor(115), 'Medici Primari (101-115)');
  assert.equal(gradeGroupFor(116), '');
  assert.equal(gradeGroupFor(201), 'Medici Specialisti (201-230)');
  assert.equal(gradeGroupFor(230), 'Medici Specialisti (201-230)');
  assert.equal(gradeGroupFor(231), '');
});

test('admission test unlocks only after all six requirements are checked', () => {
  assert.equal(admissionChecksComplete([true, true, true, true, true, false]), false);
  assert.equal(admissionChecksComplete([true, true, true, true, true, true]), true);
  assert.equal(admissionChecksComplete([true, true, true, true, true]), false);
});

test('admission assigned callsign displays and submits the M- prefix automatically', () => {
  assert.match(source, /Callsign atribuit<span class="cooldown-callsign-input"><span aria-hidden="true">M-<\/span><input id="candidate-callsign"[^>]*inputmode="numeric"/);
  assert.match(source, /const candidateCallsign = normalizeCallsign\(document\.querySelector\('#candidate-callsign'\)\.value\)/);
});

test('Transfer places the six shared pre-test criteria after uploads and gates the questions', () => {
  const markup = admissionChecklistHtml();
  for (const criterion of ['Verificarea ținutei', 'Verificarea tatuajelor faciale', 'Verificarea cazierului', 'Minimum 50 de ore jucate', 'Controlul cu stetoscopul', 'Drug-testul']) assert.ok(markup.includes(criterion));
  assert.match(admissionConsentHtml(), /Sunteți de acord să respectați toate reglementările și procedurile stabilite de către Departamentul Medical Los Santos și să vă asumați în totalitate responsabilitatea pentru eventualele repercusiuni care pot decurge din nerespectarea acestora\?/);
  assert.match(admissionConsentHtml(), /class="admission-consent site-guide-frame"/);
  assert.match(source, /<div class="admission-test-layout">\$\{candidateDetails\}<div class="admission-section-divider" aria-hidden="true"><\/div>\$\{admissionConsentHtml\(\)\}<div class="admission-section-divider" aria-hidden="true"><\/div>\$\{admissionChecks\}/);
  assert.match(source, /const transferChecks = isTransferTest \? admissionChecklistHtml\(\) : ''/);
  assert.match(source, /isAdmissionTest \? admissionLayout : candidateDetails/);
  assert.match(source, /isAdmissionTest \? '' : admissionChecks/);
  assert.match(source, /isAdmissionTest \|\| isTransferTest \|\| isMotoTest \|\| isSmulsTest \|\| isAlsTest/);
  assert.match(source, /isAdmissionTest \|\| isTransferTest\)/);
});

test('Moto test unlocks only after all three prerequisites are checked', () => {
  assert.equal(motoChecksComplete([true, true, false]), false);
  assert.equal(motoChecksComplete([true, true, true]), true);
  assert.equal(maxWrongForTest('Test MOTO', 2), 2);
});

test('ALS test requires BLS, Radio, three days, and category B checks', () => {
  assert.equal(alsChecksComplete([true, true, true]), false);
  assert.equal(alsChecksComplete([true, true, true, true]), true);
  const markup = alsChecklistHtml();
  for (const requirement of ['Verificare BLS', 'Verificare Radio', 'minimum 3 zile', 'Permis categoria B']) assert.ok(markup.toLowerCase().includes(requirement.toLowerCase()));
  assert.match(source, /const isStagedTest = \[[^\]]*'Test ALS'/);
  assert.match(source, /const isAlsTest = testName === 'Test ALS'/);
});

test('ALS case accordions include all four requested scenarios and interaction counts', () => {
  const markup = alsCaseListHtml([{ title: 'Cazul 1', description: 'Fractură', minimumMe: 13, steps: ['/me stabilizează pacientul'] }]);
  const alsDefinition = testCatalogSource.split('"Test ALS":')[1].split('"Test parașutiști":')[0];
  assert.match(markup, /<details class="als-case" open>/);
  assert.match(markup, /Fractură/);
  assert.match(markup, /13 \/me-uri/);
  assert.match(markup, /\/me-uri orientative/);
  assert.match(markup, /Admis ALS/);
  assert.match(markup, /Respins ALS/);
  for (const expectedCase of ['accident de motociclet', 'șoc anafilactic', 'benzinărie', 'barcă']) assert.ok(alsDefinition.toLowerCase().includes(expectedCase.toLowerCase()));
  assert.match(alsDefinition, /"minimumMe": 13[\s\S]*?"minimumMe": 13[\s\S]*?"minimumMe": 14[\s\S]*?"minimumMe": 18/);
  assert.doesNotMatch(alsDefinition, /questions:/);
});

test('S.M.U.L.S. unlocks after its four prerequisites are checked', () => {
  assert.equal(smulsChecksComplete([true, true, true]), false);
  assert.equal(smulsChecksComplete([true, true, true, true]), true);
  const markup = smulsChecklistHtml();
  for (const requirement of ['Verificare test teoretic', 'Licență Navală', 'Permis Categoria B', 'Mașina Stalker full tunată']) assert.ok(markup.includes(requirement));
  assert.match(source, /isAdmissionTest \|\| isTransferTest \|\| isMotoTest \|\| isSmulsTest \|\| isAlsTest \|\| isParachutismTest/);
  assert.match(source, /const gatedQuestionForm = \(isAdmissionTest \|\| isTransferTest \|\| isMotoTest \|\| isSmulsTest \|\| isAlsTest \|\| isParachutismTest \|\| isPilotTest\)/);
});

test('S.M.U.L.S. case list expands each descarceration and reserves two images', () => {
  const markup = smulsCaseListHtml([{ title: 'Descarcerare demo', steps: ['/me verifică zona'] }]);
  assert.match(markup, /<details class="smuls-case">/);
  assert.match(markup, /Descarcerare demo/);
  assert.equal((markup.match(/class="smuls-case-image-slot"/g) || []).length, 2);
  assert.ok(markup.indexOf('smuls-descarceration-images') > markup.indexOf('</details>'));
  const caseMarkup = markup.slice(markup.indexOf('<details'), markup.indexOf('</details>') + '</details>'.length);
  assert.doesNotMatch(caseMarkup, /smuls-case-image-slot/);
  assert.match(markup, /Admis Descarcerare/);
  assert.match(markup, /Respins Descarcerare/);
  for (const file of ['server.js', 'tests/dev-server.mjs']) {
    const server = readFileSync(join(here, '..', file), 'utf8');
    assert.match(server, /decodeURIComponent\(url\.pathname\)/);
    assert.match(server, /'\.png': 'image\/png'/);
  }
  const imageMarkup = smulsCaseListHtml([{ title: 'Descarcerare demo', steps: [] }], [
    { label: 'Locație', url: '/assets/Poza_Locatie.png' },
    { label: 'Autospeciale', url: '/assets/Poza_Pozitie_Masini.png' }
  ]);
  assert.deepEqual([...imageMarkup.matchAll(/<img src="([^"]+)"/g)].map(match => match[1]), ['/assets/Poza_Locatie.png', '/assets/Poza_Pozitie_Masini.png']);
  assert.match(testCatalogSource, /"descarcerationImages": \[[\s\S]*?"url": "\/assets\/Poza_Locatie\.png"[\s\S]*?"url": "\/assets\/Poza_Pozitie_Masini\.png"/);
  assert.match(source, /smuls-stage-active/);
});

test('Moto and Pilot staged practical content is present in test definitions', () => {
  const alsDefinition = testCatalogSource.split('"Test ALS":')[1].split('"Test parașutiști":')[0];
  assert.match(alsDefinition, /"minimumMe": 13[\s\S]*?"minimumMe": 13[\s\S]*?"minimumMe": 14[\s\S]*?"minimumMe": 18/);
  for (const scenario of ['accident de motocicletă', 'șoc anafilactic', 'explozii la o benzinărie', 'căzut din barcă']) assert.ok(alsDefinition.includes(scenario));
  assert.doesNotMatch(alsDefinition, /questions:/);
  assert.match(testCatalogSource, /"practicalStage":[\s\S]*?5:40 minute \(MOTO/);
  assert.match(testCatalogSource, /"Test SMULS":[\s\S]*?"maxWrong": 2/);
  assert.match(testCatalogSource, /5:45 min/);
  assert.match(testCatalogSource, /06:00 min/);
  assert.match(testCatalogSource, /Candidatul nu va depăși limita de 60 km\/h/);
  assert.match(testCatalogSource, /"candidateBriefing":[\s\S]*?Testul conține 2 probe[\s\S]*?contra timp[\s\S]*?fără a-l pierde din vizor/);
  assert.match(testCatalogSource, /"title": "Proba 2: Proba Practică"[\s\S]*?5:40 minute \(MOTO\) \(fără zăpadă\)[\s\S]*?7:00 minute \(ATV\) \(cu zăpadă\)[\s\S]*?"imageSlots": 1/);
  assert.match(testCatalogSource, /"title": "Proba 2: Proba Practică"[\s\S]*?"url": "\/assets\/Traseu_test_moto_poza_harta\.png"/);
  assert.match(testCatalogSource, /PROBA 2: Locațiile Pacific/);
  assert.match(testCatalogSource, /Buckingham Swift[\s\S]*?3, 2, 1, START[\s\S]*?30 de secunde/);
  assert.match(testCatalogSource, /"title": "PROBA 3: Proba de îndemânare și pick-up"[\s\S]*?Paleto[\s\S]*?"imageSlots": 3/);
  assert.match(testCatalogSource, /"url": "\/assets\/Proba_3_test_pilot\.png"[\s\S]*?"url": "\/assets\/Proba_3_test_pilot_poza_2\.png"[\s\S]*?"url": "\/assets\/Proba_3_test_pilot_poza_3\.png"/);
  assert.match(testCatalogSource, /PROBA 4: Pick-Up de pe Chilliad[\s\S]*?"imageSlots": 3[\s\S]*?"url": "\/assets\/Proba_4_test_pilot_poza_joc_1\.png"[\s\S]*?"url": "\/assets\/Proba_4_test_pilot_poza_joc_2\.png"[\s\S]*?"url": "\/assets\/Proba_4_test_pilot_poza_harta\.png"/);
});

test('Pilot certification description and instructions share one intro box', () => {
  assert.match(source, /const introBoxClass = testName === 'Test PILOT' \? 'pilot-intro-box' : isMotoTest \? 'moto-intro-box' : isSmulsTest \? 'smuls-intro-box' : 'als-intro-box'/);
  assert.match(source, /const testIntro = isTransferTest \|\| isMedicalCertificate \? '' : isStagedTest \? `<div class="\$\{introBoxClass\}">\$\{descriptionMarkup\}\$\{instructions\}<\/div>`/);
  assert.match(source, /const rawDescription = isAdmissionTest\s*\? String\(definition\.description \|\| ''\)\.replace\(admissionPromotionText, ''\)\.trim\(\)\s*: definition\.description/);
  assert.match(source, /const description = isParachutismTest \|\| isAdmissionChecklistReminder\(rawDescription\) \? '' : rawDescription/);
  assert.match(source, /const guideBody = sideBySideGuide[\s\S]*test-guide-columns[\s\S]*test-guide-information/);
});

test('admission checklist reminder is hidden without suppressing unrelated descriptions', () => {
  assert.equal(isAdmissionChecklistReminder('Verifică ținuta, tatuajele faciale, cazierul, minimum 50 de ore, controlul cu stetoscopul și drug-testul înainte de proba teoretică.'), true);
  assert.equal(isAdmissionChecklistReminder('Verifica tinuta, tatuajele faciale, cazierul, minimum 50 de ore, controlul cu stetoscopul si drug-testul inainte de proba teoretica'), true);
  assert.equal(isAdmissionChecklistReminder('Certificarea Pilot are 4 probe.'), false);
});

test('Pilot license checkbox is required to unlock and submit theory', () => {
  assert.match(pilotLicenseChecklistHtml(), /Licență Pilot/);
  assert.match(pilotLicenseChecklistHtml(), /data-pilot-license-check/);
  assert.match(source, /const pilotLicenseCheck = isPilotTest \? pilotLicenseChecklistHtml\(\) : ''/);
  assert.match(source, /const guideCriteria = `\$\{candidateIdentityBeforeChecks\}\$\{pilotLicenseCheck\}\$\{stagedCandidateSummary\}/);
  assert.match(source, /testContent\.hidden = !candidateComplete \|\| !licenseVerified/);
  assert.match(source, /pilotLicenseCheck\?\.addEventListener\('change', refreshPilotTheoryGate\)/);
  assert.match(source, /if \(isPilotTest && !document\.querySelector\('\[data-pilot-license-check\]'\)\?\.checked\)/);
});

test('every test page omits the permanent-access subtitle and places access controls in its header', () => {
  assert.doesNotMatch(source, /Acces permanent pentru testerul conectat/);
  assert.match(source, /class="test-guide-header-actions">\$\{testAccessControl\}/);
  assert.match(source, /const headerActions = `<div class="test-guide-header-actions">/);
  assert.match(source, /const testAccessControl = testAccessMarkup\(testName\)/);
  assert.match(source, /function testAccessMarkup\(testName\) \{\s*if \(!isLeadershipUser\(currentUser\)\) return ''/);
});

test('Moto uses direct theory verdict buttons, a header access control, and a practical stage verdict', () => {
  assert.match(source, /data-moto-theory-result="Admis">Admis Proba Teoretică/);
  assert.match(source, /data-moto-theory-result="Respins">Respins Proba Teoretică/);
  assert.match(source, /testName === 'Test PILOT' \? 'pilot-intro-box' : isMotoTest \? 'moto-intro-box' : isSmulsTest \? 'smuls-intro-box' : 'als-intro-box'/);
  assert.match(source, /const headerActions = `<div class="test-guide-header-actions">\$\{testAccessControl\}/);
  assert.match(source, /\{ result: 'Admis', text: 'Admis Proba 2' \}/);
  assert.match(source, /\{ result: 'Respins', text: 'Respins Proba 2' \}/);
});

test('S.M.U.L.S. access control is placed in the test header', () => {
  assert.match(source, /const headerActions = `<div class="test-guide-header-actions">\$\{testAccessControl\}/);
});

test('ALS case completion uses the existing Discord result submission path', () => {
  assert.match(source, /const finishAlsTest = async/);
  assert.match(source, /recordTestRun\(testName, finalResult, \{ candidateCallsign, candidateName \}\)/);
  assert.match(source, /data-als-result="Admis">Admis ALS/);
  assert.match(source, /data-als-result="Respins">Respins ALS/);
  assert.match(source, /als-stage-active/);
});

test('Moto candidate fields render before checks while remaining outside the gated quiz', () => {
  assert.match(source, /const candidateIdentityBeforeChecks = isMotoTest \|\| isSmulsTest \|\| isAlsTest \|\| isParachutismTest \|\| isPilotTest \? candidateIdentityFields : ''/);
  assert.match(source, /const candidateIdentityInQuiz = isMotoTest \|\| isSmulsTest \|\| isAlsTest \|\| isParachutismTest \|\| isPilotTest \? '' : candidateIdentityFields/);
  assert.match(source, /const guideCriteria = `\$\{candidateIdentityBeforeChecks\}\$\{pilotLicenseCheck\}\$\{stagedCandidateSummary\}\$\{alsChecks\}\$\{motoChecks\}\$\{smulsChecks\}\$\{parachutismChecks\}`/);
  assert.match(source, /class="test-guide-criteria">\$\{guideCriteria\}/);
  assert.match(source, /class="question-list">\$\{candidateIdentityInQuiz\}/);
});

test('evaluation stage cards include conditions and explicit pass/fail actions', () => {
  const markup = evaluationStageHtml({ title: 'Proba 2', paragraphs: ['Detaliu'], conditions: ['Condiție'] }, [
    { result: 'Admis', text: 'Admis Proba 2' },
    { result: 'Respins', text: 'Respins Proba 2' }
  ]);
  assert.match(markup, /Proba 2/);
  assert.match(markup, /Condiție/);
  assert.match(markup, /Admis Proba 2/);
  assert.match(markup, /Respins Proba 2/);
  assert.match(markup, /evaluation-verdict-admitted/);
  assert.match(markup, /evaluation-verdict-rejected/);
});

test('Pilot verdict buttons isolate the current stage and use distinct verdict styles', () => {
  assert.match(source, /data-pilot-theory-result="Admis">Admis Proba Teoretică/);
  assert.match(source, /data-pilot-theory-result="Respins">Respins Proba Teoretică/);
  assert.match(source, /pilot-stage-active/);
  assert.match(source, /stageFlow\.replaceChildren\(\)/);
});

test('evaluation stage cards render three right-side image placeholders when requested', () => {
  const markup = evaluationStageHtml({ title: 'PROBA 3', imageSlots: 3, images: [
    { label: 'Imagine 1', url: '/assets/first.png' },
    { label: 'Imagine 2', url: '/assets/second.png' },
    { label: 'Imagine 3', url: '/assets/third.png' }
  ] }, []);
  assert.match(markup, /evaluation-stage-card has-image-slots/);
  assert.match(markup, /aria-label="Imagine 1"/);
  assert.match(markup, /aria-label="Imagine 2"/);
  assert.match(markup, /aria-label="Imagine 3"/);
  assert.deepEqual([...markup.matchAll(/<img src="([^"]+)"/g)].map(match => match[1]), ['/assets/first.png', '/assets/second.png', '/assets/third.png']);
  const motoMarkup = evaluationStageHtml({ title: 'Proba 2', imageSlots: 1 }, []);
  assert.match(motoMarkup, /style="--image-slot-count:1"/);
  assert.match(motoMarkup, /Imagine 1/);
  assert.match(styleSource, /\.view-panel\.pilot-background-panel \.evaluation-stage-card \.evaluation-stage-copy\{color:#fff;font-weight:700\}/);
});

test('dark-mode borders retain the neon colors without continuous panel animations', () => {
  assert.match(styleSource, /body\.dark-mode\{[^}]*--neon-red:#ff2d3d;--neon-blue:#2b8cff/);
  assert.match(styleSource, /conic-gradient\(from var\(--guide-border-angle\),var\(--neon-red\),var\(--neon-blue\),var\(--neon-red\),var\(--neon-blue\),var\(--neon-red\)\)/);
  assert.doesNotMatch(styleSource, /--neon-red:var\(--neon-blue\)/);
  assert.match(styleSource, /body\.dark-mode \.panel,[\s\S]*?body\.dark-mode \.site-guide-frame,[\s\S]*?\.site-guide-frame\{animation:none!important\}/);
});

test('overview includes a centered animated heartbeat trace', () => {
  assert.match(indexSource, /class="heartbeat-monitor" aria-hidden="true"/);
  assert.match(indexSource, /viewBox="0 0 440 80" focusable="false"/);
  assert.equal((indexSource.match(/class="heartbeat-track"/g) || []).length, 1);
  assert.equal((indexSource.match(/class="heartbeat-pulse"/g) || []).length, 1);
  assert.match(styleSource, /\.heartbeat-monitor\{position:relative;z-index:0;width:min\(900px,100%\);height:auto;aspect-ratio:11\/2;margin:24px auto 0/);
  assert.match(styleSource, /@media\(max-width:760px\)\{\.heartbeat-monitor\{width:100%;margin-top:20px\}\}/);
  assert.doesNotMatch(styleSource.match(/\.heartbeat-monitor\{[^}]*\}/)?.[0] || '', /position:fixed/);
  assert.match(styleSource, /\.heartbeat-pulse\{[^}]*animation:heartbeat-sweep 2\.8s linear infinite\}/);
  assert.match(indexSource, /class="heartbeat-pulse" pathLength="1000" d="M0 40H88/);
});

test('sidebar uses the full-width Eclipse banner image', () => {
  assert.match(indexSource, /class="brand-logo-image" src="\/assets\/eclipse-medical-banner\.png"/);
  assert.doesNotMatch(indexSource.match(/<button class="brand brand-button brand-with-logo"[\s\S]*?<\/button>/)?.[0] || '', /DEPARTAMENTUL MEDICAL<\/b>|SUB-DEPARTAMENTUL TESTERILOR/);
  assert.match(styleSource, /body\.dark-mode \.brand-logo-image\{[^}]*width:100%;max-width:100%;height:auto/);
});

test('sidebar workspace label is Panel Medici', () => {
  assert.match(indexSource, /class="workspace-label">PANEL MEDICI<\/div>/);
});

test('admission test rejects the fourth mistake', () => {
  const limit = maxWrongForTest('Test admitere', 2);
  assert.equal(limit, 3);
  assert.equal(isTestFailed(3, limit), false);
  assert.equal(isTestFailed(4, limit), true);
  assert.equal(maxWrongForTest('Test PILOT'), 1);
  assert.equal(maxWrongForTest('Test transfer', 2), 2);
  assert.match(source, /if \(count\) count\.textContent = wrongCount/);
  const wrongAnswerHandler = source.match(/wrongInputs\.forEach\(input => input\.onchange = \(\) => \{[\s\S]*?\n  \}\);/)?.[0] || '';
  assert.match(wrongAnswerHandler, /updateAdmittedVerdicts\(\)/);
  assert.doesNotMatch(wrongAnswerHandler, /item\.disabled\s*=\s*true/);
  assert.doesNotMatch(wrongAnswerHandler, /requestSubmit/);
});

test('admission promotion note is placed after the mistake counter in bold white text', () => {
  assert.match(source, /const admissionPromotionText = 'Candidatul poate greși de maximum 3 ori; la a 4-a greșeală este respins\. Promovare: minimum 17\/20\.'/);
  assert.match(source, /String\(definition\.description \|\| ''\)\.replace\(admissionPromotionText, ''\)\.trim\(\)/);
  assert.match(source, /const admissionPromotionNote = isAdmissionTest \? `<p class="admission-promotion-note">\$\{admissionPromotionText\}<\/p>` : ''/);
  assert.match(source, /id="wrong-count"[\s\S]*?\$\{admissionPromotionNote\}\$\{evaluationActions\}/);
  const stylesheet = readFileSync(join(here, '..', 'style.css'), 'utf8');
  assert.match(stylesheet, /\.question-list \.admission-promotion-note\{[^}]*color:#fff;font-size:17px;font-weight:800/);
});

test('admission allows three marked mistakes and blocks mistakes beyond each test limit', () => {
  const wrongAnswerHandler = source.match(/wrongInputs\.forEach\(input => input\.onchange = \(\) => \{[\s\S]*?\n  \}\);/)?.[0] || '';
  assert.match(wrongAnswerHandler, /if \(input\.checked && wrongAnswerCount\(\) > maxWrongForTest\(testName, definition\.maxWrong\)\) input\.checked = false/);
  assert.equal(maxWrongForTest('Test admitere'), 3);
  assert.match(wrongAnswerHandler, /const wrongCount = wrongAnswerCount\(\)/);
  assert.doesNotMatch(wrongAnswerHandler, /item\.disabled\s*=\s*true/);
});

test('bonus page shows its fixed corner logo', () => {
  assert.match(source, /class="test-corner-logo bonus-corner-logo" src="\/assets\/bonusuri\.png" alt="Sigla Bonusuri"/);
});

test('bonus selections copy multiple six-column rows and keep numeric display order', () => {
  const rows = [
    { callsign: '101', counts: [1, 0, 2, 0, 0, 1] },
    { callsign: '102', counts: [0, 1, 0, 0, 1, 0] },
    { callsign: '103', counts: [0, 0, 1, 1, 0, 0] },
    { callsign: '105', counts: [2, 0, 0, 0, 0, 1] },
    { callsign: '106', counts: [0, 1, 0, 0, 0, 0] }
  ];

  assert.equal(
    bonusClipboardValues(rows.slice(0, 3)),
    '1\t0\t2\t0\t0\t1\n0\t1\t0\t0\t1\t0\n0\t0\t1\t1\t0\t0'
  );
  assert.equal(bonusClipboardValues(rows.slice(3)), '2\t0\t0\t0\t0\t1\n0\t1\t0\t0\t0\t0');
  assert.deepEqual(
    bonusRowGroups(rows).map(group => group.map(row => row.callsign)),
    [['101', '102', '103'], ['105', '106']]
  );
  assert.match(source, /\.sort\(\(left, right\) => callsignNumber\(left\.callsign\) - callsignNumber\(right\.callsign\)\)/);
  assert.match(source, /id="bonus-copy-groups"/);
  assert.match(source, /id="bonus-copy-selected"/);
  assert.match(source, /data-bonus-select/);
});

test('admitted verdicts enforce the mistake limit and verdict buttons cool down for 15 seconds', () => {
  assert.equal(canUseAdmittedVerdict(2, 2), true);
  assert.equal(canUseAdmittedVerdict(3, 2), false);

  const timers = [];
  let mistakesWithinLimit = true;
  const button = {
    disabled: false,
    dataset: {},
    isConnected: true,
    classList: { contains: className => className === 'evaluation-verdict-admitted' }
  };
  const schedule = (callback, delay) => timers.push({ callback, delay });

  assert.equal(startVerdictButtonCooldown(button, () => mistakesWithinLimit, schedule), true);
  assert.equal(button.disabled, true);
  assert.equal(timers[0].delay, 15_000);
  assert.equal(startVerdictButtonCooldown(button, () => mistakesWithinLimit, schedule), false);
  mistakesWithinLimit = false;
  timers[0].callback();
  assert.equal(button.disabled, true);

  const rejectedButton = { ...button, disabled: false, dataset: {}, classList: { contains: () => false } };
  assert.equal(startVerdictButtonCooldown(rejectedButton, () => false, schedule), true);
  timers[1].callback();
  assert.equal(rejectedButton.disabled, false);
});

test('Discord session and browser auth cache both last 30 days', () => {
  assert.match(source, /const AUTH_TTL=30\*24\*60\*60\*1000/);
  assert.match(authSessionSource, /const SESSION_TTL_SECONDS = 30 \* 24 \* 60 \* 60/);
  assert.match(authSessionSource, /Max-Age=\$\{SESSION_TTL_SECONDS\}/);
  // The session cookie must stay HttpOnly and SameSite=Strict, with Secure added
  // whenever the app runs over HTTPS.
  assert.match(authSessionSource, /HttpOnly; SameSite=Strict; Path=\//);
  assert.match(authSessionSource, /process\.env\.NODE_ENV === 'production' \|\| process\.env\.HTTPS === 'true'/);
});

test('auth screen no longer renders the preview card', () => {
  assert.doesNotMatch(source, /auth-preview/);
  assert.doesNotMatch(readFileSync(join(here, '..', 'index.html'), 'utf8'), /auth-preview|Verificare automată|Discord ID \+ Google Sheets/);
});

test('browser auth cache expires correctly and app startup confirms the server session', () => {
  const user = { discordId: '123', name: 'Tester' };
  assert.deepEqual(cachedUserWithinSession({ version: 6, user, expiresAt: 86400001 }, 86400000), user);
  assert.equal(cachedUserWithinSession({ version: 5, user, expiresAt: 86400001 }, 86400000), null);
  assert.equal(cachedUserWithinSession({ version: 6, user, expiresAt: 86400000 }, 86400000), null);
  assert.match(source, /fetch\('\/api\/auth\/session'/);
  const startSessionSource = source.match(/async function startSession\(\)\{[\s\S]*?\n\}/)?.[0] || '';
  assert.match(startSessionSource, /await readConfirmedUser\(\)/);
  assert.match(startSessionSource, /callbackUser===false/);
  assert.doesNotMatch(startSessionSource, /cachedUserWithinSession/);
  assert.match(source, /function retryOAuthLoginOnce\(\)[\s\S]*?window\.location\.replace\(LOGIN_ENDPOINT\)/);
  assert.match(source, /if \(discordLoginBtn\.disabled\) return/);
  assert.match(source, /AUTH_RETRY_SESSION_KEY/);
});

test('app startup preserves the current hash route across reloads', () => {
  const enterAppSource = source.match(/^async function enterApp\(user\) \{[\s\S]*?^\}/m)?.[0] || '';
  assert.match(enterAppSource, /routeFromLocation\(window\.location\.hash\) \|\| validSavedRoute/);
  assert.match(enterAppSource, /if \(requestedTestName && allowedForUser\(currentUser\)\.includes\(requestedTestName\)\) \{\s*openTest\(requestedTestName, \{ push: false/);
  assert.match(enterAppSource, /else if \(labels\[requestedView\]\) \{\s*navigateTo\(requestedView, \{ push: false \}\)/);
});

test('each question keeps prompt, answer, and wrong checkbox in one box', () => {
  const markup = questionItemHtml({ text: 'Întrebare?', answer: 'Răspunsul corect.' }, 0);
  assert.match(markup, /<fieldset><p class="question-prompt">1\. Întrebare\?<\/p>/);
  assert.match(markup, /<span>Răspunsul corect\.<\/span><label class="answer-check">/);
  assert.match(markup, /data-wrong="0"/);
  assert.doesNotMatch(markup, /Răspuns:/);
});

test('identity card OCR parser extracts only name and CNP', () => {
  const details = parseIdentityCardText('CNP 1060825927178\nNume/Nom/Last name\nCartier\nPrenume/Prenom/First name\nMohammed\nSERIA LS NR 92717');
  assert.deepEqual(details, { name: 'Cartier Mohammed', lastName: 'Cartier', firstName: 'Mohammed', cnp: '1060825927178' });
});

test('identity card OCR reads an 18-digit CNP and names below multilingual labels', () => {
  const details = parseIdentityCardText('CNP 124761832451723176\nNume/Nom/Last name\nRuiz\nPrenume/Prenom/First name\nAlexandro');
  assert.deepEqual(details, { name: 'Ruiz Alexandro', lastName: 'Ruiz', firstName: 'Alexandro', cnp: '124761832451723176' });
});

test('identity card OCR skips misread labels and reads the name values below them', () => {
  const details = parseIdentityCardText('CNP 1033124177982\nNume/Nom/Last rame Prenontiat Rar\nChirculescu\nPrenontiat Rar\nAndrei');
  assert.deepEqual(details, { name: 'Chirculescu Andrei', lastName: 'Chirculescu', firstName: 'Andrei', cnp: '1033124177982' });
});

test('identity card OCR does not interpret embedded label fragments as names', () => {
  const details = parseIdentityCardText('CNP 1033124177982QECDECCOEA\nEronume Preno Eli TSS');
  assert.deepEqual(details, { name: '', lastName: '', firstName: '', cnp: '1033124177982' });
});

test('identity card OCR extracts values beneath labels from a textured card crop', () => {
  const details = parseIdentityCardText('CNP 1081325869966\nNume/Nom/Last name . wn n\nToporisca ~\nPrenume/Prenom/Fir3t-nsima\nVlad !\nCetatenie/Nationality\nRomana');
  assert.deepEqual(details, { name: 'Toporisca Vlad', lastName: 'Toporisca', firstName: 'Vlad', cnp: '1081325869966' });
});

test('identity card OCR drops short trailing noise but preserves a short standalone name', () => {
  const details = parseIdentityCardText('CNP 1022122252146\nNume/Nom/Last name . ur cu\nHernandez a.\nPrenume/Prenom/First name\nStefan oo');
  assert.deepEqual(details, { name: 'Hernandez Stefan', lastName: 'Hernandez', firstName: 'Stefan', cnp: '1022122252146' });
  assert.equal(parseIdentityCardText('Nume/Nom/Last name\nLi').lastName, 'Li');
});

test('identity card OCR keeps real 13-character alphanumeric CNPs and longer numeric values', () => {
  assert.equal(parseIdentityCardText('CNP 104182531ARZ6').cnp, '104182531ARZ6');
  assert.equal(parseIdentityCardText('CNP 124761832451723176').cnp, '124761832451723176');
  assert.equal(parseIdentityCardText('CNP EEEEEEEEEEEEE').cnp, '');
});

test('identity card OCR preserves letters in an alphanumeric CNP', () => {
  const details = parseIdentityCardText('CNP 104182531ARZ6\nNume/Nom/Last name\nRuiz\nPrenume/Prenom/First name\nAlexandro');
  assert.equal(details.cnp, '104182531ARZ6');
});

test('parachute test display name is simplified without changing its catalog key', () => {
  assert.equal(displayTestName('Test parașutiști'), 'Test Parasutism');
  assert.equal(displayTestName('Test ALS'), 'Test ALS');
});

test('a configured test title overrides its default display title', () => {
  definitions['Test ALS'].title = 'ALS Personalizat';
  assert.equal(displayTestName('Test ALS'), 'ALS Personalizat');
  delete definitions['Test ALS'].title;
});

test('SMULS guide includes the supplied route image as an inline preview', () => {
  const testDefinitions = readFileSync(join(here, '..', 'lib', 'test-definitions-bundle.js'), 'utf8');
  assert.match(testDefinitions, /"Test SMULS"[\s\S]*?"label": "Hartă traseu S\.M\.U\.L\.S\.",\s*"url": "\/assets\/image\.png",\s*"inline": true/);
});

test('identity card OCR parser handles inline labels and preserves OCR-confused CNP letters', () => {
  const details = parseIdentityCardText('Nume/Nom/Last name Cartier Prenume/Prenom/First name Mohammed\nCNP: 1O60 8259 27178');
  assert.deepEqual(details, { name: 'Cartier Mohammed', lastName: 'Cartier', firstName: 'Mohammed', cnp: '1O60825927178' });
});

test('identity card OCR reads the Los Santos "Name/Nom/Last name" label', () => {
  // The Los Santos card prints "Name/Nom/Last name" instead of "Nume/...".
  // Without the bare "Name" alias the surname came back empty.
  const card = `CARTE D'IDENTITE
CNP 1062261386044
Name/Nom/Last name
Grebla
Prenume/Prenom/First name
Mihai
Nationality/Nationalitate/Nationality
Romania
Sex/Sex/Sex
M
Loc nastere/Lieu de naissance/Place of birth
Los Santos
Domiciliu/Address/Adress
-
Emisa de/Delivered par/Issued by
Departamentul de Politie Los Santos
IDLS<<<<<<<<<<<<<<<<<<<<<<
MD22TNYIL34JK58<<<<<<<<23NM45B<<DB08NOWNCT62RGD<<<<<<`;
  assert.deepEqual(
    parseIdentityCardText(card),
    { name: 'Grebla Mihai', lastName: 'Grebla', firstName: 'Mihai', cnp: '1062261386044' }
  );
  assert.deepEqual(
    parseIdentityCardText('CNP 1062261386044\nName/Nom/Last name Grebla\nPrenume/Prenom/First name Mihai'),
    { name: 'Grebla Mihai', lastName: 'Grebla', firstName: 'Mihai', cnp: '1062261386044' }
  );
});

test('tester table badges match the member own profile badges', () => {
  // A member holding every test must look identical in the list and on their profile.
  const member = { discordId: '1', callsign: '310', csNum: 310, name: 'Grebla Mihai', functions: 'TESTER | MOTO', grantedTests: catalog };
  assert.deepEqual(badgeLabels(testerAccessHtml(member)), badgeLabels(profileTestTagsHtml(member)));
  assert.match(testerAccessHtml(member), /test-tester/);
  // Leadership always shows the single general badge - never a specialisation,
  // even when Functii lists one and even with an explicit grant.
  const lead = { discordId: '2', callsign: '007', csNum: 7, name: 'Grebla Mihai', grantedTests: [] };
  assert.match(testerAccessHtml(lead), /Acces general/);
  assert.deepEqual(memberAccessTests(lead), []);
  const leadWithSmuls = { ...lead, functions: 'Manager I.S.U.L.S. | S.M.U.L.S.', grantedTests: ['Test SMULS'] };
  assert.match(testerAccessHtml(leadWithSmuls), /Acces general/);
  assert.doesNotMatch(testerAccessHtml(leadWithSmuls), /Test SMULS/);
});

test('admission and transfer keep the assigned callsign next to the candidate id', () => {
  const stylesheet = readFileSync(join(here, '..', 'style.css'), 'utf8');
  // The callsign must NOT be forced onto its own full-width row.
  assert.doesNotMatch(stylesheet, /\.admission-candidate-grid \.admission-callsign-field\{grid-column:1\/-1/);
  // And it must sit after "ID candidat" in the markup, which both the admission
  // and the transfer test share through isApplicationTest().
  assert.match(source, /<label>ID candidat<input id="candidate-id"[\s\S]*?<label class="admission-callsign-field">Callsign atribuit/);
  assert.match(source, /const candidateDetails = isApplicationTest \? admissionCandidateDetailsHtml\(testName === 'Test transfer'\)/);
});

test('transfer only offers admission, while admission retains reintegration', () => {
  assert.match(source, /const admissionTypeOptions = isTransferTest\s*\?\s*'<option value="Admitere">Admitere<\/option>'\s*:\s*'<option value="Admitere">Admitere<\/option><option value="Reintegrare">Reintegrare<\/option>'/);
  assert.match(source, /const admissionTypeChoices = isTransferTest\s*\?\s*'<button[\s\S]*?data-admission-type-choice="Admitere"[\s\S]*?'\s*:\s*'<button[\s\S]*?data-admission-type-choice="Admitere"[\s\S]*?data-admission-type-choice="Reintegrare"/);
  assert.match(source, /if \(isTransferTest && admissionTypeSelect\) admissionTypeSelect\.value = 'Admitere'/);
});

test('non-leadership keeps the whole tester directory visible', () => {
  // Regression: the Testeri page showed a single member (the viewer) until a
  // refresh happened to re-render the previously loaded list.
  const viewer = { discordId: 'me', callsign: '208', csNum: 208, name: 'Marko Santana', functions: 'TESTER', grantedTests: coreTests };
  const other = { discordId: 'other', callsign: '310', csNum: 310, name: 'Altfel Tester', functions: 'TESTER | MOTO', grantedTests: ['Test MOTO'] };
  for (const member of [viewer, other]) {
    assert.ok(memberIsTester(member), `${member.callsign} must be listed as a tester`);
  }
  // The list must be built from the directory, not reduced to the viewer's grant.
  assert.match(source, /directoryMembers\.length \? directoryMembers : \[currentUser\]/);
  assert.doesNotMatch(source, /testers = ownGrant \? \[\{ \.\.\.currentUser, \.\.\.ownGrant/);
});

test('statistics TESTER card matches the height of the other test cards', () => {
  const stylesheet = readFileSync(join(here, '..', 'style.css'), 'utf8');
  // The visible card is the <summary> inside the <details> wrapper. Stretching
  // only the wrapper left TESTER at content height, so the summary must flex:1.
  const bundleRules = [...stylesheet.matchAll(/\.statistics-test-bundle\{([^}]*)\}/g)].map(m => m[1]);
  const bundle = bundleRules[bundleRules.length - 1] || '';
  // Resolve the height each visible card actually ends up with, last-wins per
  // selector, the way the cascade does.
  const resolved = {};
  for (const rule of stylesheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const height = /min-height:\s*([^;]+)/.exec(rule[2]);
    if (!height) continue;
    // The captured selector may span a comment or a previous declaration, so
    // keep only the trailing selector list of the rule.
    const selectors = rule[1].replace(/\/\*[\s\S]*?\*\//g, ' ').trim().split(',');
    for (const selector of selectors.map(s => s.trim()).filter(Boolean)) {
      resolved[selector] = height[1].trim();
    }
  }
  const cardHeight = resolved['body.dark-mode .statistics-test-count'];
  const summaryHeight = resolved['body.dark-mode .statistics-test-bundle>summary.statistics-test-count'];
  // The visible TESTER card is that <summary>; it must resolve to the same
  // height as every sibling card in dark mode.
  assert.ok(cardHeight, 'dark-mode card must declare a min-height');
  assert.equal(summaryHeight, cardHeight, `TESTER card is ${summaryHeight}, siblings are ${cardHeight}`);
  assert.match(bundle, /align-self:stretch/);
  assert.match(bundle, /display:flex/);
  assert.match(bundle, /flex-direction:column/);
  assert.match(stylesheet, /\.statistics-test-grid>\.statistics-test-count,\s*\.statistics-test-grid>\.statistics-test-bundle\{[^}]*align-self:stretch[^}]*height:100%/);
  assert.doesNotMatch(stylesheet, /\.statistics-test-bundle\{[^}]*align-self:start/);
  assert.match(stylesheet, /\.statistics-test-bundle\[open\]>summary\{[^}]*flex:none/);
});

test('identity card OCR is proxied through the server and never inlined in the client', () => {
  // The API key must stay server-side; a key in the browser is a leaked key.
  const client = readFileSync(join(here, '..', 'script.js'), 'utf8');
  assert.doesNotMatch(client, /api\.ocr\.space|vision\.googleapis\.com|AIza|K8865/);
  assert.match(serverSource, /\/api\/identity-ocr/);
  assert.match(serverSource, /OCRSPACE_API_KEY/);
  const ocrHandler = serverSource.match(/async function handleIdentityOcr\([\s\S]*?\n\}/)?.[0] || '';
  assert.match(ocrHandler, /authenticatedDiscordId\(req\)/);
  assert.match(ocrHandler, /sameOrigin\(req\)/);
  assert.match(ocrHandler, /applyRateLimit/);
  assert.match(ocrHandler, /api\.ocr\.space\/parse\/image/);
  assert.match(ocrHandler, /base64Image/);
  // The key must never be written into a tracked file.
  assert.doesNotMatch(readFileSync(join(here, '..', '.env.example'), 'utf8'), /K8865\d+/);
});

test('identity card OCR never fills the fields with hologram noise', () => {
  // The landscape staff card is low contrast; the OCR returned debris like
  // "ae" / "Aaa PEN" straight into the candidate fields. Those must be dropped
  // so the tester types the real name instead.
  assert.deepEqual(plausibleIdentityDetails({ lastName: 'ae', firstName: 'Aaa PEN' }).lastName, '');
  assert.deepEqual(plausibleIdentityDetails({ lastName: 'ae', firstName: 'Aaa PEN' }).firstName, 'Aaa PEN');
  assert.deepEqual(plausibleIdentityDetails({ lastName: 'Cazan', firstName: 'aaa PEN' }).firstName, '');
  assert.deepEqual(plausibleIdentityDetails({ lastName: 'Cazan', firstName: 'Silviu Petru' }).lastName, 'Cazan');
  assert.deepEqual(plausibleIdentityDetails({ lastName: 'Ionescu', firstName: 'Ana-Maria' }).firstName, 'Ana-Maria');
});

test('identity card crop keeps the name rows for both card orientations', () => {
  // A fixed crop only suited the portrait card and cut the name rows off the
  // landscape one, which is what produced the garbage values.
  const portrait = identityCardCrop({ width: 800, height: 1200 });
  const landscape = identityCardCrop({ width: 1200, height: 800 });
  assert.ok(landscape.sourceWidth / 1200 > 0.85, 'landscape crop must keep the full label column');
  assert.ok(landscape.sourceHeight / 800 > 0.7, 'landscape crop must be taller than the old fixed 52%');
  assert.ok(portrait.sourceX > 0 && portrait.sourceX + portrait.sourceWidth < 800, 'portrait still trims the edges');
});

test('identity card OCR survives the mangled "First name" label on the staff card', () => {
  // Tesseract reads the hologram-overlapped label row as "Firs anime". Before the
  // fix the parser treated that label as the first name, yielding "Grebla Firs anime".
  const header = 'CNP 903236624';
  const expected = { name: 'Cazan Silviu Petru', lastName: 'Cazan', firstName: 'Silviu Petru', cnp: '903236624' };
  const variants = [
    `Name/Nom/Last name\nCazan\nPrenume/Prenom/First name\nSilviu Petru`,
    `Name/Nom/Last name\nCazan\nPrenume/Prenom/Firs anime\nSilviu Petru`,
    `Name/Nom/Last name\nCazan\nPrenume/Prenom/F1rst name\nSilviu Petru`,
    `Name/Nom/Last name Cazan\nPrenume/Prenom/Firs anime Silviu Petru`,
  ];
  for (const variant of variants) {
    assert.deepEqual(parseIdentityCardText(`${header}\n${variant}`), expected, variant);
  }
});

test('identity card OCR accepts the short staff CNP and a hyphenated one', () => {
  // The staff card prints a 9-digit CNP; the old window required 13+ characters.
  assert.equal(parseIdentityCardText('CNP 903236624\nName/Nom/Last name\nCazan\nPrenume/Prenom/First name\nSilviu').cnp, '903236624');
  assert.equal(parseIdentityCardText('CNP 903-236-624\nName/Nom/Last name\nCazan\nPrenume/Prenom/First name\nSilviu').cnp, '903236624');
});

test('identity card OCR keeps both candidate names on separate or inline lines', () => {
  assert.deepEqual(
    parseIdentityCardText('Nume/Nom/Last name\nHelll\nPrenume/Prenom/First name\nIonut\nCNP 1041125162421'),
    { name: 'Helll Ionut', lastName: 'Helll', firstName: 'Ionut', cnp: '1041125162421' }
  );
  assert.deepEqual(
    parseIdentityCardText('Nume/Nom/Last name Tma\nPrenume/Prenom/First name Alexandru\nCNP 1090526259846'),
    { name: 'Tma Alexandru', lastName: 'Tma', firstName: 'Alexandru', cnp: '1090526259846' }
  );
  assert.deepEqual(
    parseIdentityCardText('Nume/Nom/Last name." SEC RC | Tma IN\nPrenume/Prenom/First Anna = FĂ | Alexandru\nCNP 1090526259846'),
    { name: 'Tma Alexandru', lastName: 'Tma', firstName: 'Alexandru', cnp: '1090526259846' }
  );
  assert.deepEqual(
    parseIdentityCardText('Name/Nom/Last name\nCazan\nPrenume/Prenom/Firs anime\nSilviu Petru\nCNP 903236624'),
    { name: 'Cazan Silviu Petru', lastName: 'Cazan', firstName: 'Silviu Petru', cnp: '903236624' }
  );
  assert.deepEqual(
    parseIdentityCardText('Nume/Nom/Last name Cazan\nPrenume/Prenom/First name Silviu Petru\nCNP 903236624'),
    { name: 'Cazan Silviu Petru', lastName: 'Cazan', firstName: 'Silviu Petru', cnp: '903236624' }
  );
});

test('identity card OCR parser skips misread blue labels before reading the values below', () => {
  const details = parseIdentityCardText('iLast name.\nCartier\niFirst name.\nMohammed\nCNP\n1060825927178');
  assert.deepEqual(details, { name: 'Cartier Mohammed', lastName: 'Cartier', firstName: 'Mohammed', cnp: '1060825927178' });
});

test('identity card OCR parser never returns a blue field label as a candidate name', () => {
  const details = parseIdentityCardText('iLast name.\niFirst name.\nCNP\n1060825927178');
  assert.deepEqual(details, { name: '', lastName: '', firstName: '', cnp: '1060825927178' });
});

test('OCR retry preserves split surname and given name for medical certificates', () => {
  assert.deepEqual(
    mergeIdentityCardDetails({ name: '', lastName: '', firstName: '', cnp: '56937' }, { name: 'Cartier Mohammed', lastName: 'Cartier', firstName: 'Mohammed', cnp: '' }),
    { name: 'Cartier Mohammed', lastName: 'Cartier', firstName: 'Mohammed', cnp: '56937' }
  );
});

test('Discord webhook messages use the HR Team avatar and retain their message name', () => {
  const originalOrigin = process.env.APP_ORIGIN;
  process.env.APP_ORIGIN = 'https://example.test/';
  try {
    assert.deepEqual(webhookIdentity('Test PILOT'), {
      username: 'Test PILOT',
      avatar_url: 'https://example.test/assets/hr-team.png'
    });
  } finally {
    if (originalOrigin === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = originalOrigin;
  }
  assert.equal((testResultsSource.match(/\.\.\.webhookRequestIdentity\(identity\)/g) || []).length, 3);
  assert.match(testResultsSource, /webhookIdentity\(admissionWebhookName\(details\)\)/);
  assert.match(testResultsSource, /webhookIdentity\(testName\)/);
  assert.match(testResultsSource, /webhookIdentity\('Adeverință medicală'\)/);
});

test('admission Discord message aligns each photo with its text in one container', () => {
  const details = { testName: 'Test admitere', testerName: 'Tester', candidateName: 'Candidat', candidateId: '12345', candidateCallsign: '', result: 'Respins' };
  const admission = createAdmissionEmbed(details);
  assert.equal(admission.title, 'Admitere');
  assert.equal(admission.color, 0xED4245);
  assert.deepEqual(admission.fields.map(field => field.name), ['Nume Tester', 'Nume Candidat', 'Rezultat']);
  const [container, roleMentions] = createAdmissionTesterComponents(details);
  assert.equal(container.type, 17);
  assert.equal(container.accent_color, 0xED4245);
  assert.equal(container.components.length, 3);
  assert.deepEqual(container.components.map(component => component.type), [9, 9, 9]);
  assert.match(container.components[0].components[0].content, /Test Admitere\n\*\*[^\n]*Tester\*\*\n\*\*Tester\*\*/);
  assert.match(createAdmissionTesterComponents({ ...details, testerDiscordId: '123' })[0].components[0].components[0].content, /Tester\*\*\n<@123>/);
  assert.equal(container.components[0].accessory.media.url, 'attachment://buletin-candidat.jpg');
  assert.match(container.components[1].components[0].content, /\*\*[^\n]*Candidat\*\*\nCandidat\n\*\*[^\n]*ID:\*\* 12345/);
  assert.equal(container.components[1].accessory.media.url, 'attachment://fisa-medicala.jpg');
  assert.doesNotMatch(container.components[2].components[0].content, /Callsign/);
  assert.equal(container.components[2].accessory.media.url, 'attachment://drug-test.jpg');
  assert.match(container.components[2].components[0].content, /Rezultat[\s\S]*Respins/);
  assert.equal(roleMentions.type, 10);
  assert.match(roleMentions.content, /<@&\d+>/);
  assert.doesNotMatch(roleMentions.content, /<@&\d+>.*<@&\d+>/);
  const componentsUrl = new URL(webhookComponentsUrl('https://discord.com/api/webhooks/123/token?thread_id=456'));
  assert.equal(componentsUrl.searchParams.get('thread_id'), '456');
  assert.equal(componentsUrl.searchParams.get('with_components'), 'true');
  assert.equal(componentsUrl.searchParams.get('wait'), 'true');
  assert.equal(new URL(webhookWaitUrl('https://discord.com/api/webhooks/123/token')).searchParams.get('wait'), 'true');
  assert.match(testResultsSource, /sendWebhookComponents\(testersWebhook, createAdmissionTesterComponents\(details\), \[/);
  assert.match(testResultsSource, /fetch\(webhookComponentsUrl\(url\)/);
  assert.match(testResultsSource, /fetch\(webhookWaitUrl\(url\)/);
  assert.match(testResultsSource, /flags: 1 << 15/);
  assert.match(testResultsSource, /testName === 'Test admitere' \|\| testName === 'Test transfer'/);
  assert.match(testResultsSource, /admissionDetails = \{ testName, candidateName, candidateId, candidateCallsign, result, identityImage, medicalSheetImage, drugTestImage \}/);
  const admitted = createAdmissionTesterComponents({ ...details, candidateCallsign: 'M-302', result: 'Admis' });
  assert.equal(createAdmissionEmbed({ ...details, result: 'Admis' }).color, 0x57F287);
  assert.equal(admitted[0].accent_color, 0x57F287);
  assert.match(admitted[0].components[2].components[0].content, /Callsign:\*\* M-302\n\*\*[^\n]*Rezultat\*\*\n[^\n]*Admis/);
  assert.equal((admitted[1].content.match(/<@&\d+>/g) || []).length, 2);
  const transfer = createAdmissionTesterComponents({ ...details, testName: 'Test transfer', result: 'Admis' });
  assert.match(transfer[0].components[0].components[0].content, /Test Transfer/);
  assert.match(testResultsSource, /allowed_mentions: roleIds\.length \? \{ \.\.\.mentionPayload\.allowed_mentions, roles: roleIds \} : mentionPayload\.allowed_mentions,[\s\S]*?flags: 1 << 15/);
});

test('admission notification channels are independent', () => {
  assert.match(testResultsSource, /if \(!admissionSetting\) deliveries\.push/);
  assert.match(testResultsSource, /else deliveries\.push\(sendWebhookMessage/);
  assert.match(testResultsSource, /if \(!testersSetting\) deliveries\.push/);
  assert.match(testResultsSource, /else deliveries\.push\(sendWebhookComponents/);
  assert.match(testResultsSource, /const successCount = results\.filter\(result => result === null\)\.length/);
});

test('ALS result embed contains tester, candidate, callsign, and verdict', () => {
  const embed = createAlsResultEmbed({ testerName: 'Tester', testerDiscordId: '111', candidateName: 'Candidat', candidateDiscordId: '222', result: 'Respins' });
  assert.equal(embed.title, 'Test ALS');
  assert.equal(embed.color, 0xED4245);
  assert.deepEqual(embed.fields.map(field => field.name), ['👨‍⚕️ Tester', '🧑‍⚕️ Candidat', '🏁 Rezultat']);
  assert.deepEqual(embed.fields.map(field => field.inline), [false, false, false]);
  assert.deepEqual(embed.fields.slice(0, 2).map(field => field.value), ['<@111>', '<@222>']);
  assert.equal(embed.fields[2].value, '❌ **Respins**');
  assert.equal(embed.footer.text, 'Rezultat oficial · DMLS');
  const failedEmbed = createAlsResultEmbed({ testerName: 'Tester', testerDiscordId: '111', candidateName: 'Candidat', candidateDiscordId: '222', result: 'Respins', cooldownExpiry: '08.10.2026' });
  assert.equal(createAlsResultEmbed({ testerName: 'Tester', testerDiscordId: '111', candidateName: 'Candidat', candidateDiscordId: '222', result: 'Admis' }).color, 0x57F287);
  assert.deepEqual(failedEmbed.fields.at(-1), { name: '⏳ Cooldown', value: 'Până pe **08.10.2026**', inline: false });
});

test('specialty result embeds contain tester, candidate, callsign, and verdict', () => {
  const embed = createSpecialtyResultEmbed({ testName: 'Test PILOT', testerName: 'Tester', testerDiscordId: '111', candidateName: 'Candidat', candidateDiscordId: '222', result: 'Admis' });
  assert.equal(embed.title, 'Test PILOT 🚁');
  assert.equal(embed.color, 0x57F287);
  assert.deepEqual(embed.fields.map(field => field.name), ['👨‍⚕️ Tester', '🧑‍⚕️ Candidat', '🏁 Rezultat']);
  assert.deepEqual(embed.fields.map(field => field.inline), [false, false, false]);
  assert.deepEqual(embed.fields.slice(0, 2).map(field => field.value), ['<@111>', '<@222>']);
  assert.equal(embed.fields[2].value, '✅ **Admis**');
  assert.equal(embed.footer.text, 'Rezultat oficial · DMLS');
  const failedEmbed = createSpecialtyResultEmbed({ testName: 'Test PILOT', testerName: 'Tester', testerDiscordId: '111', candidateName: 'Candidat', candidateDiscordId: '222', result: 'Respins', cooldownExpiry: '10.10.2026' });
  assert.equal(failedEmbed.color, 0xED4245);
  assert.deepEqual(failedEmbed.fields.at(-1), { name: '⏳ Cooldown', value: 'Până pe **10.10.2026**', inline: false });
});

test('specialty notification payload maps the candidate sheet callsign to the Discord embed field', () => {
  assert.deepEqual(specialtyNotificationDetails({ callsign: '603', name: 'Antonio Shades', discordId: '222' }, 'Admis'), {
    candidateCallsign: '603', candidateName: 'Antonio Shades', candidateDiscordId: '222', result: 'Admis'
  });
});

test('ALS guide form includes callsign and candidate name inputs', () => {
  const formMarkup = source.match(/const candidateNameField = \[[\s\S]*?\.includes\(testName\)[\s\S]*?;/)?.[0] || '';
  assert.match(formMarkup, /Nume candidat/);
  assert.match(formMarkup, /als-candidate-name/);
  for (const testName of ['Test ALS', 'Test SMULS', 'Test MOTO', 'Test PILOT', 'Test parașutiști']) assert.ok(formMarkup.includes(testName));
  assert.match(source, /class="candidate-identity-fields site-guide-frame">\$\{candidateCallsign\}\$\{candidateNameField\}/);
});

test('candidate document, medical sheet, and drug-test uploads share the themed GIF', () => {
  assert.match(source, /function bulletinGifArtworkHtml\(id\)/);
  assert.match(source, /const isBulletinPhoto = id === 'candidate-document' \|\| id === 'certificate-document'/);
  assert.match(source, /const hasArtwork = isBulletinPhoto \|\| \['candidate-medical-sheet', 'candidate-drug-test', 'certificate-medical-sheet'\]\.includes\(id\)/);
  assert.match(source, /class="image-paste-target\$\{hasArtwork \? ' photo-artwork-target' : ''\}"/);
  assert.match(source, /class="bulletin-dot-art" src="\/assets\/gif\.gif"/);
  assert.match(source, /class="candidate-photo-preview" data-photo-preview="\$\{escapeHtml\(id\)\}"/);
  assert.match(source, /function setCandidatePhotoPreview\(id, file\)/);
  assert.match(source, /<span class="candidate-upload-title">\$\{label\}<\/span><button type="button" class="candidate-file-select" data-photo-select="\$\{id\}" aria-label="Selectează \$\{escapeHtml\(label\)\}">Choose File<\/button><span class="candidate-file-name" id="\$\{id\}-file-name">No file chosen<\/span>/);
  assert.match(source, /fileSelect\.onclick = \(\) => input\.click\(\)/);
  assert.match(source, /pasteTarget\.onclick = event => \{\s*event\.preventDefault\(\);\s*pasteTarget\.focus\(\{ preventScroll: true \}\);\s*\};/);
  assert.doesNotMatch(source, /pasteTarget\.onclick[\s\S]{0,200}input\.click\(\)/);
  assert.match(source, /pasteTarget\.onpaste = event => \{[\s\S]*?event\.preventDefault\(\);[\s\S]*?input\.files = transfer\.files/);
  assert.match(source, /document\.addEventListener\('paste',[\s\S]*?\[data-paste-for\]/);
  assert.match(source, /pasteTarget\.focus\(\{ preventScroll: true \}\)/);
  assert.match(source, /window\.activePhotoPasteTarget = pasteTarget/);
  assert.match(source, /if \(window\.activePhotoPasteTarget === pasteTarget && file\)/);
  assert.match(source, /pasteTarget\.onkeydown = event => \{\s*if \(event\.key === 'Enter' \|\| event\.key === ' '\) \{\s*event\.preventDefault\(\);\s*pasteTarget\.focus\(\{ preventScroll: true \}\);/);
  const imageField = source.match(/function candidateImageFieldHtml\(id, label\) \{[\s\S]*?\n\}/)?.[0] || '';
  assert.ok(imageField.indexOf('image-paste-target') < imageField.indexOf('candidate-document-upload'));
  assert.doesNotMatch(imageField, /role="button"/);
  assert.doesNotMatch(source, /bulletinArtwork\.style\.setProperty\('--hole-/);
  assert.match(source, /class="candidate-photo-spinner"/);
  assert.match(source, /data-photo-state="empty"/);
  assert.doesNotMatch(source, /Lipește poza buletinului aici/);
  const stylesheet = readFileSync(join(here, '..', 'style.css'), 'utf8');
  assert.match(stylesheet, /\.image-paste-target\.photo-artwork-target\{[^}]*border:0[^}]*border-radius:50%/);
  assert.match(stylesheet, /\.bulletin-dot-art\{[^}]*mix-blend-mode:screen/);
  assert.match(stylesheet, /\.bulletin-dot-art\{[^}]*z-index:2/);
  assert.match(stylesheet, /\.candidate-photo-preview\{[^}]*z-index:1[^}]*animation:photo-preview-orbit/);
  assert.match(stylesheet, /@keyframes photo-preview-orbit/);
  assert.doesNotMatch(stylesheet, /mask-image:radial-gradient\(circle 20px at var\(--hole-x,50%\) var\(--hole-y,50%\)/);
  for (const file of ['server.js', 'tests/dev-server.mjs']) {
    const server = readFileSync(join(here, '..', file), 'utf8');
    assert.match(server, /'\.gif': 'image\/gif'/);
  }
});

test('medical certificates start at 7024 and stop at 30000', () => {
  assert.equal(medicalCertificateNumberForRow(1), null);
  assert.equal(medicalCertificateNumberForRow(2), 7030);
  assert.equal(medicalCertificateNumberForRow(22972), 30000);
  assert.equal(medicalCertificateNumberForRow(22973), null);
  const existingCertificates = [['number'], ...Array.from({ length: 9 }, (_, index) => [7015 + index])];
  assert.equal(medicalCertificateNumberForRow(11, existingCertificates), 7030);
  assert.equal(medicalCertificateNumberForRow(12, [...existingCertificates, ['']]), 7031);
});

test('issued certificate counts replace raw test-history counts and deduplicate certificate numbers', () => {
  const historyCounts = [
    { discordId: 'roko', callsign: 'M-207', testName: 'Adeverință medicală', count: 15 },
    { discordId: 'roko', callsign: 'M-207', testName: 'Test ALS', count: 3 }
  ];
  const certificates = [
    ['number', 'testerDiscordId'],
    ['7030', 'roko'],
    ['7031', 'roko'],
    ['7032', 'roko'],
    ['7033', 'roko'],
    ['7033', 'roko']
  ];
  assert.deepEqual(withMedicalCertificateCounts(historyCounts, certificates), [
    { discordId: 'roko', callsign: 'M-207', testName: 'Test ALS', count: 3 },
    { discordId: 'roko', callsign: '', testName: 'Adeverință medicală', count: 4 }
  ]);
});

test('reset timestamp excludes previously issued certificates without deleting their records', () => {
  const certificates = [
    ['number', 'testerDiscordId', '', '', '', '', '', '', '', '', 'createdAt'],
    ['7030', 'roko', '', '', '', '', '', '', '', '', '2026-11-30T17:59:00.000Z'],
    ['7031', 'roko', '', '', '', '', '', '', '', '', '2026-11-30T18:01:00.000Z']
  ];
  assert.deepEqual(withMedicalCertificateCounts([], certificates, '2026-11-30T18:00:00.000Z'), [
    { discordId: 'roko', callsign: '', testName: 'Adeverință medicală', count: 1 }
  ]);
  assert.deepEqual(withMedicalCertificateCounts([], certificates, '2026-11-30T18:02:00.000Z'), []);
});

test('medical certificate embed includes the requested fields and medical verdict', () => {
  const embeds = createMedicalCertificateEmbeds({
    lastName: 'Cartier', firstName: 'Mohammed', phone: '735-0616', candidateId: '56937',
    hoursAccount: '2001.25', hoursCharacter: '2001.25', medicalStatus: 'Admis'
  }, 7024);
  const [certificate] = embeds;
  assert.equal(certificate.title, 'D.M.L.S. - EVIDENTA MEDICALA NR. 7024');
  assert.equal(certificate.color, 0x57F287);
  assert.match(certificate.description, /NUME: Cartier\nPRENUME: Mohammed/);
  assert.match(certificate.description, /REZULTAT: ADMIS/);
  assert.match(certificate.description, /ORE\(LUNI\): 2001\.25 \(cont\) 2001\.25 \(character\)/);
  assert.equal(embeds.length, 2);
  assert.equal(certificate.url, undefined);
  assert.equal(certificate.thumbnail.url, 'attachment://logo-medici.png');
  assert.equal(certificate.image.url, 'attachment://buletin-candidat.jpg');
  assert.equal(certificate.footer.icon_url, 'attachment://logo-medici.png');
  assert.equal(createMedicalCertificateComponents({
    lastName: 'Cartier', firstName: 'Mohammed', phone: '735-0616', candidateId: '56937',
    hoursAccount: '2001.25', hoursCharacter: '2001.25', medicalStatus: 'Admis'
  }, 7024)[0].accent_color, 0x57F287);
  const [rejected] = createMedicalCertificateEmbeds({
    lastName: 'Cartier', firstName: 'Mohammed', phone: '735-0616', candidateId: '56937',
    hoursAccount: '2001.25', hoursCharacter: '2001.25', medicalStatus: 'Respins'
  }, 7016);
  assert.equal(rejected.color, 0xED4245);
  assert.equal(createMedicalCertificateComponents({
    lastName: 'Cartier', firstName: 'Mohammed', phone: '735-0616', candidateId: '56937',
    hoursAccount: '2001.25', hoursCharacter: '2001.25', medicalStatus: 'Respins'
  }, 7016)[0].accent_color, 0xED4245);
  assert.match(rejected.description, /REZULTAT: RESPINS/);
});
