/**
 * @typedef {Object} Grant
 * @property {string} [discordId]
 * @property {string} [callsign]
 * @property {string} [name]
 * @property {string[]} [grantedTests]
 * @property {string} [updatedAt]
 * @property {number} [lastSeen]
 *
 * @typedef {Grant & { csNum?: number|string, isTester?: boolean, isLeadership?: boolean, isConducere?: boolean, canManageAttendance?: boolean, functions?: string, functionIds?: string[], joinedAt?: string, lastUp?: string, accessLevel?: string, allowedTests?: string[], eligibleSpecializations?: string[], rank?: string, lastName?: string }} Member
 *
 * @typedef {Object} TestDefinition
 * @property {string} name
 * @property {string} [description]
 * @property {Array<any>} [questions]
 */

const TESTER_BUNDLE_KEY = '__tester_bundle__';
const COOLDOWN_PAYMENT_RATES = {
  RADIO: 25000,
  BLS: 30000,
  ALS: 30000,
  SMULS: 30000,
  PILOT: 30000,
  MOTO: 25000,
  REZIDENTIAT: 35000,
  PARASUTIST: 30000
};
const COOLDOWN_PAYMENT_LABELS = {
  RADIO: 'RADIO',
  BLS: 'BLS',
  ALS: 'ALS',
  SMULS: 'SMULS',
  PILOT: 'PILOT',
  MOTO: 'MOTO',
  REZIDENTIAT: 'REZIDENTIAT',
  PARASUTIST: 'PARAȘUTIST'
};
const admissionRequirements = ['Verificarea ținutei', 'Verificarea tatuajelor faciale', 'Verificarea cazierului', 'Minimum 50 de ore jucate', 'Controlul cu stetoscopul (amănunțit, în salon)', 'Drug-testul'];
const motoRequirements = ['Grad Medic-Rezident', 'Certificat S.M.U.L.S.', 'Permis Categoria A'];
const alsRequirements = ['Verificare BLS', 'Verificare Radio', 'Au trecut minimum 3 zile de la promovarea ultimului test Radio sau BLS', 'Permis categoria B'];
const rows = document.querySelector('#tester-rows');
const testerGroups = document.querySelector('#tester-groups');
const viewContent = document.querySelector('#view-content');
const roleColors = ['cyan','orange','violet','green'];
/** @type {string} */
let activeTesterFilter = 'all';
const GRANTS_KEY = 'medici-grants';
const THEME_STORAGE_PREFIX = 'medici-theme:';
const STANDARD_THEME = 'standard';
const ECLIPSE_THEME = 'eclipse';
const CHRISTMAS_THEME = 'christmas';
/** @type {Member|null} */
let currentUser = null;
let navigationRevision = 0;
/** @type {Member[]} */
let testers = readStored(GRANTS_KEY, []).filter(member => String(member?.name || '').trim()).map(member => ({ ...member, grantedTests: normalizeGrantBundle(member.grantedTests || []) }));
/** @type {Record<string, Record<string, number>>} */
let testRunCounts = {};
let processedTestCounts = {};
let selectedBonusPeriodIndex = null;
let selectedGuideSection = 'introducere';
let guideContent = {};
let guideContentPromise = null;
let guideSections = [];
let guideLoadError = '';
let guideLoadWarning = '';
const GUIDE_SECTIONS = [
  ['introducere', 'Introducere'],
  ['regulament', 'Regulament Intern'],
  ['info-utile', 'Info utile'],
  ['uniforme', 'Uniforme'],
  ['ghid-jaf', 'Ghid Jaf'],
  ['rp-spital', 'Rp spital.'],
  ['coduri-radio', 'Coduri Radio'],
  ['rp-teren', 'Rp teren / Cert. BLS'],
  ['medicamente', 'Medicamente'],
  ['rp-smuls', 'Rp S.M.U.L.S. / Cert. S.M.U.L.S.'],
  ['rp-operatii', 'Rp Operatii.'],
  ['animatii-utile', 'Animații Utile'],
  ['rezidentiat', 'Rezidentiat'],
  ['cert-parasutism', 'Ghid Parașutism'],
  ['rp-cert-moto', 'Rp Certificat Moto'],
  ['cert-pilot', 'Certificat Pilot'],
  ['isuls', 'I.S.U.L.S.']
];
const GUIDE_CONTENT = {
  introducere: {
    intro: 'Spitalul Județean Eclipse Medical Tower',
    sections: [
      ['Informații esențiale pentru cadrele medicale', ['Medicii au obligația să trateze pe toată lumea.', 'Seriozitate și respect în orice situație.', 'Fii pregătit mereu cu bandaje, trusă de prim-ajutor, combustibil și truse de reparații.', 'Păstrează un ton calm și profesional, atât IC cât și OOC.', 'Ajută-ți colegii și cere ajutor când ai nevoie.', 'Dacă ești atacat, anunță poliția și nu interveni singur.', 'Respectă regulamentul; comportamentul toxic sau abuzul se sancționează.']],
      ['Uniforme & roluri', ['Uniforma de Asistent este destinată asistenților medicali de gardă.', 'Uniforma S.M.U.L.S. este folosită de Medicii Stagiari la autospeciale și descarcerare.', 'Halatul este destinat gradelor MR / MS / MP la operații sau ghișeu.', 'Personalul MR+ folosește halatul la operații.']],
      ['Extra', ['Verifică DUTY-ul din MDT, tasta DEL.', 'Este interzisă fentarea pontajului.', 'ON-DUTY se folosește doar când ești în spital.']]
    ]
  },
  regulament: {
    intro: 'Regulamentul intern al Spitalului Județean de Urgență Eclipse Medical Tower.',
    sections: [
      ['Regulament general', ['Comportamentul trebuie să fie adecvat meseriei.', 'Respectă indicațiile conducerii și ale cadrelor medicale superioare.', 'Nu modifica vizual autospecialele în afara modelului aprobat.', 'Între 21:00 și 04:00 sunt necesare minimum 3 cadre medicale cu Asistent Medical+ și certificate RADIO, BLS și ALS.', 'Nu folosi dispecerul OFF-DUTY.', 'Nu conduce autospeciale fără gradul aferent.', 'Nu vorbi peste gradele superioare pe stație.', 'Tatuajele și machiajele faciale nu sunt permise.']],
      ['Pontaj și sancțiuni', ['Pontajul minim este de 30 de minute.', 'Pontajele se deschid și se închid cu maximum +/- 10 minute.', 'Închide pontajul când iei pauză și treci pe camera de spital AFK.', 'Nu șterge pontajele anulate.', 'Două săptămâni consecutive cu pontaj pe roșu pot duce la DEMIS / DOWN.']]
    ]
  },
  'certifica-trusa': {
    intro: 'Acordarea primului ajutor în diferite situații de urgență',
    sections: [
      ['Acordarea primului ajutor este foarte importantă în situațiile de urgență', ['Acordarea primului ajutor este foarte importantă în situațiile de urgență, deoarece intervenția rapidă și corectă poate salva viața unei persoane. Un paramedic trebuie să își păstreze calmul, să analizeze situația și să acorde îngrijirile necesare în funcție de starea pacientului.']],
      ['1. Primirea pacientului la fața locului', ['Atunci când ajungem la locul unui incident, primul lucru pe care trebuie să îl facem este să ne asigurăm că zona este sigură atât pentru noi, cât și pentru victimă. Ulterior, ne apropiem de pacient, îl examinăm și verificăm dacă este conștient. Urmărim respirația prin metoda P.A.S. (Privește, Ascultă, Simte), observăm eventualele răni și evaluăm starea generală. Dacă pacientul prezintă o stare stabilă, îl putem așeza într-o poziție de siguranță și așteptăm intervenția sau transportul medical.']],
      ['2. Accidentări la nivelul mâinilor și picioarelor', ['În cazul unei persoane care a suferit o accidentare la nivelul mâinii sau piciorului, trebuie să examinăm zona afectată pentru a identifica eventuale fracturi, luxații sau răni. Dacă observăm că membrul este luxat sau există suspiciunea unei fracturi, acesta trebuie imobilizat pentru a preveni agravarea leziunii. Putem folosi atele și bandaje pentru susținerea membrului afectat. Pacientul trebuie ajutat să se deplaseze sau să fie transportat pe targă, fără a pune presiune pe zona accidentată.']],
      ['3. Accidente de mașină sau motocicletă', ['În cazul unui accident rutier, paramedicul trebuie să verifice mai întâi starea pacientului. Se examinează conștiența, respirația, pulsul și eventualele răni vizibile. Dacă pacientul este conștient și respiră normal, se verifică existența unor traumatisme și se acordă primul ajutor în funcție de leziuni. Dacă există suspiciunea unei leziuni la nivelul coloanei cervicale, capul și gâtul trebuie menținute în poziție neutră, evitând mișcările inutile.', 'Dacă pacientul nu prezintă puls și nu respiră normal, situația devine extrem de gravă, fiind necesară începerea resuscitării cardio-respiratorii. Se efectuează compresii toracice și ventilații, dacă salvatorul este instruit, și se utilizează defibrilatorul automat extern cât mai repede. Pacientul trebuie transportat la spital de către personalul medical.']],
      ['4. Explozie la o benzinărie sau la o mașină', ['În urma unei explozii, victimele pot suferi arsuri de diferite grade. Primul pas este evaluarea pacientului și identificarea zonelor afectate. În cazul arsurilor, zona trebuie răcită cu apă curentă timp de aproximativ 20 de minute, dacă acest lucru este posibil și sigur. Ulterior, arsura se acoperă cu un pansament steril, neaderent. Nu se aplică creme, uleiuri sau alte substanțe pe arsură. În cazul unor arsuri extinse sau grave, pacientul trebuie transportat urgent la spital.']],
      ['5. Căi respiratorii blocate', ['Blocarea căilor respiratorii reprezintă o urgență medicală, deoarece pacientul nu mai poate respira corespunzător. Această situație poate fi provocată de un obiect străin care blochează căile respiratorii. Dacă persoana poate tuși, trebuie încurajată să continue să tușească. Dacă nu poate respira, vorbi sau tuși eficient, se aplică manevrele de dezobstrucție corespunzătoare. Dacă pacientul își pierde cunoștința și nu respiră normal, se începe resuscitarea cardio-respiratorie și se solicită ajutor medical de urgență.']],
      ['6. Șocul anafilactic', ['Șocul anafilactic este o reacție alergică foarte gravă, care poate apărea după contactul cu anumite alimente, medicamente sau înțepături de insecte. Pacientul poate prezenta umflarea feței sau a gâtului, dificultăți de respirație, amețeli și scăderea tensiunii arteriale. În această situație trebuie solicitat imediat ajutorul medical. Tratamentul de primă linie este administrarea adrenalinei intramuscular, conform protocolului medical. Pacientul trebuie monitorizat permanent până la sosirea echipajului specializat.']],
      ['7. Dureri insuportabile după un accident', ['După un accident, pacientul poate prezenta dureri foarte puternice, mai ales dacă există o fractură sau o altă leziune gravă. Paramedicul trebuie să examineze zona afectată, să identifice eventualele deformări și să evalueze intensitatea durerii. Membrul accidentat trebuie imobilizat, iar pacientul trebuie supravegheat și transportat la spital. Medicamentele pentru calmarea durerii se administrează numai de personal medical autorizat, în funcție de starea pacientului și de protocol.']],
      ['8. Pacient înecat', ['În cazul unei persoane care s-a înecat, este important ca salvatorul să nu se pună în pericol. După scoaterea victimei din apă, se verifică dacă este conștientă și dacă respiră normal. Dacă nu respiră normal, se solicită ajutor de urgență și se începe resuscitarea cardio-respiratorie, conform pregătirii salvatorului. În cazul înecului, ventilațiile au o importanță deosebită. Pacientul trebuie evaluat și transportat la spital chiar dacă își revine.']],
      ['9. Medicamente și materiale medicale', ['Un paramedic trebuie să cunoască principalele medicamente și materialele medicale utilizate în intervențiile de urgență. Printre acestea se numără analgezicele pentru calmarea durerii, medicamentele pentru alergii, adrenalina pentru reacțiile anafilactice, medicamentele utilizate în stopul cardio-respirator și soluțiile pentru îngrijirea rănilor. De asemenea, echipamentul medical poate include seringi sterile, ace, comprese, bandaje, folii pentru arsuri, defibrilator și aparatură pentru monitorizarea pacientului.', 'Este important ca medicamentele să fie administrate numai de personal calificat, în dozele și condițiile prevăzute de protocoalele medicale.']],
      ['Întrebări pe baza textului', ['1. Care sunt primii pași pe care trebuie să îi urmeze un paramedic atunci când ajunge la locul unui accident?', '2. Ce trebuie să facem atunci când întâlnim un pacient care prezintă o posibilă fractură sau luxație la nivelul mâinii ori piciorului?', '3. Care sunt principalele manevre necesare atunci când un pacient se află în stop cardio-respirator?', '4. Ce simptome poate prezenta o persoană care suferă un șoc anafilactic și care este tratamentul de primă linie?', '5. De ce este importantă verificarea respirației și a stării de conștiență în cazul unui pacient înecat?']]
    ]
  }
};
function saveTesters() { localStorage.setItem(GRANTS_KEY, JSON.stringify(testers)); }
/** Single post-refresh render pipeline shared by every loader. */
function renderAll() {
  renderRows();
  renderDashboardData();
  refreshCurrentView();
}
/** Persists the resolved grant state, then refreshes every view. */
function applyGrantsState() {
  saveTesters();
  renderAll();
}
function refreshCurrentView() {
  renderAvailableTestsSubmenu();
  if (window.history.state?.view === 'test') return;
  if (window.history.state?.view === 'bugfix') {
    if (!hasLeadershipCallsign(currentUser)) navigateTo('overview', { push: false });
    return;
  }
  if (window.history.state?.view === 'guide' && !canViewGuide(currentUser)) {
    navigateTo('overview', { push: false });
    return;
  }
  if (window.history.state?.view === 'cooldowns' && !canAccessCooldowns(currentUser)) {
    navigateTo('overview', { push: false });
    return;
  }
  if (window.history.state?.view === 'activity-member') {
    if (!canViewAttendanceRooms(currentUser)) { navigateTo('overview', { push: false }); return; }
    const callsign = window.history.state.callsign;
    const member = directoryMembers.find(item => normalizeCallsign(item.callsign) === callsign);
    if (member) viewContent.innerHTML = renderActivityMemberView(member);
    return;
  }
  if (window.history.state?.view === 'tester-profile') {
    const callsign = window.history.state.callsign;
    const member = testers.find(item => normalizeCallsign(item.callsign) === callsign) || directoryMembers.find(item => normalizeCallsign(item.callsign) === callsign);
    if (member) openTesterProfile(member, { push: false });
    return;
  }
  const active = document.querySelector('.nav-item.active')?.dataset.view || 'overview';
  renderView(active);
}
function candidateSummary(member, result = 'Admis') { if (!member) return ''; return `Candidat: @[${normalizeCallsign(member.callsign)}] ${member.name || '—'}\nGrad: ${member.rank || '—'}\nRezultat: ${result}`; }
async function loadRemoteGrants() {
  if (!currentUser?.discordId) return;
  let payload;
  try {
    const response = await fetch(`/api/access/grants?requesterId=${encodeURIComponent(currentUser.discordId)}`);
    if (!response.ok) { setSyncDetail('Sincronizarea accesului a eșuat'); return; }
    payload = await response.json().catch(() => null);
  } catch (error) {
    console.error(error);
    setSyncDetail('Sincronizarea accesului a eșuat');
    return;
  }
  if (!payload) { setSyncDetail('Sincronizarea accesului a eșuat'); return; }
  const grantsPayload = Array.isArray(payload?.grants) ? payload.grants : [];
  if (!Array.isArray(payload?.grants)) {
    testers = [];
    applyGrantsState();
    return;
  }
  if (isLeadershipUser(currentUser)) {
    const grants = grantsPayload;
    testers = directoryMembers.length
      ? directoryMembers.filter(member => String(member.name || '').trim() && (member.isTester || memberIsTester(member))).map(member => {
          const grant = grants.find(item => item.discordId === member.discordId);
          const grantMode = grant?.grantMode || member.grantMode || '';
          const grantedTests = [
            ...automaticTesterTests(member),
            ...(grantMode === 'override'
              ? (grant?.grantedTests || member.grantedTests || [])
              : [...(member.grantedTests || []), ...docsAssignedTests(member), ...(grant?.grantedTests || [])])
          ];
          return { ...member, ...grant, callsign: member.callsign, csNum: member.csNum, name: member.name, rank: member.rank, isLeadership: member.isLeadership, isConducere: member.isConducere, grantMode, grantedTests: normalizeGrantBundle(grantedTests) };
        })
      : grants.map(grant => ({ ...grant, grantedTests: normalizeGrantBundle(grant.grantedTests || []) }));
  } else {
    const ownGrant = grantsPayload.find(grant => grant.discordId === currentUser.discordId);
    currentUser.grantMode = ownGrant?.grantMode || currentUser.grantMode || '';
    currentUser.grantedTests = normalizeGrantBundle([
      ...automaticTesterTests(currentUser),
      ...(currentUser.grantMode === 'override' ? (ownGrant?.grantedTests || currentUser.grantedTests || []) : [...(currentUser.grantedTests || []), ...(ownGrant?.grantedTests || [])])
    ]);
    // Non-leadership keeps the directory populated: previously this replaced the
    // whole list with a single entry (the viewer themselves), so the Testeri page
    // showed one member until a refresh happened to re-render the old list.
    testers = (directoryMembers.length ? directoryMembers : [currentUser])
      .filter(member => String(member?.name || '').trim() && (member.isTester || memberIsTester(member)))
      .map(member => {
        const grant = grantsPayload.find(item => item.discordId === member.discordId);
        const isSelf = member.discordId === currentUser.discordId;
        const base = isSelf ? { ...member, ...currentUser } : member;
        const granted = normalizeGrantBundle([
          ...automaticTesterTests(member),
          ...(member.grantMode === 'override'
            ? (grant?.grantedTests || member.grantedTests || [])
            : [...(member.grantedTests || []), ...docsAssignedTests(member), ...(grant?.grantedTests || [])])
        ]);
        return { ...base, grantMode: member.grantMode || '', grantedTests: granted };
      });
    if (!testers.some(member => member.discordId === currentUser.discordId) && String(currentUser.name || '').trim() && memberIsTester(currentUser)) {
      testers = [{ ...currentUser, grantedTests: currentUser.grantedTests }, ...testers];
    }
  }
  applyGrantsState();
}
function startAttendanceDocsCooldown(seconds) {
  attendanceDocsCooldownUntil = Date.now() + Math.max(1, Number(seconds) || 60) * 1000;
  if (attendanceDocsCooldownTimer) clearInterval(attendanceDocsCooldownTimer);
  const updateButton = () => {
    const button = viewContent.querySelector('#attendance-docs-sync');
    if (!button) {
      clearInterval(attendanceDocsCooldownTimer);
      attendanceDocsCooldownTimer = null;
      return;
    }
    const remaining = Math.max(0, Math.ceil((attendanceDocsCooldownUntil - Date.now()) / 1000));
    if (!remaining) {
      clearInterval(attendanceDocsCooldownTimer);
      attendanceDocsCooldownTimer = null;
      button.disabled = activeAttendanceBusy || attendanceLoadPending || Boolean(attendanceSyncError) || !sheetSyncAllowedForSelectedAttendance();
      button.textContent = 'Sincronizează documentul';
      return;
    }
    button.disabled = true;
    button.textContent = `Sincronizează documentul (${remaining}s)`;
  };
  updateButton();
  attendanceDocsCooldownTimer = setInterval(updateButton, 1000);
}
function sheetSyncAllowedForSelectedAttendance() {
  return attendanceSheetSyncAllowed(activeAttendanceDate);
}
async function saveRemoteGrant(callsign, grantedTests, remove = false, targetDiscordId = '', individualRemoval = false) {
  if (!currentUser?.discordId) throw new Error('Sesiunea nu conține Discord ID.');
  const response = await fetch('/api/access/grants', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requesterId: currentUser.discordId, targetDiscordId, callsign, grantedTests, remove, individualRemoval }) });
  const payload = await parseApiResponse(response);
  if (!response.ok) throw new Error(payload.error || 'Accesul nu a putut fi salvat.');
  return payload;
}
async function parseApiResponse(response) {
  const text = await response.text();
  try { return JSON.parse(text); }
  catch { throw new Error(text.trim().slice(0, 240) || `Răspuns invalid de la server (${response.status}).`); }
}
function setSyncDetail(message) { const el = document.querySelector('#sync-detail'); if (el) el.textContent = message; }
/** @param {unknown} value @returns {string} */
function escapeHtml(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }
/** @param {unknown} value @returns {string} */
function normalizeCallsign(value) { const number = String(value || '').replace(/\D/g, ''); return number ? `M-${number.padStart(3, '0')}` : ''; }
/** @param {unknown} value @returns {number} */
function callsignNumber(value) { const digits = String(value == null ? '' : value).replace(/\D/g, ''); const n = Number(digits); return Number.isFinite(n) ? n : 0; }
const TEST_CALLSIGN_LIMITS = { 'Test ALS': 690, 'Test SMULS': 499, 'Test MOTO': 399, 'Test PILOT': 399, 'Test parașutiști': 299 };
function callsignLimitForTest(testName) { return TEST_CALLSIGN_LIMITS[testName] ?? null; }
function callsignWithinTestLimit(callsign, testName) {
  const limit = callsignLimitForTest(testName);
  if (limit === null) return true;
  const n = callsignNumber(callsign);
  return n >= 1 && n <= limit;
}
function bonusTesterCallsign(value) {
  const number = callsignNumber(value);
  return number >= 1 && number <= 399 ? String(number).padStart(3, '0') : '';
}
/** @param {Member} user @returns {boolean} */
function isLeadershipUser(user) { const cs = callsignNumber(user?.csNum || user?.callsign || user?.callSign); return Boolean(user?.accessLevel === 'leadership' || user?.isConducere || user?.isLeadership || (cs >= 1 && cs <= 20)); }
function canViewTestersRoom(user) { const cs = callsignNumber(user?.csNum || user?.callsign || user?.callSign); return cs >= 1 && cs <= 399; }
function canAccessCooldowns(user) { const cs = callsignNumber(user?.csNum || user?.callsign || user?.callSign); return (cs >= 1 && cs <= 299) || canReviewAttendance(user); }
function canViewGuide(user) { const cs = callsignNumber(user?.csNum || user?.callsign || user?.callSign); return cs >= 1 && cs <= 650; }
function isExemptFromAttendance(user) { const cs = callsignNumber(user?.csNum || user?.callsign || user?.callSign); return cs >= 1 && cs <= 4; }
function hasLeadershipCallsign(user) { const cs = callsignNumber(user?.csNum || user?.callsign || user?.callSign); return cs >= 1 && cs <= 20; }
function isLeadershipAttendanceExempt(member) {
  const callsign = callsignNumber(member?.csNum || member?.callsign || member?.callSign);
  const rank = String(member?.rank || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
  return (callsign >= 1 && callsign <= 4)
    || (callsign === 0 && ['DIRECTOR GENERAL', 'DIRECTOR ADJUNCT'].some(keyword => rank.includes(keyword)));
}
function canReviewAttendance(user) {
  if (hasLeadershipCallsign(user) || user?.canManageAttendance) return true;
  const functions = String(user?.functions || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return functions.split('|').some(value => ['HR', 'HRAV', 'HRHRAV', 'MANAGERHR', 'RESPONSABILHR'].includes(value.replace(/[^A-Z0-9]/g, '')));
}
function attendanceCallsignNumber(user) {
  const callsigns = [user?.callsign, user?.callSign, user?.csNum].map(callsignNumber).filter(value => value > 0);
  return callsigns.find(value => value <= 650) || callsigns[0] || 0;
}
function canViewAttendanceRooms(user) {
  const callsign = attendanceCallsignNumber(user);
  return canReviewAttendance(user) || (callsign >= 1 && callsign <= 650);
}
/** @param {Member} member @returns {boolean} */
function memberIsLeadership(member) { return isLeadershipUser(member); }
/** @param {any} value @returns {string} */
function leadershipTitleForCallsign(value) { const cs = callsignNumber(value);
  if (cs === 1) return 'Director General';
  if (cs >= 2 && cs <= 4) return 'Director Adjunct';
  if (cs >= 5 && cs <= 8) return 'Medic Inspector';
  if (cs >= 9 && cs <= 10) return 'Medic Chirurg';
  return '';
}
const GRADE_GROUP_ORDER = ['Conducerea departamentului', 'Medici Primari (101-115)', 'Medici Specialisti (201-230)'];
function gradeGroupFor(csNum) { const n = callsignNumber(csNum);
  if (n >= 1 && n <= 20) return 'Conducerea departamentului';
  if (n >= 101 && n <= 115) return 'Medici Primari (101-115)';
  if (n >= 201 && n <= 230) return 'Medici Specialisti (201-230)';
  return '';
}
function gradeGroupForMember(member) { return member?.gradeGroup || gradeGroupFor(member?.csNum || member?.callsign); }
/** @param {Member} user @returns {string[]} */
function automaticTesterTests(member) { const callsign = callsignNumber(member?.csNum || member?.callsign); return isLeadershipUser(member) || callsign < 100 || callsign > 299 ? [] : coreTests; }
function allowedForUser(user) { if (isLeadershipUser(user)) return catalog; return [...new Set([...automaticTesterTests(user), ...(user?.grantedTests || []), ...docsAssignedTests(user)])].filter(test => catalog.includes(test) && testDefinitions[test]); }
function memberHasTestAccess(member, test) { return !isLeadershipUser(member) && allowedForUser(member).includes(test); }
/** @param {any} value @returns {string} */
/** @param {any} member @returns {boolean} */
/** @param {unknown} value @returns {string} */
function normalizeText(value) { return String(value || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function isAdmissionChecklistReminder(value) {
  const normalize = text => normalizeText(text).replace(/[^A-Z0-9]+/g, ' ').trim();
  return normalize(value) === normalize('Verifică ținuta, tatuajele faciale, cazierul, minimum 50 de ore, controlul cu stetoscopul și drug-testul înainte de proba teoretică.');
}
function memberCanGiveTest(member, test) {
  return (member?.grantedTests || []).includes(test);
}
function docsAssignedTests(member) {
  if (member?.grantMode === 'override') return [];
  const assigned = Array.isArray(member?.eligibleSpecializations) ? member.eligibleSpecializations : [];
  return [...new Set(assigned)].filter(test => catalog.includes(test));
}
function normalizeGrantBundle(tests) {
  return [...new Set(tests)].filter(test => catalog.includes(test));
}
function memberIsTester(member) { return Boolean(member?.isTester) || isLeadershipUser(member) || automaticTesterTests(member).length > 0 || (member?.grantedTests || []).length > 0 || docsAssignedTests(member).length > 0; }
/** @param {any[]} members @returns {any[]} */
function sortMembers(members) { return [...members].sort((a, b) => { const ca = callsignNumber(a?.csNum); const cb = callsignNumber(b?.csNum); return ca - cb; }); }
function avatarUrlForMember(member, signedInUser) {
  if (member?.discordId && member.discordId === signedInUser?.discordId && signedInUser.avatar) return String(signedInUser.avatar).trim();
  return String(member?.avatar || '').trim();
}
function avatarFor(member) {
  const name = String(member?.name || '').trim();
  const initials = escapeHtml(initialsFrom(name || '??'));
  const url = avatarUrlForMember(member, currentUser);
  const colorClass = roleColors[(callsignNumber(member?.csNum) || 0) % roleColors.length];
  return url
    ? `<div class="avatar ${colorClass} has-photo"><img src="${escapeHtml(url)}" alt="${initials}" loading="lazy" onerror="this.parentElement.textContent='${initials}'"></div>`
    : `<div class="avatar ${colorClass}">${initials}</div>`;
}
function memberNameFor(member) { return String(member?.name || '').trim() || normalizeCallsign(member?.callsign) || '—'; }
function rankFor(member) { return String(member?.rank || '').trim() || String(member?.gradeGroup || '').trim() || '—'; }
function memberStatus(member) {
  const status = normalizeText(member?.status);
  if (status === 'CO CIVIL' || status === 'CO-CIVIL') return 'Co Civil';
  return ['ACTIV', 'INACTIV', 'CONCEDIU'].includes(status) ? status[0] + status.slice(1).toLowerCase() : 'Inactiv';
}
function testerFunctionsForDisplay(member) {
  const functions = normalizeText(member?.functions);
  const visibleFunctions = [
    [/A\.?\s*L\.?\s*S\.?/, 'A.L.S.'],
    [/S\.?\s*M\.?\s*U\.?\s*L\.?\s*S\.?/, 'S.M.U.L.S.'],
    [/\bTESTER\b/, 'Tester'],
    [/MOTO/, 'Moto'],
    [/PILOT/, 'Pilot'],
    [/PARACHUTIST|PARAȘUTISM/, 'Test Parasutism']
  ];
  const labels = visibleFunctions.filter(([pattern]) => pattern.test(functions)).map(([, label]) => label);
  if ((member?.grantedTests || []).includes('Test parașutiști') && !labels.includes('Test Parasutism')) labels.push('Test Parasutism');
  return labels.join(' | ') || '—';
}
function memberStatusHtml(member) {
  const status = memberStatus(member);
  const statusClass = status === 'Activ' ? 'online' : status === 'Concediu' ? 'leave' : status === 'Co Civil' ? 'civil' : 'offline';
  return `<span class="status ${statusClass}"><i></i>${status}</span>`;
}
function testTagClass(test) {
  const classes = {
    Tester: 'test-tester',
    'Test ALS': 'test-als',
    'Test SMULS': 'test-smuls',
    'Test MOTO': 'test-moto',
    'Test PILOT': 'test-pilot',
    'Test parașutiști': 'test-parachutism'
  };
  return classes[test] || 'test-neutral';
}
// Single source of truth for "which badges does this member show", so a member's
  // row in the tester table and their own profile can never disagree.
function memberAccessTests(member) {
  // Leadership always shows the single green general-access badge. Whatever sits
  // in "Functii" or in an explicit grant is irrelevant for them, so it never
  // leaks a single specialisation badge next to it.
  if (isLeadershipUser(member)) return [];
  const assignedTests = normalizeGrantBundle([...automaticTesterTests(member), ...(member.grantedTests || []), ...docsAssignedTests(member)]);
  const hasTesterBundle = coreTests.every(test => assignedTests.includes(test));
  return [...(hasTesterBundle ? ['Tester'] : []), ...assignedTests.filter(test => !hasTesterBundle || !coreTests.includes(test))];
}
function testerAccessHtml(member) {
  const visibleTests = memberAccessTests(member);
  if (!visibleTests.length) return isLeadershipUser(member) ? '<span class="tag green">Acces general</span>' : '<span class="muted">Fără teste alocate</span>';
  return visibleTests.map(test => `<span class="tag test-tag ${testTagClass(test)}">${escapeHtml(displayTestName(test))}</span>`).join('');
}
function testerRowHtml(member, index) {
  const tags = testerAccessHtml(member);
  const profileAction = hasLeadershipCallsign(currentUser) ? `<button class="more" type="button" data-member-profile="${escapeHtml(normalizeCallsign(member.callsign))}" aria-label="Vezi profilul ${escapeHtml(memberNameFor(member))}" title="Vezi profilul">•••</button>` : '';
  return `<tr><td>${escapeHtml(normalizeCallsign(member.callsign))}</td><td><div class="tester">${avatarFor(member)}<span>${escapeHtml(memberNameFor(member))}</span></div></td><td>${escapeHtml(rankFor(member))}</td><td><div class="tags">${tags}</div></td><td>${memberStatusHtml(member)}</td><td>${profileAction}</td></tr>`;
}
function testerTableHtml(members) {
  return `<div class="table-wrap"><table class="tester-access-table"><colgroup><col class="tester-callsign-column"><col class="tester-name-column"><col class="tester-rank-column"><col class="tester-tests-column"><col class="tester-status-column"><col class="tester-action-column"></colgroup><thead><tr><th>CALLSIGN</th><th>TESTER</th><th>RANK</th><th>TESTE ALOCATE</th><th>STATUS</th><th></th></tr></thead><tbody>${members.map((member, index) => testerRowHtml(member, index)).join('')}</tbody></table></div>`;
}
function currentFilteredTesters() {
  const q = String(document.querySelector('#search')?.value || '').trim().toLowerCase();
  return testers.filter(member => {
    const haystack = `${memberNameFor(member)} ${member.callsign || ''} ${(member.grantedTests || []).join(' ')} ${member.rank || ''}`.toLowerCase();
    if (q && !haystack.includes(q)) return false;
    if (activeTesterFilter !== 'all' && !memberCanGiveTest(member, activeTesterFilter)) return false;
    return true;
  });
}
const RESIDENT_TESTER_PATTERN = /S\.?\s*M\.?\s*U\.?\s*L\.?\s*S\.?|MOTO|A\.?\s*L\.?\s*S\.?|PILOT/;
const DASHBOARD_GROUPS = [
  { label: 'Conducere', members: member => (callsignNumber(member?.csNum) >= 1 && callsignNumber(member?.csNum) <= 20) },
  { label: 'Medici Primari', members: member => { const cs = callsignNumber(member?.csNum); return cs >= 101 && cs <= 115; } },
  { label: 'Medici Specialisti', members: member => { const cs = callsignNumber(member?.csNum); return cs >= 201 && cs <= 230; } },
  { label: 'Medici Rezidenți', members: member => { const cs = callsignNumber(member?.csNum); return cs >= 301 && cs <= 340 && RESIDENT_TESTER_PATTERN.test(normalizeText(member?.functions)); } }
];
function renderRows(list = testers) {
  const query = String(document.querySelector('#search')?.value || '').trim();
  const filtered = currentFilteredTesters();
  if (rows) rows.innerHTML = query ? filtered.map((member, index) => testerRowHtml(member, index)).join('') : '';
  if (testerGroups) {
    testerGroups.innerHTML = !query
      ? '<div class="empty-state">Caută un tester după nume sau callsign.</div>'
      : filtered.length
        ? filtered.map(testerSearchResultHtml).join('')
        : '<div class="empty-state">Nu există testeri pentru căutarea și filtrul selectate.</div>';
  }
  const count = document.querySelector('#tester-count');
  if (count) count.textContent = list.length;
  const active = document.querySelector('#active-count');
  if (active) active.textContent = list.length;
}
function testerSearchResultHtml(member) {
  return `<article class="tester-search-result"><div class="search-result-person">${avatarFor(member)}<div><strong>${escapeHtml(memberNameFor(member))}</strong><small>${escapeHtml(normalizeCallsign(member.callsign))} · ${escapeHtml(rankFor(member))}</small></div></div><div class="search-result-tests tags">${testerAccessHtml(member)}</div>${memberStatusHtml(member)}</article>`;
}
/** @type {Member[]} */
let directoryMembers = [];
let departmentMembers = [];
let memberFunctionCatalog = [];
let membersRoomLoaded = false;
let membersRoomRequest = null;
let membersRoomError = '';
let cooldownPayerMembers = [];
let cooldownPayersLoaded = false;
let cooldownPayersRequest = null;
async function loadCooldownPayers() {
  if (cooldownPayersLoaded) return;
  if (cooldownPayersRequest) return cooldownPayersRequest;
  cooldownPayersRequest = (async () => {
    try {
      if (!currentUser?.discordId) throw new Error('Sesiunea nu conține Discord ID.');
      const query = new URLSearchParams({ requesterId: currentUser.discordId, view: 'cooldown-payers' });
      const response = await fetch(`/api/access/directory?${query}`);
      const payload = await parseApiResponse(response);
      if (!response.ok) throw new Error(payload.error || 'Lista plătitorilor nu a putut fi încărcată.');
      if (!Array.isArray(payload.members)) throw new Error('Răspuns invalid de la lista plătitorilor.');
      cooldownPayerMembers = payload.members;
      cooldownPayersLoaded = true;
    } catch (error) {
      cooldownPayerMembers = [];
      cooldownPayersLoaded = false;
      console.error('Cooldown payers load failed:', error);
      throw error;
    }
  })();
  try {
    await cooldownPayersRequest;
  } finally {
    cooldownPayersRequest = null;
  }
}
async function loadDirectory() {
  if (!currentUser?.discordId) return;
  cooldownPayersLoaded = false;
  cooldownPayerMembers = [];
  let response;
  try {
    response = await fetch(`/api/access/directory?requesterId=${encodeURIComponent(currentUser.discordId)}`);
  } catch (error) {
    console.error('Directory load failed:', error);
    directoryMembers = [];
    renderRows();
    renderDashboardData();
    refreshCurrentView();
    return;
  }
  if (!response.ok) { directoryMembers = []; return; }
  let payload;
  try { payload = await response.json(); }
  catch (error) {
    console.error('Directory response could not be parsed:', error);
    directoryMembers = [];
    return;
  }
  directoryMembers = (Array.isArray(payload?.members) ? payload.members : []).filter(member => String(member?.name || '').trim());
  const currentDirectoryMember = directoryMembers.find(member => member.discordId === currentUser.discordId);
  if (currentDirectoryMember && !isLeadershipUser(currentUser)) {
    currentUser.grantMode = currentDirectoryMember.grantMode || '';
    currentUser.grantedTests = currentUser.grantMode === 'override'
      ? (currentDirectoryMember.grantedTests || [])
      : normalizeGrantBundle([...(currentUser.grantedTests || []), ...(currentDirectoryMember.grantedTests || [])]);
  }
  await loadTestRunCounts();
  testers = directoryMembers.filter(member => member.isTester || memberIsTester(member)).map(member => ({ ...member, grantedTests: normalizeGrantBundle([...automaticTesterTests(member), ...(member.grantedTests || []), ...docsAssignedTests(member)]) }));
  applyGrantsState();
}
function renderDashboardData() {
  const testerList = document.querySelector('#tester-statistics-list');
  if (testerList) {
    const groups = DASHBOARD_GROUPS.map(group => ({ label: group.label, members: sortMembers(testers.filter(group.members)) })).filter(group => group.members.length);
    const orphan = sortMembers(testers.filter(member => !DASHBOARD_GROUPS.some(group => group.members(member))));
    if (orphan.length) groups.push({ label: 'Alți membri', members: orphan });
    const rowHtml = member => {
      const directoryMember = directoryMembers.find(item => item.discordId === member.discordId);
      const displayMember = directoryMember ? { ...member, ...directoryMember, grantedTests: member.grantedTests } : member;
      const key = String(displayMember.discordId || normalizeCallsign(displayMember.callsign));
      return `<tr><td>${escapeHtml(normalizeCallsign(displayMember.callsign))}</td><td><div class="tester">${avatarFor(displayMember)}<span>${escapeHtml(memberNameFor(displayMember))}</span></div></td><td>${escapeHtml(rankFor(displayMember))}</td><td><div class="tags statistics-processed-cell">${processedTestBadgesHtml(displayMember, processedTestCounts)}</div></td><td><button type="button" class="outline site-guide-frame statistics-tests-toggle" data-statistics-member="${escapeHtml(key)}">Teste</button></td></tr>`;
    };
    testerList.innerHTML = groups.length ? groups.map(group => `<section class="tester-group"><h3>${escapeHtml(group.label)}</h3><div class="table-wrap"><table class="tester-access-table statistics-access-table"><colgroup><col class="tester-callsign-column"><col class="tester-name-column"><col class="tester-rank-column"><col class="statistics-processed-col"><col class="tester-action-column"></colgroup><thead><tr><th>CALLSIGN</th><th>TESTER</th><th>RANK</th><th>TESTE PROCESATE</th><th></th></tr></thead><tbody>${group.members.map(rowHtml).join('')}</tbody></table></div></section>`).join('') : '<div class="empty-state">Nu există testeri.</div>';
  }
  const overview = document.querySelector('#overview-view');
  if (overview) overview.dataset.updatedAt = new Date().toISOString();
}
function processedTestGroups(member) {
  const grantedTests = [...automaticTesterTests(member), ...(member?.grantedTests || []), ...docsAssignedTests(member)];
  const assignedTests = [...new Set(grantedTests)].filter(test => catalog.includes(test));
  const hasTesterBundle = coreTests.every(test => assignedTests.includes(test));
  return [
    ...(hasTesterBundle ? [{ label: 'Tester', tests: coreTests }] : []),
    ...assignedTests
      .filter(test => !hasTesterBundle || !coreTests.includes(test))
      .map(test => ({ label: displayTestName(test), tests: [test] }))
  ];
}
function processedTestBadgesHtml(member, counts) {
  if (isLeadershipUser(member)) return '<span class="statistics-no-processed-tests">—</span>';
  const memberId = String(member?.discordId || normalizeCallsign(member?.callsign));
  const memberCounts = counts[memberId] || {};
  const groups = processedTestGroups(member).filter(group =>
    !(callsignNumber(member?.callsign) === 1 && group.tests.includes('Test SMULS'))
  );
  return groups.length
    ? groups.map(group => {
      const count = group.tests.reduce((total, test) => total + (Number(memberCounts[test]) || 0), 0);
      const colorClass = testTagClass(group.label === 'Tester' ? group.label : group.tests[0]);
      return `<span class="statistics-processed-badge test-tag ${colorClass}"><span>${escapeHtml(group.label)}</span><strong>${count}</strong></span>`;
    }).join('')
    : '<span class="statistics-no-processed-tests">—</span>';
}
function renderStatisticsView() {
  return `<div class="panel view-panel statistics-view"><div class="panel-head"><div><h2>Statistica Teste</h2><p class="muted">Testerii și testele înregistrate pentru fiecare persoană.</p></div></div><section class="tester-statistics-list" id="tester-statistics-list" aria-label="Statistica testerilor"></section></div>`;
}
function renderProfileData() {
  if (!currentUser) return;
  const directoryMember = directoryMembers.find(member => member.discordId === currentUser.discordId || normalizeCallsign(member.callsign) === normalizeCallsign(currentUser.callsign || currentUser.callSign));
  const grantMode = directoryMember?.grantMode || currentUser.grantMode || '';
  const profileGrantedTests = grantMode === 'override'
    ? (directoryMember?.grantMode === 'override' ? directoryMember.grantedTests : currentUser.grantedTests)
    : [...(currentUser.grantedTests || []), ...(directoryMember?.grantedTests || []), ...docsAssignedTests(directoryMember || currentUser)];
  const profile = { ...currentUser, ...(directoryMember || {}), grantMode, name: currentUser.discordDisplayName || currentUser.discordUsername || currentUser.displayName || directoryMember?.name || currentUser.name, avatar: currentUser.avatar || directoryMember?.avatar, grantedTests: normalizeGrantBundle(profileGrantedTests || []) };
  const name = memberNameFor(profile);
  const callsign = normalizeCallsign(profile.callsign || profile.callSign);
  const avatar = document.querySelector('#profile-avatar');
  if (avatar) avatar.innerHTML = avatarFor(profile);
  document.querySelector('#profile-name').textContent = name;
  document.querySelector('#profile-callsign').textContent = callsign || '—';
  document.querySelector('#profile-member-name').textContent = String(directoryMember?.name || currentUser.name || '—').trim();
  document.querySelector('#profile-member-rank').textContent = String(directoryMember?.rank || currentUser.rank || '—').trim();
  const profileTests = document.querySelector('#profile-tests');
  if (profileTests) profileTests.innerHTML = profileTestTagsHtml(profile);
  const profileHistory = document.querySelector('#profile-test-history');
  if (profileHistory) profileHistory.innerHTML = testerTestCountGridHtml(profile);
  const profileAttendance = document.querySelector('#profile-attendance');
  if (profileAttendance) profileAttendance.innerHTML = renderAttendanceProfilePanel(profile, {
    loaded: activityDataLoaded
  });
}
function themeStorageKey(user) {
  return `${THEME_STORAGE_PREFIX}${String(user?.discordId || '')}`;
}
function ensureChristmasSnowfall() {
  const snowfall = document.querySelector('#christmas-snowfall');
  if (!snowfall || snowfall.childElementCount) return;
  const symbols = ['❄', '❅', '❆'];
  const flakes = document.createDocumentFragment();
  for (let index = 0; index < 36; index += 1) {
    const flake = document.createElement('span');
    const duration = 9 + Math.random() * 12;
    flake.className = 'christmas-snowflake';
    flake.textContent = symbols[index % symbols.length];
    flake.style.setProperty('--snow-x', `${Math.random() * 100}vw`);
    flake.style.setProperty('--snow-y', `${Math.random() * 100}vh`);
    flake.style.setProperty('--snow-size', `${14 + Math.random() * 10}px`);
    flake.style.setProperty('--snow-opacity', `${0.22 + Math.random() * 0.42}`);
    flake.style.setProperty('--snow-duration', `${duration}s`);
    flake.style.setProperty('--snow-delay', `${-Math.random() * duration}s`);
    flake.style.setProperty('--snow-drift', `${Math.round(Math.random() * 80 - 40)}px`);
    flake.style.setProperty('--snow-rotation', `${Math.floor(Math.random() * 360)}deg`);
    flakes.appendChild(flake);
  }
  snowfall.appendChild(flakes);
}
function applyUserTheme(user, theme = readStored(themeStorageKey(user), STANDARD_THEME)) {
  const selectedTheme = [STANDARD_THEME, ECLIPSE_THEME, CHRISTMAS_THEME].includes(theme) ? theme : STANDARD_THEME;
  const eclipseTheme = selectedTheme !== STANDARD_THEME;
  document.body.classList.toggle('eclipse-theme', eclipseTheme);
  document.body.classList.toggle('christmas-theme', selectedTheme === CHRISTMAS_THEME);
  if (selectedTheme === CHRISTMAS_THEME) ensureChristmasSnowfall();
  const button = document.querySelector('#profile-theme-toggle');
  const footerTitle = document.querySelector('#sidebar-theme-title');
  const footerSubtitle = document.querySelector('#sidebar-theme-subtitle');
  const brandSubtitle = document.querySelector('#eclipse-brand-subtitle');
  if (footerTitle) footerTitle.textContent = selectedTheme === CHRISTMAS_THEME ? 'Ediție de Crăciun' : 'Sistem medical';
  if (footerSubtitle) footerSubtitle.textContent = selectedTheme === CHRISTMAS_THEME ? 'Sărbători fericite' : 'v2.0.0 – Eclipse';
  if (brandSubtitle) brandSubtitle.textContent = selectedTheme === CHRISTMAS_THEME ? 'SPITAL DE CRĂCIUN' : 'MEDICAL SYSTEM';
  document.querySelectorAll('#profile-theme-picker [data-theme-choice]').forEach(option => {
    option.setAttribute('aria-pressed', String(option.dataset.themeChoice === selectedTheme));
  });
  if (button) {
    const themeLabels = { [STANDARD_THEME]: 'standard', [ECLIPSE_THEME]: 'Eclipse', [CHRISTMAS_THEME]: 'Crăciun' };
    const themeIcons = { [STANDARD_THEME]: '◐', [ECLIPSE_THEME]: '◉', [CHRISTMAS_THEME]: '❄' };
    button.dataset.theme = selectedTheme;
    button.title = `Tema ${themeLabels[selectedTheme]} este activă. Apasă pentru a selecta altă temă.`;
    const icon = button.querySelector('span[aria-hidden="true"]');
    if (icon) icon.textContent = themeIcons[selectedTheme];
  }
}
const TEST_ICONS = { admission: '🎓', transfer: '⇄', certificate: '🩺', als: '✚', smuls: '✳', moto: '🏍', pilot: '🚁', parachutism: '🪂' };
function testKindClass(test) {
  return ({ 'Test admitere': 'admission', 'Test transfer': 'transfer', 'Adeverință medicală': 'certificate', 'Test ALS': 'als', 'Test SMULS': 'smuls', 'Test MOTO': 'moto', 'Test PILOT': 'pilot', 'Test parașutiști': 'parachutism' })[test] || '';
}
function testerTestCountGridHtml(member) {
  const tests = allowedForUser(member);
  if (!tests.length) return '<p class="statistics-no-tests muted">Nu are teste alocate.</p>';
  const counts = testRunCounts[member.discordId] || {};
  const hasTesterTests = coreTests.some(test => tests.includes(test));
  const countCard = test => `<div class="statistics-test-count test-tag ${testTagClass(test)}" data-test-kind="${testKindClass(test)}"><i class="stat-icon" aria-hidden="true">${TEST_ICONS[testKindClass(test)] || '✚'}</i><span>${escapeHtml(displayTestName(test))}</span><strong>${Number(counts[test]) || 0}</strong></div>`;
  const visibleTests = tests.filter(test => !coreTests.includes(test));
  const bundleCard = hasTesterTests
    ? `<details class="statistics-test-bundle"><summary class="statistics-test-count test-tag ${testTagClass('Tester')}" data-test-kind="tester"><i class="stat-icon" aria-hidden="true">👤</i><span>TESTER</span><span class="statistics-test-bundle-toggle" aria-hidden="true">⌄</span><strong>${coreTests.reduce((total, test) => total + (Number(counts[test]) || 0), 0)}</strong></summary><div class="statistics-test-bundle-details">${coreTests.map(countCard).join('')}</div></details>`
    : '';
  return bundleCard + visibleTests.map(countCard).join('');
}
function profileTestTagsHtml(member, canRemove = false) {
  const visibleTests = memberAccessTests(member);
  if (!visibleTests.length && isLeadershipUser(member)) return '<span class="profile-test-tag-item"><span class="tag green">Acces general</span></span>';
  return visibleTests.length
    ? visibleTests.map(test => {
      const canRemoveTest = canRemove && !(test === 'Tester' && automaticTesterTests(member).length === coreTests.length);
      return `<span class="profile-test-tag-item"><span class="tag test-tag ${testTagClass(test)}">${escapeHtml(displayTestName(test))}</span>${canRemoveTest ? `<button class="profile-test-remove" type="button" data-remove-profile-test="${escapeHtml(test)}" aria-label="Scoate ${escapeHtml(displayTestName(test))}" title="Scoate ${escapeHtml(displayTestName(test))}">×</button>` : ''}</span>`;
    }).join('')
    : '<span class="muted">Nu ai certificări sau teste alocate.</span>';
}
async function loadTestRunCounts() {
  if (!currentUser?.discordId) { testRunCounts = {}; processedTestCounts = {}; return; }
  try {
    const response = await fetch(`/api/access/test-results?requesterId=${encodeURIComponent(currentUser.discordId)}`);
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Istoricul testelor nu a putut fi încărcat.');
    testRunCounts = {};
    processedTestCounts = {};
    for (const item of payload.counts || []) {
      testRunCounts[item.discordId] ||= {};
      testRunCounts[item.discordId][item.testName] = Number(item.count) || 0;
    }
    for (const item of payload.processedCounts || payload.counts || []) {
      processedTestCounts[item.discordId] ||= {};
      processedTestCounts[item.discordId][item.testName] = Number(item.count) || 0;
    }
  } catch (error) {
    testRunCounts = {};
    processedTestCounts = {};
    console.error('Test history load failed:', error);
  }
}
async function resetAllTestCounts() {
  const button = document.querySelector('#admin-reset-tests');
  const status = document.querySelector('#admin-reset-status');
  if (!hasLeadershipCallsign(currentUser)) { status.textContent = 'Doar conducerea cu callsign 001–020 poate reseta testele.'; return; }
  if (!window.confirm('Resetezi numărul testelor susținute pentru toți membrii? Această acțiune nu poate fi anulată.')) return;
  button.disabled = true;
  status.textContent = 'Se resetează…';
  try {
    const response = await fetch('/api/access/test-results', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requesterId: currentUser.discordId, action: 'reset-counts' }) });
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Numărătorile nu au putut fi resetate.');
    await loadTestRunCounts();
    renderProfileData();
    renderDashboardData();
    refreshCurrentView();
    status.textContent = `Resetare finalizată. Rezultate șterse: ${Number(payload.cleared) || 0}.`;
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}
async function importLifetimeTestCounts() {
  const button = document.querySelector('#admin-import-lifetime-tests');
  const status = document.querySelector('#admin-reset-status');
  if (!hasLeadershipCallsign(currentUser)) { status.textContent = 'Doar conducerea cu callsign 001–020 poate importa testele.'; return; }
  if (!window.confirm('Importă toate rezultatele din TEST_LIFETIME pentru membrii actuali și reactivează contoarele arhivate?')) return;
  button.disabled = true;
  status.textContent = 'Se importă istoricul din TEST_LIFETIME…';
  try {
    const response = await fetch('/api/access/test-results', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requesterId: currentUser.discordId, action: 'import-lifetime-counts' })
    });
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Testele din arhivă nu au putut fi importate.');
    await loadTestRunCounts();
    renderProfileData();
    renderDashboardData();
    refreshCurrentView();
    status.textContent = `Import finalizat: ${Number(payload.imported) || 0} rezultate adăugate, ${Number(payload.reassigned) || 0} realocate pentru ${Number(payload.members) || 0} membri activi; ${Number(payload.skipped) || 0} rânduri ignorate.`;
  } catch (error) {
    status.textContent = error.message || 'Testele din arhivă nu au putut fi importate.';
  } finally {
    button.disabled = false;
  }
}
async function recordTestRun(testName, result = '', details = {}) {
  if (!currentUser?.discordId) throw new Error('Sesiunea nu conține Discord ID.');
  const response = await fetch('/api/access/test-results', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...details, requesterId: currentUser.discordId, testName, result }) });
  const payload = await parseApiResponse(response);
  if (!response.ok) throw new Error(payload.error || 'Testul susținut nu a putut fi înregistrat.');
  testRunCounts[currentUser.discordId] ||= {};
  testRunCounts[currentUser.discordId][testName] = (testRunCounts[currentUser.discordId][testName] || 0) + 1;
  processedTestCounts[currentUser.discordId] ||= {};
  processedTestCounts[currentUser.discordId][testName] = (processedTestCounts[currentUser.discordId][testName] || 0) + 1;
  renderDashboardData();
  return payload;
}
function renderAvailableTestsSubmenu() {
  const submenu = document.querySelector('#available-tests-submenu');
  const bonusNav = document.querySelector('#bonuses-nav');
  if (bonusNav) bonusNav.hidden = !hasLeadershipCallsign(currentUser);
  const adventCalendarNav = document.querySelector('#advent-calendar-nav');
  if (adventCalendarNav) adventCalendarNav.hidden = !currentUser?.discordId;
  const attendanceNav = document.querySelector('#attendance-nav');
  if (attendanceNav) attendanceNav.hidden = !currentUser?.discordId || !canViewAttendanceRooms(currentUser);
  const activityNav = document.querySelector('#activity-nav');
  if (activityNav) activityNav.hidden = !canViewAttendanceRooms(currentUser);
  const activeAttendanceNav = document.querySelector('#active-attendance-nav');
  if (activeAttendanceNav) activeAttendanceNav.hidden = !canViewAttendanceRooms(currentUser);
  const guideNav = document.querySelector('#guide-nav');
  if (guideNav) guideNav.hidden = !canViewGuide(currentUser);
  renderGuideSubmenu();
  const testersNav = document.querySelector('.nav-item[data-view="testers"]');
  if (testersNav) testersNav.hidden = !canViewTestersRoom(currentUser);
  const cooldownNav = document.querySelector('.nav-item[data-view="cooldowns"]');
  if (cooldownNav) cooldownNav.hidden = !canAccessCooldowns(currentUser);
  if (!submenu || !currentUser) return;
  const selectedTest = window.history.state?.view === 'test' ? window.history.state.testName : '';
  const tests = allowedForUser(currentUser);
  const items = tests.map(test => `<button type="button" class="nav-subitem ${selectedTest === test ? 'active' : ''}" data-available-test="${escapeHtml(test)}">${escapeHtml(displayTestName(test))}</button>`);
  if (hasLeadershipCallsign(currentUser)) {
    items.push(`<button type="button" class="nav-subitem ${window.history.state?.view === 'certifica-trusa' ? 'active' : ''}" data-certifica-trusa>Certificat Trusa</button>`);
  }
  submenu.innerHTML = items.length ? items.join('') : '<span class="nav-submenu-empty">Nu ai teste disponibile.</span>';
}
function renderGuideSubmenu() {
  const submenu = document.querySelector('#guide-submenu');
  if (!submenu) return;
  submenu.hidden = window.history.state?.view !== 'guide';
  const sections = guideSections.length ? guideSections : GUIDE_SECTIONS;
  submenu.innerHTML = sections.map(([key, label]) => `<button type="button" class="nav-subitem ${selectedGuideSection === key ? 'active' : ''}" data-guide-section="${key}">${escapeHtml(label)}</button>`).join('');
}
function renderGuideView() {
  if (!guideContentPromise && !guideLoadError) loadGuideContent();
  const sections = guideSections.length ? guideSections : GUIDE_SECTIONS;
  const section = sections.find(([key]) => key === selectedGuideSection)?.[0] || 'introducere';
  const title = sections.find(([key]) => key === section)?.[1] || 'Introducere';
  const content = guideContent[section];
  if (!content) {
    const message = guideLoadError
      ? `<p class="muted">Ghidul nu s-a putut încărca: ${escapeHtml(guideLoadError)}</p><button type="button" class="outline" data-guide-retry>Încearcă din nou</button>`
      : '<p class="muted">Se încarcă ghidul spitalului…</p>';
    return `<section class="panel guide-panel"><div class="guide-empty-state"><span class="guide-empty-icon" aria-hidden="true">${guideLoadError ? '⚠️' : '📖'}</span><div>${message}</div></div></section>`;
  }
  const editor = hasLeadershipCallsign(currentUser)
    ? '<div class="guide-editor-toolbar"><button type="button" class="outline" data-guide-edit-action="start">Editează secțiunea</button><button type="button" class="primary" data-guide-edit-action="save" hidden>Salvează modificările</button><button type="button" class="outline" data-guide-edit-action="cancel" hidden>Anulează</button><span class="guide-editor-status" role="status" aria-live="polite"></span></div>'
    : '';
  const warning = guideLoadWarning
    ? `<p class="guide-load-warning" role="status"><span class="guide-load-warning-icon" aria-hidden="true">ⓘ</span><span>${escapeHtml(guideLoadWarning)}</span></p>`
    : '';
  const theme = document.body.classList.contains('christmas-theme') ? 'christmas' : document.body.classList.contains('eclipse-theme') ? 'eclipse' : 'standard';
  return `<section class="panel guide-panel guide-theme-${theme}">${warning}<div class="panel-head"><div class="guide-heading"><p class="eyebrow"><span aria-hidden="true">✚</span> GHID SPITAL · SECȚIUNE INTERNĂ</p><h2>${escapeHtml(title)}</h2><p class="muted">Informațiile și imaginile ghidului spitalului sunt integrate aici în Panel Medici.</p></div>${editor}</div><article class="guide-official-content" data-guide-section-content="${section}"><div class="section active" id="${section}">${content}</div></article></section>`;
}
function renderCertificaTrusaView() {
  const content = GUIDE_CONTENT['certifica-trusa'];
  const sections = content.sections.map(([title, paragraphs]) => `<section class="content-card"><h3>${escapeHtml(title)}</h3>${paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('')}</section>`).join('');
  const theme = document.body.classList.contains('christmas-theme') ? 'christmas' : document.body.classList.contains('eclipse-theme') ? 'eclipse' : 'standard';
  return `<section class="panel guide-panel guide-theme-${theme} certifica-trusa-panel"><div class="panel-head"><div><p class="eyebrow">MATERIAL DE STUDIU</p><h2>Certificat Trusa</h2><p class="muted">${escapeHtml(content.intro)}</p></div></div><article class="guide-official-content certifica-trusa-content">${sections}</article></section>`;
}
function openGuideSectionFromContent(sectionId) {
  const sections = guideSections.length ? guideSections : GUIDE_SECTIONS;
  if (!sections.some(([key]) => key === sectionId)) return;
  selectedGuideSection = sectionId;
  if (window.history.state?.view === 'guide') {
    viewContent.innerHTML = renderGuideView();
    wireGuideContentEvents();
    renderGuideSubmenu();
  }
}
function wireGuideContentEvents() {
  const host = viewContent.querySelector('.guide-official-content');
  if (!host) return;
  if (!host.dataset.guideCopyGuardWired) {
    host.dataset.guideCopyGuardWired = 'true';
    host.addEventListener('copy', event => { if (!host.isContentEditable) event.preventDefault(); });
    host.addEventListener('cut', event => { if (!host.isContentEditable) event.preventDefault(); });
    host.addEventListener('selectstart', event => { if (!host.isContentEditable) event.preventDefault(); });
    host.addEventListener('contextmenu', event => { if (!host.isContentEditable) event.preventDefault(); });
    host.addEventListener('keydown', event => {
      if (!host.isContentEditable && (event.ctrlKey || event.metaKey) && ['a', 'c', 'x'].includes(event.key.toLocaleLowerCase())) event.preventDefault();
    });
  }
  host.querySelectorAll('.section').forEach(section => {
    const firstTab = section.querySelector('.jaf-btn[data-jaf]');
    const firstPanel = firstTab && section.querySelector(`.jaf-content.${CSS.escape(firstTab.dataset.jaf)}`);
    if (!firstTab || !firstPanel) return;
    section.querySelectorAll('.jaf-btn').forEach(button => button.classList.toggle('active', button === firstTab));
    section.querySelectorAll('.jaf-content').forEach(panel => { panel.style.display = panel === firstPanel ? 'block' : 'none'; });
  });
  if (viewContent.dataset.guideEventsWired) return;
  viewContent.dataset.guideEventsWired = 'true';
  viewContent.addEventListener('click', event => {
    const activeHost = viewContent.querySelector('.guide-official-content');
    const editorAction = event.target.closest('[data-guide-edit-action]');
    if (editorAction) {
      event.preventDefault();
      if (editorAction.dataset.guideEditAction === 'start') {
        activeHost.contentEditable = 'true';
        activeHost.classList.add('guide-editing');
        viewContent.querySelector('[data-guide-edit-action="start"]').hidden = true;
        viewContent.querySelector('[data-guide-edit-action="save"]').hidden = false;
        viewContent.querySelector('[data-guide-edit-action="cancel"]').hidden = false;
        viewContent.querySelector('.guide-editor-status').textContent = 'Modifică textul direct în ghid, apoi salvează.';
        activeHost.focus();
      } else if (editorAction.dataset.guideEditAction === 'cancel') {
        viewContent.innerHTML = renderGuideView();
        wireGuideContentEvents();
        renderGuideSubmenu();
      } else if (editorAction.dataset.guideEditAction === 'save') {
        saveGuideSection();
      }
      return;
    }
    if (!activeHost) return;
    const guideTarget = event.target.closest('[data-guide-target]');
    if (guideTarget && activeHost.contains(guideTarget)) {
      event.preventDefault();
      openGuideSectionFromContent(guideTarget.dataset.guideTarget);
      return;
    }
    const jafTab = event.target.closest('[data-guide-jaf-tab]');
    if (jafTab && activeHost.contains(jafTab)) {
      const section = jafTab.closest('.section');
      const targetId = jafTab.dataset.guideJafTab;
      const targetPanel = section?.querySelector(`.jaf-content.${CSS.escape(targetId)}`);
      if (!targetPanel) return;
      section.querySelectorAll('.jaf-btn').forEach(button => button.classList.toggle('active', button === jafTab));
      section.querySelectorAll('.jaf-content').forEach(panel => { panel.style.display = panel === targetPanel ? 'block' : 'none'; });
      return;
    }
    const jafOpen = event.target.closest('[data-guide-jaf-open]');
    if (jafOpen && activeHost.contains(jafOpen)) {
      activeHost.querySelectorAll('.section').forEach(section => section.classList.toggle('active', section.id === 'ghid-jaf'));
      const tab = activeHost.querySelector(`#ghid-jaf [data-guide-jaf-tab="${CSS.escape(jafOpen.dataset.guideJafOpen)}"]`);
      tab?.click();
      return;
    }
    const mapAction = event.target.closest('[data-guide-map-action]');
    if (mapAction && activeHost.contains(mapAction)) {
      const mapModal = activeHost.querySelector('#rpMapModal');
      if (mapModal) mapModal.style.display = mapAction.dataset.guideMapAction === 'open' ? 'flex' : 'none';
      return;
    }
    const mapModal = event.target.closest('#rpMapModal');
    if (mapModal && event.target === mapModal) mapModal.style.display = 'none';
  });
}
async function saveGuideSection() {
  const host = viewContent.querySelector('.guide-official-content');
  const saveButton = viewContent.querySelector('[data-guide-edit-action="save"]');
  const status = viewContent.querySelector('.guide-editor-status');
  const section = host?.dataset.guideSectionContent;
  if (!host || !section || !currentUser?.discordId || !saveButton || !status) return;
  saveButton.disabled = true;
  status.textContent = 'Se salvează…';
  try {
    const response = await fetch('/api/guide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section, content: host.innerHTML })
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload?.error || `HTTP ${response.status}`);
    guideContent[section] = payload.content;
    viewContent.innerHTML = renderGuideView();
    wireGuideContentEvents();
    renderGuideSubmenu();
  } catch (error) {
    console.error('Guide section save failed:', error);
    status.textContent = error.message || 'Salvarea secțiunii a eșuat.';
    saveButton.disabled = false;
  }
}
async function loadGuideContent() {
  if (guideContentPromise) return guideContentPromise;
  guideLoadError = '';
  guideLoadWarning = '';
  guideContentPromise = fetch('/api/guide').then(async response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
    return response;
  }).catch(async apiError => {
    const response = await fetch('/assets/guide/index.html');
    if (!response.ok) throw new Error(`${apiError.message}; copia locală a răspuns cu HTTP ${response.status}`);
    guideLoadWarning = 'Serverul ghidului a răspuns cu o eroare. Îți afișăm copia ghidului inclusă în site ca să poți citi informațiile; editările salvate recent online pot lipsi, iar salvarea modificărilor va funcționa din nou când serviciul își revine.';
    return response;
  }).then(async response => {
    if (response.headers.get('X-Guide-Overrides-Status') === 'unavailable') {
      guideLoadWarning = 'Ghidul este disponibil, dar modificările salvate nu pot fi citite momentan.';
    }
    const source = await response.text();
    const document = new DOMParser().parseFromString(source, 'text/html');
    const sections = [...document.querySelectorAll('.section[id]')];
    const sectionIds = new Set(sections.map(section => section.id));
    const repartitionSection = document.querySelector('#repartizare-zone.section');
    if (repartitionSection) {
      repartitionSection.innerHTML = '<div style="max-width:1100px;margin:0 auto;padding:24px;border-radius:24px;background:#f3f7ff"><h2 style="margin:0 0 16px;text-align:center;color:#245ab1">Repartizare Zone</h2><img src="img_repartizare_noua.png" alt="Harta de repartizare a zonelor medicale" style="display:block;width:100%;height:auto;max-height:78vh;object-fit:contain;margin:0 auto;border-radius:16px"></div>';
    }
    const guideDocumentUrl = new URL('/assets/guide/index.html', window.location.origin);
    const localGuideAsset = value => {
      const resolved = new URL(value, guideDocumentUrl);
      if (resolved.origin !== window.location.origin || !resolved.pathname.startsWith('/assets/guide/')) return value;
      return `${resolved.pathname}${resolved.search}${resolved.hash}`;
    };
    const sectionLabels = [...document.querySelectorAll('.sidebar-links [onclick*="showSection("]')].map(button => {
      const key = button.getAttribute('onclick').match(/showSection\(['"]([^'"]+)/)?.[1];
      return key && sectionIds.has(key) ? [key, button.textContent.trim().split(/\s+/).join(' ')] : null;
    }).filter(Boolean);
    document.querySelectorAll('[onclick*="rpOpenMapModal("], [onclick*="rpCloseMapModal("]').forEach(element => {
      const action = element.getAttribute('onclick') || '';
      if (action.includes('rpOpenMapModal(')) element.dataset.guideMapAction = 'open';
      else if (action.includes('rpCloseMapModal(')) element.dataset.guideMapAction = 'close';
    });
    document.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
      const href = link.getAttribute('href') || '';
      const localUrl = localGuideAsset(href);
      if (localUrl === href && /^(?:https?:)?\/\//i.test(href)) link.remove();
      else if (localUrl !== href) link.setAttribute('href', localUrl);
    });
    const guideStyle = document.createElement('style');
    guideStyle.textContent = '/* Font Awesome loaded externally by the source guide is intentionally omitted in the integrated page. */';
    document.head.append(guideStyle);
    document.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
      if (/^https?:/i.test(link.getAttribute('href') || '')) link.remove();
    });
    document.querySelectorAll('style').forEach(style => {
      style.textContent = style.textContent.replace(/url\(\s*(['"]?)(?!#)([^)'"]+)\1\s*\)/gi, (match, quote, url) => {
        const localUrl = localGuideAsset(url.trim());
        return localUrl === url.trim() ? match : `url("${localUrl}")`;
      });
    });
    document.querySelectorAll('script').forEach(script => script.remove());
    document.querySelectorAll('[onclick], [onerror], [onload], [onchange], [oninput], [onmouseover]').forEach(element => {
      ['onclick', 'onerror', 'onload', 'onchange', 'oninput', 'onmouseover'].forEach(attribute => element.removeAttribute(attribute));
    });
    document.querySelectorAll('img[src], source[src], video[src], audio[src], a[href]').forEach(element => {
      const attribute = element.hasAttribute('src') ? 'src' : 'href';
      const originalUrl = element.getAttribute(attribute);
      if (!originalUrl) return;
      const localUrl = localGuideAsset(originalUrl);
      if (localUrl !== originalUrl) element.setAttribute(attribute, localUrl);
    });
    document.querySelectorAll('button[onclick*="showSection("]').forEach(button => {
      const target = button.getAttribute('onclick').match(/showSection\(['"]([^'"]+)/)?.[1];
      if (target && sectionIds.has(target)) button.dataset.guideTarget = target;
      button.removeAttribute('onclick');
    });
    document.querySelectorAll('button[onclick*="setJafTab("]').forEach(button => {
      const target = button.getAttribute('onclick').match(/setJafTab\(['"]([^'"]+)/)?.[1];
      if (target) button.dataset.guideJafTab = target;
      button.removeAttribute('onclick');
    });
    document.querySelectorAll('.jaf-btn[data-jaf]').forEach(button => { button.dataset.guideJafTab = button.dataset.jaf; });
    document.querySelectorAll('[onclick*="openJafTab("]').forEach(button => {
      const target = button.getAttribute('onclick').match(/openJafTab\(['"]([^'"]+)/)?.[1];
      if (target) button.dataset.guideJafOpen = target;
      button.removeAttribute('onclick');
    });
    const originalSections = Object.fromEntries(sections.map(section => [section.id, section.innerHTML]));
    document.querySelectorAll('template[data-guide-override]').forEach(template => {
      const sectionId = template.dataset.guideOverride;
      if (sectionIds.has(sectionId)) originalSections[sectionId] = template.innerHTML;
    });
    if (!sections.length || !sectionIds.has('introducere')) throw new Error('Ghidul nu conține secțiunile așteptate.');
    sections.forEach(section => { guideContent[section.id] = originalSections[section.id]; });
    guideSections = sectionLabels.length ? sectionLabels : GUIDE_SECTIONS.filter(([key]) => sectionIds.has(key));
    return guideContent;
  }).catch(error => {
    console.error('Guide content load failed:', error);
    guideLoadError = error.message || 'Ghidul nu a putut fi încărcat.';
    guideContentPromise = null;
    return {};
  });
  const loaded = await guideContentPromise;
  if (window.history.state?.view === 'guide') {
    viewContent.innerHTML = renderGuideView();
    wireGuideContentEvents();
    renderGuideSubmenu();
  }
  return loaded;
}
function testAccessMarkup(testName) {
  if (!isLeadershipUser(currentUser)) return '';
  const accessibleMembers = sortMembers(testers.filter(member => memberHasTestAccess(member, testName)));
  const members = accessibleMembers.length
    ? `<ul>${accessibleMembers.map(member => `<li><strong>${escapeHtml(memberNameFor(member))}</strong> <span>${escapeHtml(normalizeCallsign(member.callsign))}</span></li>`).join('')}</ul>`
    : '<p class="muted">Nu există testeri cu acces.</p>';
  return `<div class="test-guide-access"><button class="outline site-guide-frame test-access-toggle" type="button" data-test-access="${escapeHtml(testName)}" aria-expanded="false">Vezi cine are acces (${accessibleMembers.length})</button><div class="test-access-list" hidden>${members}</div></div>`;
}
function wireTestAccessEvents() {
  viewContent.querySelectorAll('[data-test-access]').forEach(button => {
    button.onclick = () => {
      const list = button.nextElementSibling;
      const expanded = button.getAttribute('aria-expanded') === 'true';
      list.hidden = expanded;
      button.setAttribute('aria-expanded', String(!expanded));
    };
  });
}
function displayTestName(testName) {
  const title = String(testDefinitions[testName]?.title || '').trim();
  return title || (testName === 'Test parașutiști' ? 'Test Parasutism' : testName);
}
function renderTestersView() {
  const groups = DASHBOARD_GROUPS.map(group => ({ label: group.label, members: sortMembers(testers.filter(group.members)) })).filter(group => group.members.length);
  const orphan = sortMembers(testers.filter(member => !DASHBOARD_GROUPS.some(group => group.members(member))));
  if (orphan.length) groups.push({ label: 'Alți membri', members: orphan });
  const actions = hasLeadershipCallsign(currentUser) ? '<div class="welcome-actions"><button class="primary" id="view-add">＋ Adaugă tester</button><button class="primary" id="view-remove">－ Scoatere Tester</button></div>' : '';
  const sections = groups.map(group => `<section class="tester-group"><h3>${escapeHtml(group.label)}</h3>${testerTableHtml(group.members)}</section>`).join('');
  return `<div class="panel view-panel"><div class="panel-head"><div><h2>Testerii departamentului</h2></div>${actions}</div>${sections || '<div class="empty-state">Nu există testeri.</div>'}</div>`;
}
function memberFunctionBadges(member) {
  const assigned = new Set(Array.isArray(member.functionIds) ? member.functionIds : []);
  return memberFunctionCatalog.flatMap((item, index) => assigned.has(item.id)
    ? [`<span class="member-function-badge" style="--member-function-hue:${(index * 37) % 360}" title="${escapeHtml(item.description)}">${escapeHtml(item.label)}</span>`]
    : []).join('') || '<span class="muted">Nimic atribuit</span>';
}
function memberCardHtml(member) {
  const editAction = hasLeadershipCallsign(currentUser) && member.discordId
    ? `<button class="outline member-functions-edit" type="button" data-member-functions="${escapeHtml(member.discordId)}">＋ Editează</button>`
    : '';
  const lastUp = String(member.lastUp || '').trim() || '—';
  const joinedAt = String(member.joinedAt || '').trim() || '—';
  return `<article class="member-room-card"><div class="member-room-identity">${avatarFor(member)}<div class="member-room-name-line"><span class="member-room-callsign">${escapeHtml(normalizeCallsign(member.callsign) || '—')}</span><strong>${escapeHtml(memberNameFor(member))}</strong></div></div><div class="member-room-detail member-room-status"><span>STATUS</span>${memberStatusHtml(member)}</div><div class="member-room-detail"><span>ULTIMUL UP</span><strong>${escapeHtml(lastUp)}</strong></div><div class="member-room-detail"><span>DATA INTRARE</span><strong>${escapeHtml(joinedAt)}</strong></div><div class="member-room-functions"><div class="member-room-function-content"><div class="member-function-badges">${memberFunctionBadges(member)}</div>${editAction}</div></div></article>`;
}
const MEMBER_GRADE_ORDER = ['Director General', 'Director Adjunct', 'Medic Inspector', 'Medic Chirurg', 'Medic Primar', 'Medic Specialist', 'Medic Rezident', 'Medic Stagiar', 'Asistent Medical', 'Brancardier'];
function memberGradeLabel(member) { return String(member?.rank || '').trim() || String(member?.gradeGroup || '').trim() || 'Grad neprecizat'; }
function memberHasGrade(member) { return Boolean(String(member?.rank || '').trim() || String(member?.gradeGroup || '').trim()); }
function renderMemberCards() {
  const list = document.querySelector('#member-room-cards');
  if (!list) return;
  const query = String(document.querySelector('#member-room-search')?.value || '').trim().toLocaleLowerCase('ro');
  const members = departmentMembers.filter(member => {
    if (!memberHasGrade(member)) return false;
    const functionNames = memberFunctionCatalog.filter(item => (member.functionIds || []).includes(item.id)).map(item => `${item.label} ${item.description}`).join(' ');
    return `${member.name} ${member.callsign} ${memberGradeLabel(member)} ${functionNames}`.toLocaleLowerCase('ro').includes(query);
  });
  const groups = new Map();
  for (const member of members) {
    const label = memberGradeLabel(member);
    const key = label.toLocaleLowerCase('ro');
    if (!groups.has(key)) groups.set(key, { label, members: [] });
    groups.get(key).members.push(member);
  }
  const sortedGroups = [...groups.values()].sort((first, second) => {
    const firstIndex = MEMBER_GRADE_ORDER.findIndex(grade => grade.toLocaleLowerCase('ro') === first.label.toLocaleLowerCase('ro'));
    const secondIndex = MEMBER_GRADE_ORDER.findIndex(grade => grade.toLocaleLowerCase('ro') === second.label.toLocaleLowerCase('ro'));
    if (firstIndex >= 0 || secondIndex >= 0) return (firstIndex < 0 ? MEMBER_GRADE_ORDER.length : firstIndex) - (secondIndex < 0 ? MEMBER_GRADE_ORDER.length : secondIndex);
    return first.label.localeCompare(second.label, 'ro');
  });
  list.innerHTML = sortedGroups.length
    ? sortedGroups.map(group => `<section class="member-grade-group"><header class="member-grade-heading"><span>${escapeHtml(group.label)}</span><span class="member-grade-count">${group.members.length}</span></header><div class="member-grade-list">${sortMembers(group.members).map(memberCardHtml).join('')}</div></section>`).join('')
    : '<div class="empty-state">Nu există membri care să corespundă căutării.</div>';
}
function renderMembersView() {
  const content = membersRoomError
    ? `<div class="member-room-message" role="alert">${escapeHtml(membersRoomError)} <button class="outline" id="retry-members-room" type="button">Încearcă din nou</button></div>`
    : !membersRoomLoaded
      ? '<div class="member-room-message" role="status">Se încarcă membrii departamentului…</div>'
      : `<label class="member-room-search">Caută după nume sau callsign<input id="member-room-search" type="search" autocomplete="off" placeholder="Ex.: 105 sau Popescu"></label><div class="member-room-cards" id="member-room-cards"></div>`;
  const memberCount = departmentMembers.filter(memberHasGrade).length;
  return `<section class="panel view-panel member-room-panel"><div class="panel-head"><div><h2>Membrii departamentului</h2><p class="muted">Lista completă din camera Lista Departament</p></div><span class="member-room-count">${membersRoomLoaded ? memberCount : ''}</span></div>${content}</section>`;
}
async function loadMembersRoom({ force = false } = {}) {
  if (!currentUser?.discordId || (membersRoomLoaded && !force) || membersRoomRequest) return membersRoomRequest;
  membersRoomError = '';
  membersRoomRequest = (async () => {
    try {
      const requesterId = encodeURIComponent(currentUser.discordId);
        const [directoryResponse, functionsResponse] = await Promise.all([
        fetch(`/api/access/directory?requesterId=${requesterId}&view=members`),
        fetch(`/api/access/functions?requesterId=${requesterId}`)
      ]);
      const [directoryPayload, functionsPayload] = await Promise.all([
        parseApiResponse(directoryResponse),
        parseApiResponse(functionsResponse)
      ]);
      if (!directoryResponse.ok) throw new Error(directoryPayload.error || 'Lista membrilor nu a putut fi încărcată.');
      if (!functionsResponse.ok) throw new Error(functionsPayload.error || 'Datele membrilor nu au putut fi încărcate.');
      if (!Array.isArray(directoryPayload.members) || !Array.isArray(functionsPayload.catalog) || !Array.isArray(functionsPayload.assignments)) {
        throw new Error('Răspuns invalid de la lista membrilor.');
      }
      const assignmentsByDiscordId = new Map(functionsPayload.assignments.filter(item => item.discordId).map(item => [item.discordId, item]));
      const assignmentsByCallsign = new Map(functionsPayload.assignments.filter(item => item.callsign).map(item => [normalizeCallsign(item.callsign), item]));
      departmentMembers = directoryPayload.members
        .filter(member => String(member?.name || '').trim())
        .map(member => {
          const assignment = assignmentsByDiscordId.get(member.discordId) || assignmentsByCallsign.get(normalizeCallsign(member.callsign));
          return {
            ...member,
            functionIds: assignment?.functionIds || [],
            isFunctionOverride: Boolean(assignment?.isOverride)
          };
        });
      memberFunctionCatalog = functionsPayload.catalog;
      membersRoomLoaded = true;
      membersRoomError = '';
    } catch (error) {
      console.error('Members room load failed:', error);
      membersRoomError = error.message || 'Lista membrilor nu a putut fi încărcată.';
    } finally {
      membersRoomRequest = null;
      if (window.history.state?.view === 'members') {
        viewContent.innerHTML = renderMembersView();
        renderMemberCards();
      }
    }
  })();
  return membersRoomRequest;
}
function wireMembersView() {
  const search = document.querySelector('#member-room-search');
  search?.addEventListener('input', renderMemberCards);
  document.querySelector('#retry-members-room')?.addEventListener('click', () => {
    membersRoomLoaded = false;
    loadMembersRoom();
  });
}
function openMemberFunctionsModal(member) {
  if (!hasLeadershipCallsign(currentUser)) return;
  const modal = document.querySelector('#member-functions-modal');
  const memberLabel = document.querySelector('#member-functions-member');
  const options = document.querySelector('#member-function-options');
  const saveButton = document.querySelector('#save-member-functions');
  const useDocsButton = document.querySelector('#use-docs-functions');
  const status = document.querySelector('#member-functions-status');
  if (!modal || !member?.discordId) return;
  modal.dataset.targetDiscordId = member.discordId;
  memberLabel.textContent = `${memberNameFor(member)} · ${normalizeCallsign(member.callsign)}`;
  options.innerHTML = memberFunctionCatalog.map((item, index) => `<label class="member-function-option"><input type="checkbox" value="${escapeHtml(item.id)}" ${(member.functionIds || []).includes(item.id) ? 'checked' : ''}><span class="member-function-badge" style="--member-function-hue:${(index * 37) % 360}" title="${escapeHtml(item.description)}">${escapeHtml(item.label)}</span><small>${escapeHtml(item.description)}</small></label>`).join('');
  options.insertAdjacentHTML('beforeend', '<label class="member-function-option member-function-add"><span>Adaugă element</span><input id="member-function-new" type="text" maxlength="120" autocomplete="off" placeholder="Scrie un element nou pentru acest membru"></label>');
  status.textContent = '';
  saveButton.disabled = false;
  useDocsButton.hidden = !member.isFunctionOverride;
  useDocsButton.disabled = false;
  modal.classList.add('open');
}
async function useDocsMemberFunctions() {
  const modal = document.querySelector('#member-functions-modal');
  const status = document.querySelector('#member-functions-status');
  const button = document.querySelector('#use-docs-functions');
  const targetDiscordId = modal?.dataset.targetDiscordId || '';
  if (!targetDiscordId || !currentUser?.discordId || !hasLeadershipCallsign(currentUser)) return;
  button.disabled = true;
  status.textContent = 'Se restaurează funcțiile din Docs…';
  try {
    const response = await fetch('/api/access/functions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requesterId: currentUser.discordId, targetDiscordId, useDocs: true })
    });
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Funcțiile din Docs nu au putut fi restaurate.');
    if (!payload.assignment || !Array.isArray(payload.assignment.functionIds)) throw new Error('Răspuns invalid la restaurarea funcțiilor.');
    await loadMembersRoom({ force: true });
    if (membersRoomError) throw new Error(membersRoomError);
    await loadDirectory();
    await loadRemoteGrants();
    modal.classList.remove('open');
  } catch (error) {
    console.error('Restoring Docs member functions failed:', error);
    status.textContent = error.message || 'Funcțiile din Docs nu au putut fi restaurate.';
    button.disabled = false;
  }
}
async function saveMemberFunctions() {
  const modal = document.querySelector('#member-functions-modal');
  const status = document.querySelector('#member-functions-status');
  const button = document.querySelector('#save-member-functions');
  const targetDiscordId = modal?.dataset.targetDiscordId || '';
  if (!targetDiscordId || !currentUser?.discordId || !hasLeadershipCallsign(currentUser)) return;
  const functionIds = [...document.querySelectorAll('#member-function-options input:checked')].map(input => input.value);
  const newFunction = String(document.querySelector('#member-function-new')?.value || '').trim();
  if (newFunction && !functionIds.some(item => item.toLocaleLowerCase('ro') === newFunction.toLocaleLowerCase('ro'))) functionIds.push(newFunction);
  button.disabled = true;
  status.textContent = 'Se salvează…';
  try {
    const response = await fetch('/api/access/functions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requesterId: currentUser.discordId, targetDiscordId, functionIds })
    });
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Funcțiile nu au putut fi salvate.');
    if (!payload.assignment || !Array.isArray(payload.assignment.functionIds) || !Array.isArray(payload.assignment.attendanceTypes)) throw new Error('Răspuns invalid la salvarea funcțiilor.');
    await loadMembersRoom({ force: true });
    if (membersRoomError) throw new Error(membersRoomError);
    await loadDirectory();
    await loadRemoteGrants();
    modal.classList.remove('open');
    const count = document.querySelector('.member-room-count');
    if (count) count.textContent = departmentMembers.filter(memberHasGrade).length;
  } catch (error) {
    console.error('Member functions save failed:', error);
    status.textContent = error.message || 'Funcțiile nu au putut fi salvate.';
    button.disabled = false;
  }
}
function renderTesterProfileView(member) {
  const callsign = normalizeCallsign(member.callsign || member.callSign);
  const name = memberNameFor(member);
  const testCountGrid = testerTestCountGridHtml(member);
  const removalControls = hasLeadershipCallsign(currentUser) && !hasLeadershipCallsign(member)
    ? `<button class="profile-settings-button" id="profile-test-settings" type="button" aria-label="Gestionează testele" title="Gestionează testele" aria-expanded="false">⚙</button>`
    : '';
  return `<div class="tester-profile-view"><div class="panel-head"><div><p class="eyebrow">PROFIL TESTER</p><h2>${escapeHtml(name)}</h2></div><button class="outline" id="back-to-testers" type="button">← Înapoi</button></div><div class="profile-layout"><section class="panel profile-card">${removalControls}<div class="profile-identity"><div>${avatarFor(member)}</div><div><h1>${escapeHtml(name)}</h1></div></div><dl class="profile-details"><div><dt>CALLSIGN</dt><dd>${escapeHtml(callsign || '—')}</dd></div><div><dt>NUME</dt><dd>${escapeHtml(member.name || '—')}</dd></div><div><dt>GRAD</dt><dd>${escapeHtml(member.rank || '—')}</dd></div></dl></section><section class="panel profile-certifications"><div class="panel-head"><div><h2>Funcții tester</h2><p class="muted">Certificările și testele alocate contului tău</p></div></div><div class="tags profile-test-tags">${profileTestTagsHtml(member, Boolean(removalControls))}</div><p class="profile-test-removal-status muted" role="status" aria-live="polite"></p></section></div><section class="panel profile-test-history"><div class="panel-head"><div><h2>Statistica Teste</h2></div></div><div class="statistics-test-grid">${testCountGrid}</div></section>${renderAttendanceProfilePanel(member, { loaded: activityDataLoaded })}</div>`;
}
function wireTesterProfilePage(member) {
  const previousView = window.history.state?.previousView || 'testers';
  document.querySelector('#back-to-testers')?.addEventListener('click', () => {
    if (window.history.state?.canReturnHistory) window.history.back();
    else {
      const destination = labels[previousView] ? previousView : 'overview';
      window.history.replaceState({ view: destination }, '', `#${destination}`);
      navigateTo(destination, { push: false });
    }
  });
  wireProfileTestRemoval(member);
}
function refreshTesterProfileAttendance(member) {
  const profile = { ...member, grantedTests: normalizeGrantBundle([...(member.grantedTests || []), ...docsAssignedTests(member)]) };
  viewContent.innerHTML = renderTesterProfileView(profile);
  wireTesterProfilePage(profile);
}
function openTesterProfile(member, { push = true, previousView: requestedPreviousView } = {}) {
  if (!hasLeadershipCallsign(currentUser)) return;
  navigationRevision += 1;
  document.body.classList.remove('smuls-background-mode');
  document.body.classList.remove('als-background-mode');
  document.body.classList.remove('admission-background-mode');
  document.body.classList.remove('transfer-background-mode');
  document.body.classList.remove('moto-background-mode');
  document.body.classList.remove('pilot-background-mode');
  document.body.classList.remove('adeverinta-background-mode');
  document.body.classList.remove('parasutism-background-mode');
  const callsign = normalizeCallsign(member.callsign || member.callSign);
  const currentState = window.history.state || {};
  const previousView = requestedPreviousView || (currentState.view === 'tester-profile' ? currentState.previousView : document.querySelector('.nav-item.active')?.dataset.view || 'overview');
  const canReturnHistory = push ? previousView === 'testers' : Boolean(currentState.canReturnHistory);
  const routeState = { view: 'tester-profile', callsign, previousView, canReturnHistory };
  const route = `#tester-profile-${encodeURIComponent(callsign)}`;
  if (push) window.history.pushState(routeState, '', route);
  else window.history.replaceState(routeState, '', route);
  saveActiveRoute(routeState);
  renderAvailableTestsSubmenu();
  const profile = { ...member, grantedTests: normalizeGrantBundle([...(member.grantedTests || []), ...docsAssignedTests(member)]) };
  document.querySelector('#overview-view').hidden = true;
  document.querySelector('#overview-view').style.display = 'none';
  viewContent.hidden = false;
  viewContent.style.display = 'block';
  viewContent.innerHTML = renderTesterProfileView(profile);
  document.querySelector('#section-label').textContent = 'SITE TESTERI';
  document.querySelector('#page-label').textContent = `Profil: ${memberNameFor(profile)}`;
  wireTesterProfilePage(profile);
  loadActivityEntries();
}
function wireProfileTestRemoval(member) {
  const settings = document.querySelector('#profile-test-settings');
  const certifications = document.querySelector('.tester-profile-view .profile-certifications');
  const removalStatus = document.querySelector('.profile-test-removal-status');
  if (!settings || !certifications || !removalStatus) return;
  settings.onclick = () => {
    const isManaging = certifications.classList.toggle('managing-tests');
    settings.setAttribute('aria-expanded', String(isManaging));
  };
  certifications.querySelectorAll('[data-remove-profile-test]').forEach(button => {
    button.onclick = async () => {
      if (!hasLeadershipCallsign(currentUser) || hasLeadershipCallsign(member)) return;
      if (!member.discordId) { removalStatus.textContent = 'Membrul nu are un Discord ID asociat.'; return; }
      const test = button.dataset.removeProfileTest;
      const nextTests = (member.grantedTests || []).filter(item => test === 'Tester' ? !coreTests.includes(item) : item !== test);
      button.disabled = true;
      removalStatus.textContent = 'Se salvează…';
      try {
        const saved = await saveRemoteGrant(normalizeCallsign(member.callsign), nextTests, false, member.discordId, true);
        const updatedMember = {
          ...member,
          ...(saved?.grant || {}),
          grantMode: 'override',
          grantedTests: normalizeGrantBundle(saved?.grant?.grantedTests ?? nextTests)
        };
        const isTarget = candidate => candidate.discordId === member.discordId || normalizeCallsign(candidate.callsign) === normalizeCallsign(member.callsign);
        testers = testers.map(candidate => isTarget(candidate) ? { ...candidate, ...updatedMember } : candidate);
        directoryMembers = directoryMembers.map(candidate => isTarget(candidate) ? { ...candidate, ...updatedMember } : candidate);
        saveTesters();
        renderRows();
        renderDashboardData();
        openTesterProfile(updatedMember, { push: false });
        document.querySelector('#profile-test-settings')?.click();
        const updatedStatus = document.querySelector('.profile-test-removal-status');
        if (updatedStatus) updatedStatus.textContent = `Testul ${displayTestName(test)} a fost scos.`;
      } catch (error) {
        removalStatus.textContent = error.message;
        button.disabled = false;
      }
    };
  });
}
function renderSettingsView(title) {
  return `<div class="panel view-panel"><h2>${title}</h2><p class="muted">Gestionează preferințele și sesiunea contului tău.</p><div class="settings-list"><p><b>Identitate:</b> ${currentUser?.name || '—'}</p><p><b>Callsign:</b> ${normalizeCallsign(currentUser?.callsign || currentUser?.callSign)}</p><p><b>Nivel acces:</b> ${isLeadershipUser(currentUser) ? 'Conducere' : 'Tester'}</p>${isLeadershipUser(currentUser) ? `<hr><section class="test-editor"><h3>Configurare teste</h3><div class="test-editor-controls"><label>Test<select id="test-editor-select">${catalog.map(test => `<option value="${test}">${displayTestName(test)}</option>`).join('')}</select></label><label>Titlu afișat<input id="test-editor-title" type="text"></label><label>Conținut card<textarea id="test-editor-description" rows="3"></textarea></label><label>Instrucțiuni<textarea id="test-editor-instructions" rows="3"></textarea></label><label>Greșeli permise<input id="test-editor-max-wrong" type="number" min="0" step="1"></label></div><div class="test-editor-question-header"><h4>Întrebări și răspunsuri</h4><button class="outline" id="add-test-question" type="button">＋ Adaugă întrebare</button></div><div id="test-editor-questions" class="test-editor-questions"></div><button class="primary" id="save-test-definition">Salvează testul</button><span id="test-editor-status" class="muted" role="status"></span></section>` : ''}</div></div>`;
}
function renderBugFixView() {
  return `<section class="panel view-panel bugfix-review"><div class="panel-head"><div><p class="eyebrow">PANOU ADMINISTRATIV</p><h2>BUG FIXER — erori rezolvate</h2><p class="muted">Commiturile cu <code>[resolved]</code> / <code>resolved</code> apar automat ca drafturi pentru confirmare (sau adaugă manual). Callsignurile 001, 002 și 004 pot aproba.</p></div><button class="outline" id="bugfix-sync-github" type="button">↻ Sincronizează din GitHub</button></div><form id="bugfix-create-form" class="bugfix-create-form"><label>Titlu<input id="bugfix-create-title" type="text" maxlength="120" required placeholder="Ex.: Fix evidență concedii"></label><label>Detalii<textarea id="bugfix-create-details" rows="3" maxlength="1000" placeholder="Ce s-a reparat și cum se verifică"></textarea></label><button class="primary" type="submit">＋ Adaugă draft rezolvat</button></form><div id="bugfix-drafts"><p class="muted">Se încarcă previzualizările…</p></div><span id="bugfix-status" class="muted" role="status"></span></section>`;
}
function wireBugFixView() {
  const list = document.querySelector('#bugfix-drafts');
  const status = document.querySelector('#bugfix-status');
  const form = document.querySelector('#bugfix-create-form');
  const syncButton = document.querySelector('#bugfix-sync-github');
  if (!list || !currentUser?.discordId) return;
  const loadDrafts = async ({ sync = true } = {}) => {
    if (syncButton) syncButton.disabled = true;
    try {
      const response = await fetch(`/api/github/bugfix?requesterId=${encodeURIComponent(currentUser.discordId)}${sync ? '&sync=1' : ''}`);
      const payload = await parseApiResponse(response);
      if (!response.ok) throw new Error(payload.error || 'Previzualizările BUG FIXER nu au putut fi încărcate.');
      const drafts = Array.isArray(payload.drafts) ? payload.drafts : [];
      const canApprove = ['001', '002', '004'].includes(normalizeCallsign(currentUser.callsign).replace(/\D/g, '').padStart(3, '0'));
      if (status && payload.imported > 0) status.textContent = `${payload.imported} ${payload.imported === 1 ? 'commit rezolvat preluat' : 'commituri rezolvate preluate'} din GitHub.`;
      else if (status && payload.syncWarning) status.textContent = payload.syncWarning;
      list.innerHTML = drafts.length ? drafts.map(draft => {
        const meta = draft.sha && draft.sha !== 'manual'
          ? `GitHub · ${escapeHtml(draft.author || 'Necunoscut')} · ${escapeHtml(draft.sha)}`
          : `Manual · ${escapeHtml(draft.author || 'Necunoscut')}`;
        return `
        <article class="bugfix-draft" data-bugfix-draft="${escapeHtml(draft.id)}">
          <p class="muted">${meta}</p>
          <label>Titlu<input data-bugfix-title type="text" maxlength="120" value="${escapeHtml(draft.title || '')}"></label>
          <label>Detalii<textarea data-bugfix-details rows="3" maxlength="1000">${escapeHtml(draft.details || '')}</textarea></label>
          <div class="bugfix-actions">${canApprove ? '<button class="primary" type="button" data-bugfix-approve>✅ Trimite „Rezolvat”</button><button class="outline" type="button" data-bugfix-reject>Șterge draftul</button>' : '<p class="muted">Aprobarea este disponibilă doar callsignurile 001, 002 și 004.</p>'}</div>
        </article>`;
      }).join('') : '<p class="muted">Nu există commituri rezolvate în așteptare.</p>';
    } catch (error) {
      list.innerHTML = `<p class="error-text">${escapeHtml(error.message)}</p>`;
    } finally {
      if (syncButton) syncButton.disabled = false;
    }
  };
  syncButton?.addEventListener('click', () => {
    if (status) status.textContent = 'Se verifică commiturile de pe GitHub…';
    loadDrafts({ sync: true });
  });
  form?.addEventListener('submit', async event => {
    event.preventDefault();
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    if (status) status.textContent = 'Se adaugă draftul BUG FIXER…';
    try {
      const response = await fetch('/api/github/bugfix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterId: currentUser.discordId,
          action: 'create',
          title: document.querySelector('#bugfix-create-title')?.value || '',
          details: document.querySelector('#bugfix-create-details')?.value || ''
        })
      });
      const payload = await parseApiResponse(response);
      if (!response.ok) throw new Error(payload.error || 'Draftul BUG FIXER nu a putut fi creat.');
      form.reset();
      if (status) status.textContent = 'Draftul BUG FIXER a fost adăugat.';
      await loadDrafts();
    } catch (error) {
      if (status) status.textContent = error.message || 'Draftul BUG FIXER nu a putut fi creat.';
    } finally {
      submitButton.disabled = false;
    }
  });
  list.onclick = async event => {
    const button = event.target.closest('[data-bugfix-approve], [data-bugfix-reject]');
    if (!button) return;
    const card = button.closest('[data-bugfix-draft]');
    if (!card) return;
    const action = button.hasAttribute('data-bugfix-approve') ? 'approve' : 'reject';
    button.disabled = true;
    if (status) status.textContent = action === 'approve' ? 'Se trimite mesajul BUG FIXER…' : 'Se șterge draftul…';
    try {
      const response = await fetch('/api/github/bugfix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterId: currentUser.discordId,
          draftId: card.dataset.bugfixDraft,
          action,
          title: card.querySelector('[data-bugfix-title]')?.value || '',
          details: card.querySelector('[data-bugfix-details]')?.value || ''
        })
      });
      const payload = await parseApiResponse(response);
      if (!response.ok) throw new Error(payload.error || 'Operațiunea BUG FIXER a eșuat.');
      if (status) status.textContent = action === 'approve' ? 'Mesajul BUG FIXER a fost trimis.' : 'Draftul a fost șters.';
      await loadDrafts();
    } catch (error) {
      if (status) status.textContent = error.message || 'Operațiunea BUG FIXER a eșuat.';
      button.disabled = false;
    }
  };
  loadDrafts();
}
const ATTENDANCE_DAYS = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];
const ATTENDANCE_DAY_SHORT = ['LUN', 'MAR', 'MIE', 'JOI', 'VIN', 'SÂM', 'DUM'];
let attendanceTimer = null;
let attendanceEntriesByDiscordId = {};
let attendanceDepartmentMembers = [];
let attendanceReviewStates = {};
let attendanceAllowedTypes = ['regular'];
let attendancePermissionsError = '';
let attendanceRecordsLoaded = false;
let attendanceLoadPending = false;
let attendanceSyncError = '';
let attendanceActionPending = false;
let attendanceOptimisticStart = null;
let activeAttendanceDate = attendanceDateKey(Date.now());
let activeAttendanceMessage = '';
let activeAttendanceBusy = false;
let attendanceDocsCooldownUntil = 0;
let attendanceDocsCooldownTimer = null;
let activityWeeksByDiscordId = {};
let activityLoadError = '';
let activityDataLoaded = false;
function attendanceStorageKey() { return `medici-attendance-${currentUser?.discordId || normalizeCallsign(currentUser?.callsign) || 'guest'}`; }
function attendanceEntries() {
  const memberId = currentUser?.discordId;
  if (memberId && Object.hasOwn(attendanceEntriesByDiscordId, memberId)) return attendanceEntriesByDiscordId[memberId];
  const entries = readStored(attendanceStorageKey(), []);
  return Array.isArray(entries) ? entries.filter(entry => Number.isFinite(Number(entry.start))) : [];
}
function attendanceEntriesFor(member) {
  if (member?.discordId && Object.hasOwn(attendanceEntriesByDiscordId, member.discordId)) return attendanceEntriesByDiscordId[member.discordId];
  return member?.discordId === currentUser?.discordId ? attendanceEntries() : [];
}
function saveAttendanceEntries(entries) {
  const cleaned = Array.isArray(entries) ? entries.filter(entry => Number.isFinite(Number(entry?.start))) : [];
  if (currentUser?.discordId) attendanceEntriesByDiscordId[currentUser.discordId] = cleaned;
  localStorage.setItem(attendanceStorageKey(), JSON.stringify(cleaned));
}
function bucharestParts(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(value);
  return Object.fromEntries(parts.map(part => [part.type, part.value]));
}
function attendanceDateKey(value) {
  const parts = bucharestParts(value);
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function attendanceDayIndex(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (weekday + 6) % 7;
}
function attendanceWeekStart(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}
function attendanceSheetSyncAllowed(dateKey, today = attendanceDateKey(Date.now())) {
  return attendanceWeekStart(dateKey) === attendanceWeekStart(today)
    || (attendanceDayIndex(today) === 0 && dateKey === attendanceAddDays(today, -1));
}
function attendanceAddDays(dateKey, days) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function attendanceWeekDates(dateKey = activeAttendanceDate) {
  const start = attendanceWeekStart(dateKey);
  return ATTENDANCE_DAYS.map((_, index) => attendanceAddDays(start, index));
}
function attendanceMinutes(entry, now = Date.now()) {
  if (entry.canceled) return 0;
  const end = entry.end == null ? now : Number(entry.end);
  return Math.max(0, Math.floor((end - Number(entry.start)) / 60000));
}
function roundAttendanceMinutes(value) {
  return Math.max(0, Math.round(Number(value) / 5) * 5);
}
function attendanceTypeForEntry(entry) {
  return entry?.type === 'hr' || entry?.type === 'pr' ? entry.type : 'regular';
}
function attendanceTypeLabel(type) {
  return ({ regular: 'Medical', hr: 'H.R.', pr: 'P.R.' })[type] || 'Medical';
}
function attendanceStartAllowed(timestamp = Date.now()) {
  const parts = bucharestParts(timestamp);
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  return hour < 23 || (hour === 23 && minute < 35);
}
function attendanceTime(value) {
  const step = 5 * 60000;
  const rounded = Math.round(Number(value) / step) * step;
  return new Intl.DateTimeFormat('ro-RO', { timeZone: 'Europe/Bucharest', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(Number.isFinite(rounded) ? rounded : value));
}
function bucharestDayStart(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const target = Date.UTC(year, month - 1, day);
  let timestamp = target;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const parts = bucharestParts(timestamp);
    const represented = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    timestamp += target - represented;
  }
  return timestamp;
}
function attendanceWeekData(dateKey, entries = attendanceEntries(), now = Date.now()) {
  const start = attendanceWeekStart(dateKey);
  const minutes = Array(7).fill(0);
  const counts = Array(7).fill(0);
  entries.forEach(entry => {
    if (entry.canceled) return;
    let cursor = Number(entry.start);
    const end = entry.end == null ? now : Number(entry.end);
    if (!Number.isFinite(cursor) || !Number.isFinite(end) || end <= cursor) return;
    while (cursor < end) {
      const entryDate = attendanceDateKey(cursor);
      const offset = Math.round((Date.parse(`${entryDate}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000);
      const nextDay = bucharestDayStart(attendanceAddDays(entryDate, 1));
      const segmentEnd = Math.min(end, nextDay);
      if (offset >= 0 && offset < 7) {
        minutes[offset] += roundAttendanceMinutes((segmentEnd - cursor) / 60000);
        counts[offset] += 1;
      }
      if (segmentEnd <= cursor) break;
      cursor = segmentEnd;
    }
  });
  const dailyMinutes = minutes;
  return { start, minutes: dailyMinutes, counts, total: dailyMinutes.reduce((sum, value) => sum + value, 0), average: dailyMinutes.reduce((sum, value) => sum + value, 0) / 7 };
}
function attendanceFormatMinutes(value) {
  return `${roundAttendanceMinutes(value)} min`;
}
function attendanceClosedWeeks(dateKey, entries) {
  const currentStart = attendanceWeekStart(dateKey);
  return [1, 2, 3, 4, 5].map(weeksAgo => {
    const start = attendanceAddDays(currentStart, -weeksAgo * 7);
    const data = attendanceWeekData(start, entries);
    return { ...data, end: attendanceAddDays(start, 6), weeksAgo };
  });
}
function attendanceWeekLabel(start, end) {
  const format = value => new Date(`${value}T12:00:00Z`).toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest', day: '2-digit', month: '2-digit', year: 'numeric' });
  return `${format(start)} – ${format(end)}`;
}
function attendanceChartScale(week, targetMinutes = 120) {
  const target = Number.isFinite(Number(targetMinutes)) && Number(targetMinutes) > 0 ? Number(targetMinutes) : 120;
  const maximum = Math.max(...week.minutes, 0);
  return maximum <= target ? target : Math.max(target, Math.ceil(maximum / 60) * 60);
}
function attendanceChartHtml(week, title = 'Pontaj săptămânal', targetMinutes = 120) {
  const width = 920;
  const left = 36;
  const right = 18;
  const top = 14;
  const bottom = 78;
  const maxMinutes = attendanceChartScale(week, targetMinutes);
  const points = week.minutes.map((minutes, index) => ({
    x: left + (width - left - right) * index / 6,
    y: bottom - Math.min(minutes, maxMinutes) / maxMinutes * (bottom - top),
    minutes
  }));
  const path = points.slice(1).reduce((value, point, index) => {
    const previous = points[index];
    const middle = (previous.x + point.x) / 2;
    return `${value} C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
  }, `M ${points[0].x} ${points[0].y}`);
  const markers = points.map((point, index) => `<circle class="attendance-chart-point${point.minutes > 0 ? ' has-minutes' : week.counts[index] ? ' has-entry' : ''}" cx="${point.x}" cy="${point.y}" r="4"><title>${ATTENDANCE_DAY_SHORT[index]}: ${attendanceFormatMinutes(point.minutes)}</title></circle>`).join('');
  const days = week.minutes.map((minutes, index) => {
    const hasEntry = week.counts[index] > 0;
    const value = minutes > 0 ? `${minutes}m` : hasEntry ? '0m' : '–';
    const state = minutes > 0 ? 'has-minutes' : hasEntry ? 'has-entry' : 'empty';
    return `<div class="attendance-chart-day ${state}"><strong>${ATTENDANCE_DAY_SHORT[index]}</strong><span>${value}</span></div>`;
  }).join('');
  return `<div class="attendance-chart" role="group" aria-label="${escapeHtml(title)}"><svg class="attendance-chart-plot" viewBox="0 0 ${width} 94" role="img" aria-label="Minute pontate pe zile: ${week.minutes.map((minutes, index) => `${ATTENDANCE_DAY_SHORT[index]} ${minutes}`).join(', ')}"><line class="attendance-chart-grid" x1="${left}" y1="${top}" x2="${width - right}" y2="${top}"/><text class="attendance-chart-scale" x="${width - right}" y="10" text-anchor="end">${maxMinutes}m</text><path class="attendance-chart-line" d="${path}"/>${markers}</svg><div class="attendance-chart-days">${days}<div class="attendance-chart-day attendance-chart-total"><strong>TOTAL</strong><span>${week.total}m</span></div></div></div>`;
}
function activityWeeksFor(member) {
  return activityWeeksByDiscordId[member?.discordId] || member?.attendanceWeeks || [];
}
function renderAttendanceProfilePanel(member, { loaded = false } = {}) {
  if (!member?.discordId || (!canViewAttendanceRooms(currentUser) && member.discordId !== currentUser?.discordId)) return '';
  if (isLeadershipAttendanceExempt(member)) {
    return `<section class="panel attendance-profile-panel"><div class="panel-head"><div><p class="eyebrow">EVIDENȚA ACTIVITĂȚII</p><h2>Fără pontaj</h2><p class="muted">${escapeHtml(normalizeCallsign(member.callsign))} · ${escapeHtml(member.rank || 'Conducere')}</p></div></div><p class="attendance-profile-status muted">Acest membru al conducerii nu este inclus în evidența de pontaj și nu are minim de minute.</p></section>`;
  }
  const weeks = activityWeeksFor(member);
  const memberLoaded = Object.hasOwn(activityWeeksByDiscordId, member.discordId) || Array.isArray(member.attendanceWeeks);
  const today = attendanceDateKey(Date.now());
  const attendanceWeek = attendanceWeekData(today, attendanceEntriesFor(member));
  const recentEntries = [...attendanceEntriesFor(member)].sort((first, second) => Number(second.start) - Number(first.start)).slice(0, 30);
  const recentRows = recentEntries.map(entry => {
    const date = new Intl.DateTimeFormat('ro-RO', { timeZone: 'Europe/Bucharest', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(Number(entry.start)));
    const duration = entry.canceled ? 'Anulat' : entry.end ? attendanceFormatMinutes(attendanceMinutes(entry)) : 'În desfășurare';
    const clockOut = entry.canceled ? 'Anulat' : entry.end ? attendanceTime(entry.end) : 'În desfășurare';
    return `<tr><td>${date}</td><td>${attendanceTypeLabel(attendanceTypeForEntry(entry))}</td><td>${attendanceTime(entry.start)}</td><td>${clockOut}${entry.autoClosed ? ' · Închis automat' : ''}</td><td>${duration}</td></tr>`;
  }).join('');
  const weekCards = weeks.map(week => `<article class="attendance-week-card"><strong>${escapeHtml(week.label)}</strong><span>${escapeHtml(week.value)}</span></article>`).join('');
  const stateMessage = activityLoadError
    ? `Pontajele nu au putut fi încărcate: ${activityLoadError}`
    : !loaded || !memberLoaded
        ? 'Se încarcă pontajele...'
        : weeks.length ? '' : 'Nu au fost găsite pontaje săptămânale în documentul departamentului.';
  const syncMessage = attendanceSyncError && member.discordId === currentUser?.discordId
    ? `<p class="attendance-profile-status attendance-profile-error" role="status" aria-live="polite">${escapeHtml(attendanceSyncError)}</p>`
    : '';
  const recentState = !loaded
    ? 'Se încarcă ultimele pontaje...'
    : recentRows ? '' : 'Nu există pontaje înregistrate.';
  return `<section class="panel attendance-profile-panel"><div class="panel-head"><div><p class="eyebrow">EVIDENȚA ACTIVITĂȚII</p><h2>Pontaje săptămânale</h2><p class="muted">${attendanceWeekLabel(attendanceWeek.start, attendanceAddDays(attendanceWeek.start, 6))}</p></div><div class="attendance-profile-total"><span>Total săptămâna curentă</span><strong>${attendanceWeek.total}m</strong></div></div>${syncMessage}${attendanceChartHtml(attendanceWeek, 'Pontaj săptămânal', member.attendanceMinimumMinutes)}<div class="attendance-sheet-summary"><h3>Valori din documentul departamentului</h3>${stateMessage ? `<p class="attendance-profile-status muted" role="status" aria-live="polite">${escapeHtml(stateMessage)}</p>` : ''}<div class="attendance-week-grid">${weekCards}</div></div><div class="attendance-history attendance-profile-recent"><div class="panel-head"><div><p class="eyebrow">ULTIMELE 30 DE PONTAJE</p><h3>Evidența ultimelor pontaje făcute</h3></div></div><div class="attendance-recent-table-wrap"><table class="attendance-recent-table"><thead><tr><th>DATA</th><th>TIP</th><th>CLOCK-IN</th><th>CLOCK-OUT</th><th>DURATĂ</th></tr></thead><tbody>${recentRows || `<tr><td colspan="5" class="attendance-recent-empty">${escapeHtml(recentState)}</td></tr>`}</tbody></table></div></div></section>`;
}
function attendanceTimerCard(type, label, entries, controlsDisabled, startAllowed) {
  const matchingEntries = entries.filter(entry => attendanceTypeForEntry(entry) === type);
  const open = matchingEntries.find(entry => entry.end == null);
  const latest = open || [...matchingEntries].reverse().find(entry => entry.end != null);
  const anyOpen = entries.some(entry => entry.end == null);
  const startText = type === 'regular' ? 'Start pontaj' : `Start pontaj ${type.toUpperCase()}`;
  const stopText = type === 'regular' ? 'Stop pontaj' : `Stop pontaj ${type.toUpperCase()}`;
  const statusText = open
    ? `Pontaj activ de ${attendanceFormatMinutes(attendanceMinutes(open))}, început la ${attendanceTime(open.start)}.`
    : 'Niciun pontaj activ.';
  return `<article class="attendance-timer-card attendance-timer-${type}"><div class="attendance-card-heading"><p class="eyebrow">${label}</p><span class="attendance-live-badge${open ? ' is-active' : ''}">${open ? '● PONTAT' : '⊖ NEPONTAT'}</span></div><div class="attendance-model">Clock-IN: <b>${latest ? attendanceTime(latest.start) : 'xx:xx'}</b> / Clock-OUT: <b>${latest?.end ? attendanceTime(latest.end) : ''}</b></div><div class="attendance-actions"><button class="primary" data-attendance-action="start" data-attendance-type="${type}" type="button" ${anyOpen || controlsDisabled || !startAllowed ? 'disabled' : ''}>${startText}</button><button class="outline attendance-stop" data-attendance-action="stop" data-attendance-type="${type}" type="button" ${!open || controlsDisabled ? 'disabled' : ''}>${stopText}</button>${open ? `<button class="outline attendance-cancel-own" data-attendance-action="cancel" data-attendance-type="${type}" type="button" ${controlsDisabled ? 'disabled' : ''}>Anulează pontaj</button>` : ''}</div><p class="attendance-status muted" role="status" aria-live="polite">${escapeHtml(statusText)}</p></article>`;
}
function renderAttendanceView() {
  if (!currentUser?.discordId) return '<section class="panel view-panel"><p class="empty-state">Autentifică-te pentru a vedea pontajul.</p></section>';
  const now = Date.now();
  const today = attendanceDateKey(now);
  const entries = attendanceEntries();
  const displayEntries = attendanceOptimisticStart ? [...entries, attendanceOptimisticStart] : entries;
  const open = displayEntries.find(entry => !entry.end);
  const week = attendanceWeekData(today, displayEntries);
  const closedWeeks = attendanceClosedWeeks(today, displayEntries);
  const history = closedWeeks.map(item => `<div class="attendance-history-row"><span>${attendanceWeekLabel(item.start, item.end)}</span><strong>${item.total}m</strong></div>`).join('');
  const recentEntries = [...displayEntries].sort((first, second) => Number(second.start) - Number(first.start)).slice(0, 30);
  const recentRows = recentEntries.map(entry => {
    const date = new Intl.DateTimeFormat('ro-RO', { timeZone: 'Europe/Bucharest', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(Number(entry.start)));
    const duration = entry.canceled ? 'Anulat' : entry.end ? attendanceFormatMinutes(attendanceMinutes(entry)) : 'În desfășurare';
    const clockOut = entry.canceled ? 'Anulat' : entry.end ? attendanceTime(entry.end) : 'În desfășurare';
    return `<tr><td>${date}</td><td>${attendanceTypeLabel(attendanceTypeForEntry(entry))}</td><td>${attendanceTime(entry.start)}</td><td>${clockOut}${entry.autoClosed ? ' · Închis automat' : ''}</td><td>${duration}</td></tr>`;
  }).join('');
  const startAllowed = attendanceStartAllowed(now);
  const excludedAttendanceCallsign = Number(callsignNumber(currentUser?.callsign || currentUser?.callSign)) >= 1
    && Number(callsignNumber(currentUser?.callsign || currentUser?.callSign)) <= 4;
  const statusText = attendanceLoadPending
    ? 'Se sincronizează pontajele...'
    : excludedAttendanceCallsign
      ? 'Callsignurile 001-004 nu au pontaj.'
    : attendanceSyncError || (open ? `Pontaj ${attendanceTypeLabel(attendanceTypeForEntry(open))} activ de ${attendanceFormatMinutes(attendanceMinutes(open))}, început la ${attendanceTime(open.start)}.` : startAllowed ? 'Niciun pontaj activ.' : 'Pontajul nu mai poate fi deschis după ora 23:35.');
  const controlsDisabled = excludedAttendanceCallsign || attendanceLoadPending || !attendanceRecordsLoaded || attendanceActionPending || Boolean(attendanceSyncError);
  const permissionsMessage = attendancePermissionsError
    ? `<p class="attendance-permissions-warning muted" role="status">${escapeHtml(attendancePermissionsError)}</p>`
    : '';
  const timerCards = [
    attendanceTimerCard('regular', 'PONTAJUL MEU', displayEntries, controlsDisabled, startAllowed),
    ...(attendanceAllowedTypes.includes('hr') ? [attendanceTimerCard('hr', 'PONTAJ H.R.', displayEntries, controlsDisabled, startAllowed)] : [])
  ].join('');
  const attendanceMember = directoryMembers.find(member => member.discordId === currentUser.discordId) || currentUser;
  const attendanceTarget = attendanceMember?.attendanceMinimumMinutes;
  return `<section class="panel attendance-panel"><div class="panel-head"><div><p class="eyebrow">EVIDENȚA PONTAJULUI</p><h2>Pontaj</h2><p class="muted">Alege pontajul potrivit funcției tale. Un singur pontaj poate fi activ la un moment dat.</p></div></div><div class="attendance-top-grid"><div class="attendance-clock-box">${permissionsMessage}<div class="attendance-timers-grid">${timerCards}</div><p class="attendance-status muted" id="attendance-status" role="status" aria-live="polite">${escapeHtml(statusText)}</p></div><div class="attendance-week-box"><div class="panel-head"><div><p class="eyebrow">SĂPTĂMÂNA CURENTĂ</p><h3>${attendanceWeekLabel(week.start, attendanceAddDays(week.start, 6))}</h3></div><div class="attendance-average"><span>Total săptămâna</span><strong>${week.total}m</strong></div></div>${attendanceChartHtml(week, 'Pontaje pe zile pentru săptămâna curentă', attendanceTarget)}<div class="attendance-history"><div class="panel-head"><div><p class="eyebrow">SĂPTĂMÂNILE ANTERIOARE</p></div></div>${history}</div></div></div><div class="attendance-history attendance-recent"><div class="panel-head"><div><p class="eyebrow">ULTIMELE 30 DE PONTAJE</p><h3>Evidența ultimelor pontaje făcute</h3></div></div><div class="attendance-recent-table-wrap"><table class="attendance-recent-table"><thead><tr><th>DATA</th><th>TIP</th><th>CLOCK-IN</th><th>CLOCK-OUT</th><th>DURATĂ</th></tr></thead><tbody>${recentRows || `<tr><td colspan="5" class="attendance-recent-empty">${attendanceSyncError ? escapeHtml(attendanceSyncError) : 'Nu există pontaje înregistrate.'}</td></tr>`}</tbody></table></div></div></section>`;
}
function attendanceDateEntries(entries, dateKey) {
  const startOfDay = bucharestDayStart(dateKey);
  const endOfDay = bucharestDayStart(attendanceAddDays(dateKey, 1));
  const now = Date.now();
  return entries.filter(entry => {
    const start = Number(entry.start);
    const end = entry.end == null ? now : Number(entry.end);
    return start < endOfDay && end > startOfDay;
  });
}
function attendanceMinutesForDateClient(entries, dateKey, now = Date.now()) {
  const startOfDay = bucharestDayStart(dateKey);
  const endOfDay = bucharestDayStart(attendanceAddDays(dateKey, 1));
  return entries.reduce((total, entry) => {
    if (entry.canceled) return total;
    const start = Math.max(Number(entry.start), startOfDay);
    const end = Math.min(entry.end == null ? now : Number(entry.end), endOfDay);
    return end > start ? total + roundAttendanceMinutes((end - start) / 60000) : total;
  }, 0);
}
function attendanceEntryMinutesForDate(entry, dateKey, now = Date.now()) {
  if (entry.canceled) return 0;
  const startOfDay = bucharestDayStart(dateKey);
  const endOfDay = bucharestDayStart(attendanceAddDays(dateKey, 1));
  const start = Math.max(Number(entry.start), startOfDay);
  const end = Math.min(entry.end == null ? now : Number(entry.end), endOfDay);
  return end > start ? roundAttendanceMinutes((end - start) / 60000) : 0;
}
function renderActiveAttendanceView() {
  if (!canViewAttendanceRooms(currentUser)) return '<section class="panel view-panel"><p class="empty-state">Camera este disponibilă membrilor cu callsign 001–650.</p></section>';
  const canReview = canReviewAttendance(currentUser);
  const now = Date.now();
  const dates = attendanceWeekDates(activeAttendanceDate);
  const selectedIndex = attendanceDayIndex(activeAttendanceDate);
  const today = attendanceDateKey(Date.now());
  const currentWeekStart = attendanceWeekStart(today);
  const selectedWeekStart = attendanceWeekStart(activeAttendanceDate);
  const canGoForward = selectedWeekStart < currentWeekStart;
  const dayTabs = dates.map((dateKey, index) => {
    const label = new Intl.DateTimeFormat('ro-RO', { timeZone: 'Europe/Bucharest', day: '2-digit', month: '2-digit' }).format(new Date(`${dateKey}T12:00:00Z`));
    return `<button type="button" class="active-attendance-day${dateKey === activeAttendanceDate ? ' is-selected' : ''}" data-attendance-date="${dateKey}" aria-pressed="${dateKey === activeAttendanceDate}" ${dateKey > today || activeAttendanceBusy || attendanceLoadPending ? 'disabled' : ''}><strong>${ATTENDANCE_DAYS[index]}</strong><span>${label}</span></button>`;
  }).join('');
  const members = attendanceDepartmentMembers.filter(member => {
    const callsign = callsignNumber(member.callsign);
    return callsign >= 1 && callsign <= 650;
  }).sort((first, second) => callsignNumber(first.callsign) - callsignNumber(second.callsign));
  const attendanceEntries = members.flatMap(member =>
    attendanceDateEntries(attendanceEntriesFor(member), activeAttendanceDate).map(entry => ({ member, entry }))
  ).sort((first, second) => Number(first.entry.start) - Number(second.entry.start));
  const openEntries = attendanceEntries.filter(({ entry }) => entry.end == null);
  const closedEntries = attendanceEntries.filter(({ entry }) => entry.end != null);
  const emptyMessage = attendanceLoadPending ? 'Se încarcă pontajele...' : attendanceSyncError ? escapeHtml(attendanceSyncError) : 'Nu există pontaje în ziua selectată.';
  const disabled = !attendanceRecordsLoaded || attendanceLoadPending || activeAttendanceBusy || Boolean(attendanceSyncError);
  const cooldownRemaining = Math.max(0, Math.ceil((attendanceDocsCooldownUntil - Date.now()) / 1000));
  const dateLabel = `${ATTENDANCE_DAYS[selectedIndex]} ${new Intl.DateTimeFormat('ro-RO', { timeZone: 'Europe/Bucharest', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(`${activeAttendanceDate}T12:00:00Z`))}`;
  const weekLabel = attendanceWeekLabel(selectedWeekStart, attendanceAddDays(selectedWeekStart, 6));
  const dayTotal = roundAttendanceMinutes(members.reduce((total, member) => total + attendanceMinutesForDateClient(attendanceEntriesFor(member), activeAttendanceDate, now), 0));
  const sheetSyncAllowed = attendanceSheetSyncAllowed(activeAttendanceDate, today);
  const actionHeaders = canReview ? '<th>VALIDARE / ANULARE</th><th>EDITARE</th>' : '';
  const renderAttendanceRows = entries => entries.map(({ member, entry }) => {
    const validated = entry.validated === true && !entry.canceled;
    const status = entry.canceled ? 'Anulat' : validated ? 'Validat' : 'Nevalidat';
    const clockOut = entry.canceled ? 'Anulat' : entry.end == null ? 'În desfășurare' : attendanceTime(entry.end);
    const duration = entry.canceled ? '0 min' : attendanceFormatMinutes(attendanceEntryMinutesForDate(entry, activeAttendanceDate, now));
    const attributes = `data-attendance-member="${escapeHtml(member.discordId)}" data-attendance-start="${Number(entry.start)}" ${activeAttendanceBusy || attendanceLoadPending ? 'disabled' : ''}`;
    const reviewControls = canReview
      ? `<td class="active-attendance-review-cell"><div class="active-attendance-review"><label class="active-attendance-check active-attendance-validate"><input type="checkbox" data-attendance-review="validated" ${attributes} ${validated ? 'checked' : ''}><span>Validat</span></label><label class="active-attendance-check active-attendance-cancel"><input type="checkbox" data-attendance-review="canceled" ${attributes} ${entry.canceled ? 'checked' : ''}><span>Anulat</span></label></div></td><td class="active-attendance-edit-cell"><button type="button" class="outline active-attendance-edit" data-attendance-edit data-attendance-member="${escapeHtml(member.discordId)}" data-attendance-start="${Number(entry.start)}" ${activeAttendanceBusy || attendanceLoadPending ? 'disabled' : ''}>✏️ Editează</button></td>`
      : '';
    return `<tr class="${entry.canceled ? 'is-canceled' : ''}"><td>${escapeHtml(normalizeCallsign(member.callsign))}</td><td>${escapeHtml(member.name || '—')}</td><td>${attendanceTypeLabel(attendanceTypeForEntry(entry))}</td><td>${attendanceTime(entry.start)}</td><td>${clockOut}${entry.autoClosed ? ' · Închis automat' : ''}</td><td>${duration}</td><td><span class="active-attendance-state${entry.canceled ? ' is-canceled' : validated ? ' is-validated' : ''}">${status}</span></td>${reviewControls}</tr>`;
  }).join('');
  const attendanceGroup = (title, entries) => `<section class="active-attendance-group"><h3>${title}</h3><div class="attendance-recent-table-wrap"><table class="attendance-recent-table active-attendance-table"><thead><tr><th>CALLSIGN</th><th>NUME</th><th>TIP</th><th>CLOCK-IN</th><th>CLOCK-OUT</th><th>DURATĂ</th><th>STARE</th>${actionHeaders}</tr></thead><tbody>${renderAttendanceRows(entries) || `<tr><td colspan="${canReview ? 9 : 7}" class="attendance-recent-empty">${attendanceLoadPending || attendanceSyncError ? emptyMessage : 'Nu există pontaje aici.'}</td></tr>`}</tbody></table></div></section>`;
  const syncButton = canReview ? `<button class="primary" id="attendance-docs-sync" type="button" ${disabled || !sheetSyncAllowed || cooldownRemaining ? 'disabled' : ''}>${cooldownRemaining ? `Sincronizează documentul (${cooldownRemaining}s)` : 'Sincronizează documentul'}</button>` : '';
  return `<section class="panel active-attendance-panel"><div class="panel-head"><div><p class="eyebrow">PONTAJE PE ZILE</p><h2>Pontaje</h2><p class="muted">Fiecare pontaj deschis în ziua selectată este afișat separat, inclusiv sesiunile închise și anulate.</p></div>${syncButton}</div><div class="active-attendance-week-nav"><button type="button" class="outline" data-attendance-week="-1" ${activeAttendanceBusy || attendanceLoadPending ? 'disabled' : ''}>← Săptămâna anterioară</button><strong>${weekLabel}</strong><button type="button" class="outline" data-attendance-week="1" ${!canGoForward || activeAttendanceBusy || attendanceLoadPending ? 'disabled' : ''}>Săptămâna următoare →</button></div><div class="active-attendance-days" role="group" aria-label="Selectează ziua săptămânii">${dayTabs}</div><div class="active-attendance-day-summary"><strong>${escapeHtml(dateLabel)}</strong><span>Total neanulat: ${dayTotal} min</span></div><p class="active-attendance-message muted" id="active-attendance-message" role="status" aria-live="polite">${escapeHtml(activeAttendanceMessage || (attendanceLoadPending ? 'Se sincronizează pontajele...' : !sheetSyncAllowed ? 'Pontajele istorice pot fi consultate; sincronizarea documentului este disponibilă pentru săptămâna curentă și, lunea, pentru duminica precedentă.' : ''))}</p>${attendanceGroup('PONTAJE DESCHISE', openEntries)}${attendanceGroup('PONTAJE ÎNCHISE', closedEntries)}</section>`;
}
function refreshActiveAttendanceView() {
  if (window.history.state?.view !== 'active-attendance') return;
  viewContent.innerHTML = renderActiveAttendanceView();
  wireActiveAttendanceEvents();
}
function openAttendanceCancellationDialog({ description, requireReason }) {
  return new Promise(resolve => {
    document.querySelector('#attendance-cancel-dialog')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'attendance-cancel-dialog';
    dialog.className = 'attendance-edit-dialog attendance-cancel-dialog';
    dialog.innerHTML = `<form class="attendance-edit-form" novalidate><p class="eyebrow">ANULARE PONTAJ</p><h3>Confirmi anularea?</h3><p class="attendance-cancel-description">${escapeHtml(description)}</p>${requireReason ? '<label for="attendance-cancel-reason">Motivul anulării (obligatoriu)<textarea id="attendance-cancel-reason" minlength="3" maxlength="500" rows="3" placeholder="Scrie motivul anulării"></textarea></label>' : ''}<p class="attendance-edit-error" role="alert"></p><div class="attendance-edit-actions"><button type="button" class="outline" data-cancel-dialog-close>Renunță</button><button type="submit" class="danger-button">Anulează pontajul</button></div></form>`;
    document.body.append(dialog);
    const form = dialog.querySelector('form');
    const reasonInput = dialog.querySelector('#attendance-cancel-reason');
    const errorBox = dialog.querySelector('.attendance-edit-error');
    let settled = false;
    const finish = value => {
      if (settled) return;
      settled = true;
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (!settled) {
        settled = true;
        resolve(null);
      }
    });
    dialog.querySelector('[data-cancel-dialog-close]').addEventListener('click', () => finish(null));
    form.addEventListener('submit', event => {
      event.preventDefault();
      const reason = reasonInput?.value.trim() || '';
      if (requireReason && (reason.length < 3 || reason.length > 500)) {
        errorBox.textContent = 'Motivul anulării trebuie să aibă între 3 și 500 de caractere.';
        reasonInput.focus();
        return;
      }
      finish(requireReason ? reason : 'Anulat de membru');
    });
    dialog.showModal();
    reasonInput?.focus();
  });
}
function wireActiveAttendanceEvents() {
  if (attendanceTimer) clearInterval(attendanceTimer);
  viewContent.querySelectorAll('[data-attendance-date]').forEach(button => button.addEventListener('click', event => {
    activeAttendanceDate = event.currentTarget.dataset.attendanceDate;
    activeAttendanceMessage = '';
    loadAttendanceRecords(true, { view: 'active', dateKey: activeAttendanceDate });
    refreshActiveAttendanceView();
  }));
  viewContent.querySelectorAll('[data-attendance-week]').forEach(button => button.addEventListener('click', event => {
    const weekStart = attendanceAddDays(attendanceWeekStart(activeAttendanceDate), Number(event.currentTarget.dataset.attendanceWeek) * 7);
    const today = attendanceDateKey(Date.now());
    activeAttendanceDate = weekStart > today ? today : weekStart;
    activeAttendanceMessage = '';
    loadAttendanceRecords(true, { view: 'active', dateKey: activeAttendanceDate });
    refreshActiveAttendanceView();
  }));
  viewContent.querySelectorAll('[data-attendance-review]').forEach(input => input.addEventListener('change', async event => {
    const target = event.currentTarget;
    const status = target.checked ? target.dataset.attendanceReview : 'unreviewed';
    const reason = status === 'canceled'
      ? await openAttendanceCancellationDialog({ description: 'Scrie motivul anulării. Acesta va fi salvat în evidența pontajului.', requireReason: true })
      : '';
    if (status === 'canceled' && reason == null) {
      refreshActiveAttendanceView();
      return;
    }
    updateAttendanceReview(target.dataset.attendanceMember, Number(target.dataset.attendanceStart), status, reason || '');
  }));
  viewContent.querySelectorAll('[data-attendance-edit]').forEach(button => button.addEventListener('click', event => openAttendanceEditDialog(event.currentTarget.dataset.attendanceMember, Number(event.currentTarget.dataset.attendanceStart))));
  viewContent.querySelector('#attendance-docs-sync')?.addEventListener('click', syncSelectedAttendanceDay);
  attendanceTimer = setInterval(async () => {
    if (window.history.state?.view !== 'active-attendance') {
      clearInterval(attendanceTimer);
      attendanceTimer = null;
      return;
    }
    if (document.visibilityState === 'visible' && !attendanceLoadPending && !activeAttendanceBusy) {
      await loadAttendanceRecords(true, { render: false, view: 'active', dateKey: activeAttendanceDate });
    }
    refreshActiveAttendanceView();
  }, 5000);
}
async function submitAttendanceDocs(action, details = {}) {
  if (!canReviewAttendance(currentUser) || !currentUser?.discordId) throw new Error('Doar conducerea sau funcția H.R. poate gestiona pontajele.');
  const response = await fetch('/api/access/attendance', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requesterId: currentUser.discordId, action, dateKey: details.dateKey || activeAttendanceDate, ...details })
  });
  const payload = await parseApiResponse(response);
  if (!response.ok) {
    const error = new Error(payload.error || 'Pontajele nu au putut fi sincronizate în document.');
    error.cooldownSeconds = payload.cooldownSeconds;
    throw error;
  }
  return payload;
}
async function updateAttendanceReview(targetDiscordId, entryStart, status, reason = '') {
  if (activeAttendanceBusy) return;
  const dateKey = activeAttendanceDate;
  activeAttendanceBusy = true;
  activeAttendanceMessage = 'Se actualizează pontajul...';
  refreshActiveAttendanceView();
  try {
    const payload = await submitAttendanceDocs('review-entry', { targetDiscordId, entryStart, status, dateKey, ...(status === 'canceled' ? { reason } : {}) });
    const entry = attendanceEntriesByDiscordId[targetDiscordId]?.find(item => Number(item.start) === entryStart);
    if (entry) {
      entry.canceled = status === 'canceled';
      entry.validated = status === 'validated';
      if (!entry.canceled) {
        delete entry.canceledAt;
        delete entry.canceledBy;
      }
    }
    const stateLabel = status === 'validated' ? 'validat' : status === 'canceled' ? 'anulat' : 'nevalidat';
    activeAttendanceMessage = payload.warning || `Pontajul a fost ${stateLabel}; durata acestuia este ${attendanceFormatMinutes(payload.minutes)}.`;
  } catch (error) {
    console.error('Attendance review update failed:', error);
    activeAttendanceMessage = error.message || 'Pontajul nu a putut fi actualizat.';
  } finally {
    activeAttendanceBusy = false;
    refreshActiveAttendanceView();
  }
}
function attendanceInputTime(value) {
  return attendanceTime(value);
}
function openAttendanceEditDialog(targetDiscordId, entryStart) {
  const member = attendanceDepartmentMembers.find(item => item.discordId === targetDiscordId);
  const entry = attendanceEntriesByDiscordId[targetDiscordId]?.find(item => Number(item.start) === entryStart);
  if (!member || !entry) return;
  document.querySelector('#attendance-edit-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'attendance-edit-dialog';
  dialog.className = 'attendance-edit-dialog';
  dialog.innerHTML = `<form method="dialog" class="attendance-edit-form"><p class="eyebrow">EDITARE PONTAJ</p><h3>${escapeHtml(member.name || '—')} · ${escapeHtml(normalizeCallsign(member.callsign))}</h3><label>Clock-IN (24h)<input type="text" name="clockIn" inputmode="text" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" title="Folosește formatul de 24 de ore HH:MM (ex. 14:30)" placeholder="HH:MM" maxlength="5" required value="${attendanceInputTime(entry.start)}"></label><label>Clock-OUT (24h)<input type="text" name="clockOut" inputmode="text" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" title="Folosește formatul de 24 de ore HH:MM (ex. 14:30)" placeholder="HH:MM" maxlength="5" ${entry.end == null ? '' : 'required'} value="${entry.end == null ? '' : attendanceInputTime(entry.end)}"></label><label>Motiv (obligatoriu)<textarea name="reason" required minlength="3" maxlength="500" rows="3" placeholder="Scrie motivul editării"></textarea></label><p class="attendance-edit-error" role="alert"></p><div class="attendance-edit-actions"><button type="button" class="outline" data-edit-cancel>Renunță</button><button type="submit" class="primary">Salvează</button></div></form>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  dialog.querySelector('[data-edit-cancel]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = new FormData(form);
    const reason = String(data.get('reason') || '').trim();
    const errorBox = form.querySelector('.attendance-edit-error');
    if (reason.length < 3) { errorBox.textContent = 'Motivul editării este obligatoriu.'; return; }
    form.querySelector('[type="submit"]').disabled = true;
    try {
      const payload = await submitAttendanceDocs('edit-entry', { targetDiscordId, entryStart, clockIn: String(data.get('clockIn') || ''), clockOut: String(data.get('clockOut') || ''), reason });
      dialog.close();
      activeAttendanceMessage = payload.warning || `Pontajul a fost editat; durata acestuia este ${attendanceFormatMinutes(payload.minutes)}.`;
      await loadAttendanceRecords(true, { render: false, view: 'active', dateKey: activeAttendanceDate });
      refreshActiveAttendanceView();
    } catch (error) {
      errorBox.textContent = error.message || 'Pontajul nu a putut fi editat.';
      form.querySelector('[type="submit"]').disabled = false;
    }
  });
  dialog.showModal();
}
function openAttendanceSyncConfirmDialog(dateKey) {
  return new Promise(resolve => {
    document.querySelector('#attendance-sync-modal')?.remove();
    const dayIndex = attendanceDayIndex(dateKey);
    const dayName = ATTENDANCE_DAYS[dayIndex] || '';
    const formattedDate = new Intl.DateTimeFormat('ro-RO', { timeZone: 'Europe/Bucharest', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(`${dateKey}T12:00:00Z`));
    const backdrop = document.createElement('div');
    backdrop.id = 'attendance-sync-modal';
    backdrop.className = 'modal-backdrop open';
    backdrop.innerHTML = `<div class="modal attendance-sync-modal" role="dialog" aria-modal="true" aria-labelledby="attendance-sync-title"><button class="close" type="button" aria-label="Închide" data-sync-cancel>×</button><p class="eyebrow">SINCRONIZARE DOCUMENT</p><h2 id="attendance-sync-title">Confirmi sincronizarea?</h2><p class="muted attendance-sync-subtitle">Pontajele din această zi vor fi scrise în fila <strong>EVIDENTA ACTIVITATE</strong> din Google Sheets.</p><div class="attendance-sync-date-pill"><span>Zi selectată</span><strong>${escapeHtml(dayName ? `${dayName}, ${formattedDate}` : formattedDate)}</strong></div><ul class="attendance-sync-rules"><li>Membrii fără pontaj în ziua selectată vor primi <strong>0</strong>.</li><li>Valorile existente de tip <strong>60+</strong> vor deveni <strong>60+0</strong> (sau cu minutele aferente).</li></ul><div class="attendance-sync-actions"><button type="button" class="outline" data-sync-cancel>Renunță</button><button type="button" class="primary" data-sync-confirm>Sincronizează documentul</button></div></div>`;
    document.body.append(backdrop);
    let settled = false;
    const onKeyDown = event => {
      if (event.key === 'Escape') finish(false);
    };
    const finish = confirmed => {
      if (settled) return;
      settled = true;
      document.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
      resolve(confirmed);
    };
    document.addEventListener('keydown', onKeyDown);
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop) finish(false);
    });
    backdrop.querySelectorAll('[data-sync-cancel]').forEach(button => button.addEventListener('click', () => finish(false)));
    const confirmButton = backdrop.querySelector('[data-sync-confirm]');
    confirmButton.addEventListener('click', () => finish(true));
    confirmButton.focus();
  });
}
async function syncSelectedAttendanceDay() {
  if (activeAttendanceBusy || attendanceDocsCooldownUntil > Date.now()) return;
  const confirmed = await openAttendanceSyncConfirmDialog(activeAttendanceDate);
  if (!confirmed) return;
  const dateKey = activeAttendanceDate;
  activeAttendanceBusy = true;
  activeAttendanceMessage = 'Se adaugă pontajele în document...';
  refreshActiveAttendanceView();
  try {
    const payload = await submitAttendanceDocs('sync-docs-all', { dateKey });
    startAttendanceDocsCooldown(payload.cooldownSeconds || 60);
    activeAttendanceMessage = `Pontaje sincronizate în document pentru ${ATTENDANCE_DAYS[attendanceDayIndex(dateKey)]}: ${payload.updated}.${payload.warning ? ` ${payload.warning}` : ''}`;
  } catch (error) {
    console.error('Department attendance document sync failed:', error);
    if (Number(error.cooldownSeconds) > 0) startAttendanceDocsCooldown(error.cooldownSeconds);
    activeAttendanceMessage = error.message || 'Pontajele nu au putut fi sincronizate în document.';
  } finally {
    activeAttendanceBusy = false;
    refreshActiveAttendanceView();
  }
}
function wireAttendanceEvents() {
  if (attendanceTimer) clearInterval(attendanceTimer);
  const refresh = () => {
    const status = document.querySelector('#attendance-status');
    const open = attendanceEntries().find(entry => !entry.end);
    if (status && open) status.textContent = `Pontaj activ de ${attendanceFormatMinutes(attendanceMinutes(open))}, început la ${attendanceTime(open.start)}.`;
  };
  const submitAction = async (action, button) => {
    if (attendanceActionPending || !attendanceRecordsLoaded || attendanceLoadPending || attendanceSyncError || button.disabled) return;
    const cancellationReason = action === 'cancel'
      ? await openAttendanceCancellationDialog({ description: 'Scrie motivul anulării. Acesta va fi trimis în mesajul Discord.', requireReason: true })
      : '';
    if (action === 'cancel' && cancellationReason == null) return;
    attendanceActionPending = true;
    if (action === 'start') {
      attendanceOptimisticStart = {
        start: Date.now(),
        end: null,
        ...(button.dataset.attendanceType && button.dataset.attendanceType !== 'regular' ? { type: button.dataset.attendanceType } : {})
      };
    }
    const actionButtons = [...document.querySelectorAll('[data-attendance-action]')];
    actionButtons.forEach(actionButton => { actionButton.disabled = true; });
    const status = document.querySelector('#attendance-status');
    if (status && action !== 'start') status.textContent = action === 'cancel' ? 'Se anulează pontajul...' : 'Se sincronizează pontajul...';
    if (action === 'start') refreshAttendanceView();
    const saved = action === 'cancel'
      ? await syncAttendanceRemote('cancel', currentUser.discordId, button.dataset.attendanceType || 'regular', cancellationReason)
      : await syncAttendanceRemote(action, '', button.dataset.attendanceType || 'regular');
    if (saved) {
      attendanceOptimisticStart = null;
      if (action !== 'start') await loadAttendanceRecords(false, { render: false });
      attendanceActionPending = false;
      refreshAttendanceView();
      const refreshedStatus = document.querySelector('#attendance-status');
      if (refreshedStatus && saved.warning) refreshedStatus.textContent = saved.warning;
    }
    else {
      attendanceOptimisticStart = null;
      attendanceActionPending = false;
      refreshAttendanceView();
    }
  };
  document.querySelectorAll('[data-attendance-action]').forEach(button => button.addEventListener('click', event => submitAction(event.currentTarget.dataset.attendanceAction, event.currentTarget)));
  document.querySelectorAll('[data-cancel-attendance]').forEach(button => button.addEventListener('click', async event => {
    const targetDiscordId = event.currentTarget.dataset.cancelAttendance;
    const reason = await openAttendanceCancellationDialog({ description: 'Motivul anulării va fi salvat în evidența pontajului.', requireReason: true });
    if (reason == null) return;
    event.currentTarget.disabled = true;
    const saved = await syncAttendanceRemote('cancel', targetDiscordId, 'regular', reason);
    if (saved) {
      await loadAttendanceRecords(false, { render: false });
      refreshAttendanceView();
      const status = document.querySelector('#attendance-status');
      if (status && saved.warning) status.textContent = saved.warning;
    } else {
      const status = document.querySelector('#attendance-status');
      if (status) status.textContent = attendanceSyncError;
      event.currentTarget.disabled = false;
    }
  }));
  attendanceTimer = setInterval(() => {
    if (window.history.state?.view !== 'attendance') {
      clearInterval(attendanceTimer);
      attendanceTimer = null;
      return;
    }
    if (!attendanceLoadPending) loadAttendanceRecords(false);
    else refresh();
  }, 30000);
  refresh();
}
function refreshAttendanceView() {
  if (window.history.state?.view !== 'attendance') return;
  viewContent.innerHTML = renderAttendanceView();
  wireAttendanceEvents();
}
async function syncAttendanceRemote(action, targetDiscordId = '', attendanceType = 'regular', reason = '') {
  if (!currentUser?.discordId) return false;
  try {
    const response = await fetch('/api/access/attendance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requesterId: currentUser.discordId, action, targetDiscordId, ...(action === 'start' || action === 'stop' ? { attendanceType } : {}), ...(action === 'cancel' ? { reason } : {}) }) });
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Pontajul nu a putut fi sincronizat.');
    if (action !== 'cancel') {
      if (!Array.isArray(payload.entries)) throw new Error('Răspunsul de sincronizare a pontajului este invalid.');
      saveAttendanceEntries(payload.entries);
    }
    attendanceRecordsLoaded = true;
    attendanceSyncError = '';
    return { warning: payload.warning || '' };
  } catch (error) {
    console.error('Attendance sync failed:', error);
    attendanceSyncError = error.message || 'Pontajul nu a putut fi sincronizat.';
    return false;
  }
}
async function loadAttendancePermissions() {
  if (!currentUser?.discordId) return;
  attendanceAllowedTypes = ['regular'];
  attendancePermissionsError = '';
  try {
    const requesterId = encodeURIComponent(currentUser.discordId);
    const response = await fetch(`/api/access/functions?requesterId=${requesterId}`);
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Funcțiile membrului nu au putut fi verificate.');
    if (!Array.isArray(payload.assignments)) throw new Error('Răspuns invalid la verificarea funcțiilor membrului.');
    const assignment = payload.assignments.find(item => item.discordId === currentUser.discordId);
    if (!Array.isArray(assignment?.attendanceTypes)) throw new Error('Funcțiile pentru pontaj nu au fost găsite în coloana K.');
    attendanceAllowedTypes = assignment.attendanceTypes;
  } catch (error) {
    console.error('Attendance function permissions could not be loaded:', error);
    const fallbackFunctions = String(currentUser?.functions || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const fallbackHasHr = fallbackFunctions.split('|').some(value => ['HR', 'HRAV', 'HRHRAV', 'MANAGERHR', 'RESPONSABILHR'].includes(value.replace(/[^A-Z0-9]/g, '')));
    attendanceAllowedTypes = fallbackHasHr ? ['regular', 'hr'] : ['regular'];
    attendancePermissionsError = fallbackHasHr ? '' : (error.message || 'Funcțiile membrului nu au putut fi verificate.');
  }
  if (window.history.state?.view === 'attendance') refreshAttendanceView();
}
async function loadAttendanceRecords(allMembers = false, { render = true, view, dateKey } = {}) {
  if (!currentUser?.discordId) return;
  attendanceLoadPending = true;
  attendanceRecordsLoaded = false;
  attendanceSyncError = '';
  try {
    const attendanceView = view || (allMembers ? 'activity' : 'own');
    const requester = encodeURIComponent(currentUser.discordId);
    const dateQuery = attendanceView === 'active' ? `&date=${encodeURIComponent(dateKey || attendanceDateKey(Date.now()))}` : '';
    const response = await fetch(`/api/access/attendance?requesterId=${requester}&view=${attendanceView}${dateQuery}`);
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Pontajele nu au putut fi încărcate.');
    if (payload.configured === false) throw new Error('Pontajele online nu sunt configurate.');
    if (allMembers) {
      if (!payload.entries || typeof payload.entries !== 'object' || Array.isArray(payload.entries)) throw new Error('Răspunsul cu pontajele departamentului este invalid.');
      attendanceEntriesByDiscordId = Object.fromEntries(Object.entries(payload.entries).map(([id, entries]) => [id, Array.isArray(entries) ? entries : []]));
      attendanceDepartmentMembers = Array.isArray(payload.members) ? payload.members : [];
      if (attendanceView === 'active') attendanceReviewStates = payload.reviewStates && typeof payload.reviewStates === 'object' && !Array.isArray(payload.reviewStates) ? payload.reviewStates : {};
      saveAttendanceEntries(attendanceEntriesByDiscordId[currentUser.discordId] || []);
    } else {
      if (!Array.isArray(payload.entries)) throw new Error('Răspunsul cu pontajul personal este invalid.');
      saveAttendanceEntries(payload.entries);
    }
  } catch (error) {
    console.error('Attendance records load failed:', error);
    attendanceSyncError = error.message || 'Pontajele nu au putut fi încărcate.';
  } finally {
    attendanceLoadPending = false;
    attendanceRecordsLoaded = true;
  }
  if (!render) return;
  refreshAttendanceView();
  refreshActiveAttendanceView();
  if (window.history.state?.view === 'tester-profile') {
    const member = testers.find(item => normalizeCallsign(item.callsign) === window.history.state.callsign) || directoryMembers.find(item => normalizeCallsign(item.callsign) === window.history.state.callsign);
    if (member) refreshTesterProfileAttendance(member);
  }
  renderProfileData();
}
async function loadActivityEntries() {
  if (!currentUser?.discordId) return;
  activityLoadError = '';
  const status = document.querySelector('#activity-status');
  const requester = encodeURIComponent(currentUser.discordId);
  try {
    const response = await fetch(`/api/access/directory?requesterId=${requester}&view=activity`);
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Pontajele din document nu au putut fi încărcate.');
    if (!Array.isArray(payload.members)) throw new Error('Răspunsul documentului departamentului este invalid.');
    directoryMembers = payload.members;
    activityWeeksByDiscordId = Object.fromEntries(payload.members.map(member => [member.discordId, member.attendanceWeeks || []]));
  } catch (error) {
    console.error('Activity records load failed:', error);
    activityLoadError = error.message || 'Pontajele nu au putut fi încărcate.';
    if (status) status.textContent = `Pontajele nu au putut fi sincronizate: ${error.message}`;
  }
  activityDataLoaded = true;
  await loadAttendanceRecords(true, { render: false, view: 'active', dateKey: attendanceDateKey(Date.now()) });
  if (window.history.state?.view === 'activity') renderActivityViewPreservingScroll();
  else if (window.history.state?.view === 'activity-member') {
    const member = directoryMembers.find(item => normalizeCallsign(item.callsign) === window.history.state.callsign);
    if (member) viewContent.innerHTML = renderActivityMemberView(member);
  } else if (window.history.state?.view === 'tester-profile') {
    const member = testers.find(item => normalizeCallsign(item.callsign) === window.history.state.callsign) || directoryMembers.find(item => normalizeCallsign(item.callsign) === window.history.state.callsign);
    if (member) refreshTesterProfileAttendance(member);
  }
  if (window.history.state?.view === 'activity') scheduleActivityAttendanceRefresh();
  renderProfileData();
}
function scheduleActivityAttendanceRefresh() {
  if (attendanceTimer) clearInterval(attendanceTimer);
  attendanceTimer = setInterval(async () => {
    if (window.history.state?.view !== 'activity') {
      clearInterval(attendanceTimer);
      attendanceTimer = null;
      return;
    }
    if (attendanceLoadPending) return;
    await loadAttendanceRecords(true, { render: false, view: 'active', dateKey: attendanceDateKey(Date.now()) });
    if (window.history.state?.view === 'activity') renderActivityViewPreservingScroll();
  }, 30000);
}
async function loadOwnActivityEntries() {
  if (!currentUser?.discordId) return;
  activityLoadError = '';
  try {
    const response = await fetch(`/api/access/directory?requesterId=${encodeURIComponent(currentUser.discordId)}&view=attendance`);
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Pontajele din document nu au putut fi încărcate.');
    const member = Array.isArray(payload.members) ? payload.members.find(item => item.discordId === currentUser.discordId) : null;
    if (!member) throw new Error('Rândul tău nu a fost găsit în documentul departamentului.');
    activityWeeksByDiscordId[currentUser.discordId] = member.attendanceWeeks || [];
    currentUser.attendanceMinimumMinutes = member.attendanceMinimumMinutes;
  } catch (error) {
    console.error('Own attendance load failed:', error);
    activityLoadError = error.message || 'Pontajele nu au putut fi încărcate.';
  }
  activityDataLoaded = true;
  await loadAttendanceRecords(false, { render: false });
  renderProfileData();
}
let activitySearch = '';
let activityShowWeeks = false;
function attendanceLeaveCode(value) {
  const code = String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
  if (code === 'CVV' || code === 'CCV') return 'CVV';
  if (/^(?:CO|CO[\s-]*CIVIL|CONCEDIU)$/.test(code)) return 'CO';
  return '';
}
function activityDayCells(member, today, target) {
  const leadershipExempt = isLeadershipAttendanceExempt(member);
  const docDays = Array.isArray(member.attendanceDays) ? member.attendanceDays : [];
  const live = attendanceWeekData(today, attendanceEntriesFor(member)).minutes;
  const todayIndex = attendanceDayIndex(today);
  return ATTENDANCE_DAYS.map((_, index) => {
    const raw = docDays.length === 7 ? String(docDays[index]?.value ?? '').trim() : '';
    const leaveCode = docDays.length === 7 ? attendanceLeaveCode(raw) : '';
    if (leadershipExempt) {
      return `<td class="activity-day-value ${leaveCode ? 'is-leave' : ''}${index === todayIndex ? ' is-today' : ''}"><strong>${leaveCode || '—'}</strong></td>`;
    }
    const isLeave = Boolean(leaveCode);
    const parsed = parseFloat(raw.replace(',', '.'));
    const hasDoc = docDays.length === 7;
    const text = isLeave ? leaveCode : hasDoc
      ? raw && Number.isFinite(parsed) ? String(roundAttendanceMinutes(parsed)) : (raw || '0')
      : String(live[index] || 0);
    const minutes = hasDoc ? (Number.isFinite(parsed) ? parsed : 0) : (live[index] || 0);
    const numeric = !hasDoc || (raw !== '' && /^[\d.,]+$/.test(raw));
    const state = target ? (minutes >= target ? 'meets-minimum' : 'below-minimum') : '';
    const percent = target ? Math.min(100, Math.round(minutes / target * 100)) : 0;
    return `<td class="activity-day-value ${isLeave ? 'is-leave' : state}${index === todayIndex ? ' is-today' : ''}"><strong>${escapeHtml(text)}${numeric && !isLeave ? ' min' : ''}</strong>${target && !isLeave ? `<span class="activity-bar"><i style="width:${percent}%"></i></span>` : ''}</td>`;
  }).join('');
}
function activityWeekMetrics(value, dailyMinimum) {
  const raw = String(value || '').trim();
  if (attendanceLeaveCode(raw)) {
    return { leaveDays: 7, percentage: null, average: null };
  }
  const match = raw.match(/^(\d+(?:[.,]\d+)?)\s*(?:\/\s*(\d+)\s*(CO|CVV|CCV))?$/i);
  if (!match || !dailyMinimum) return { leaveDays: 0, percentage: null, average: null };
  const minutes = Number(match[1].replace(',', '.'));
  const leaveDays = Math.min(7, Number(match[2] || 0));
  if (leaveDays === 7) return { leaveDays, percentage: null, average: null };
  const average = minutes;
  return { leaveDays, average, percentage: average / dailyMinimum * 100 };
}
function activityWeekCell(value, dailyMinimum) {
  const raw = String(value || '—').trim() || '—';
  const metrics = activityWeekMetrics(raw, dailyMinimum);
  const standaloneLeave = attendanceLeaveCode(raw);
  if (metrics.leaveDays === 7) return `<td class="activity-history-value is-leave"><strong>${standaloneLeave}</strong></td>`;
  const state = metrics.percentage == null
    ? ''
    : metrics.percentage < 50
      ? 'is-below-minimum'
      : metrics.percentage < 100
        ? 'is-half-minimum'
        : 'is-meets-minimum';
  const valueParts = raw.match(/^(\d+(?:[.,]\d+)?)\s*(?:\/\s*(\d+)\s*(CO|CVV|CCV))?$/i);
  const displayedValue = valueParts
    ? `${escapeHtml(valueParts[1])}${Number(valueParts[2] || 0) ? `<span class="activity-week-leave">+${escapeHtml(valueParts[2])} ${attendanceLeaveCode(valueParts[3])}</span>` : ''}`
    : escapeHtml(raw);
  const average = metrics.average == null ? '' : `<small class="activity-week-average">Medie ${Math.round(metrics.average)} min · ${Math.round(metrics.percentage)}%</small>`;
  return `<td class="activity-history-value ${state}"${metrics.percentage == null ? '' : ` title="Media: ${Math.round(metrics.average)} min din ${dailyMinimum} min pe ${7 - metrics.leaveDays} zile lucrate"`}><strong>${displayedValue}</strong>${average}</td>`;
}
function renderActivityView() {
  if (!canViewAttendanceRooms(currentUser)) return '<section class="panel view-panel"><p class="empty-state">Camera este disponibilă membrilor cu callsign 001–650.</p></section>';
  const members = sortMembers(directoryMembers.filter(member => String(member?.name || '').trim() && callsignNumber(member.callsign) >= 1 && callsignNumber(member.callsign) <= 650));
  const weeks = members.find(member => member.attendanceWeeks?.length)?.attendanceWeeks || [];
  const today = attendanceDateKey(Date.now());
  const weekStart = attendanceWeekStart(today);
  const todayIndex = attendanceDayIndex(today);
  const dayHeaders = ATTENDANCE_DAYS.map((day, index) => {
    const date = attendanceAddDays(weekStart, index).split('-').reverse().slice(0, 2).join('.');
    return `<th class="${index === todayIndex ? 'is-today' : ''}"><span>${day}</span><small>${date}</small></th>`;
  }).join('');
  const headers = activityShowWeeks ? weeks.map(week => {
    const match = String(week.label || '').match(/CW\s*(\d+)(?:\s*\(([^)]+)\))?/i);
    return `<th class="activity-week-header">${match
      ? `<span>Săpt. ${escapeHtml(match[1])}</span>${match[2] ? `<small>${escapeHtml(match[2])}</small>` : ''}`
      : `<span>${escapeHtml(String(week.label || '').replace(/^TOTAL\s*\/\s*ZI\s*/i, 'Săptămânal '))}</span>`}</th>`;
  }).join('') : '';
  const rankGroups = new Map();
  members.forEach(member => {
    const rank = String(member.rank || '').trim() || 'Fără grad';
    const key = rank.toLowerCase();
    if (!rankGroups.has(key)) rankGroups.set(key, { rank, members: [] });
    rankGroups.get(key).members.push(member);
  });
  const visibleWeeks = activityShowWeeks ? weeks : [];
  const columnCount = visibleWeeks.length + 9;
  const dayColumnWidth = visibleWeeks.length ? 6 : 75 / ATTENDANCE_DAYS.length;
  const weekColumnWidth = visibleWeeks.length ? 33 / visibleWeeks.length : 0;
  const tableColumns = `<colgroup><col style="width:19%"><col style="width:6%">${ATTENDANCE_DAYS.map(() => `<col style="width:${dayColumnWidth}%">`).join('')}${visibleWeeks.map(() => `<col style="width:${weekColumnWidth}%">`).join('')}</colgroup>`;
  const rows = [...rankGroups.values()].map(group => `<tr class="activity-group-row"><th colspan="${columnCount}">${escapeHtml(group.rank)} <span>${group.members.length}</span></th></tr>` + group.members.map(member => {
    const values = activityWeeksFor(member);
    const target = Number(member.attendanceMinimumMinutes) || 0;
    const exemptFromAttendance = isLeadershipAttendanceExempt(member);
    const search = normalizeCallsign(member.callsign) + ' ' + member.name + ' ' + (member.rank || '');
    return `<tr data-activity-search="${escapeHtml(search.toLowerCase())}"><td class="activity-member"><button class="activity-member-link" type="button" data-activity-member="${escapeHtml(normalizeCallsign(member.callsign))}" aria-label="Vezi pontajele pentru ${escapeHtml(member.name)}">${avatarFor(member)}<span><small><b class="activity-callsign">${escapeHtml(normalizeCallsign(member.callsign))}</b></small><strong>${escapeHtml(member.name)}</strong></span></button></td><td class="activity-minimum">${target ? `${target} min` : '—'}</td>${activityDayCells(member, today, target)}${visibleWeeks.map((week, index) => exemptFromAttendance ? '<td class="activity-history-value"><strong>—</strong></td>' : activityWeekCell(values[index]?.value || '—', target)).join('')}</tr>`;
  }).join('')).join('');
  const statusText = activityLoadError ? `Nu s-au putut încărca datele: ${activityLoadError}` : attendanceSyncError ? `Pontajele live nu s-au putut actualiza: ${attendanceSyncError}` : members.length ? `${members.length} membri afișați (001–650).` : 'Lista departamentului se încarcă...';
  return `<section class="panel activity-panel"><div class="panel-head activity-head"><div><p class="eyebrow">LISTA DEPARTAMENT</p><h2>Evidență activitate</h2><p class="muted">Minutele pe zile și totalurile săptămânale sunt preluate din documentul departamentului.</p></div><div class="activity-tools"><button class="outline site-guide-frame activity-weeks-toggle" id="activity-weeks-toggle" type="button" aria-pressed="${activityShowWeeks}">${activityShowWeeks ? 'Ascunde totalurile săptămânale' : 'Arată totalurile săptămânale'}</button><input class="activity-search" id="activity-search" type="search" placeholder="Caută după nume, callsign sau grad" value="${escapeHtml(activitySearch)}" aria-label="Caută membru"></div></div><p class="activity-status muted" id="activity-status" role="status" aria-live="polite">${escapeHtml(statusText)}</p><div class="activity-table-wrap"><table class="activity-table">${tableColumns}<thead><tr><th>MEMBRU</th><th>MINIM</th>${dayHeaders}${headers}</tr></thead><tbody>${rows || `<tr><td colspan="${weeks.length + 9}">Nu există membri disponibili.</td></tr>`}</tbody></table></div></section>`;
}
function applyActivitySearch() {
  const query = activitySearch.trim().toLowerCase();
  document.querySelectorAll('.activity-table tbody tr[data-activity-search]').forEach(row => { row.hidden = Boolean(query) && !row.dataset.activitySearch.includes(query); });
  document.querySelectorAll('.activity-table .activity-group-row').forEach(header => {
    let next = header.nextElementSibling;
    let visible = false;
    while (next && !next.classList.contains('activity-group-row')) { if (!next.hidden) visible = true; next = next.nextElementSibling; }
    header.hidden = !visible;
  });
}
function renderActivityViewPreservingScroll() {
  const currentTable = viewContent.querySelector('.activity-table-wrap');
  const tableScrollTop = currentTable?.scrollTop || 0;
  const tableScrollLeft = currentTable?.scrollLeft || 0;
  const pageScrollX = window.scrollX;
  const pageScrollY = window.scrollY;
  viewContent.innerHTML = renderActivityView();
  applyActivitySearch();
  const nextTable = viewContent.querySelector('.activity-table-wrap');
  if (nextTable) {
    nextTable.scrollTop = tableScrollTop;
    nextTable.scrollLeft = tableScrollLeft;
  }
  if (window.scrollX !== pageScrollX || window.scrollY !== pageScrollY) {
    window.scrollTo({ top: pageScrollY, left: pageScrollX, behavior: 'instant' });
  }
}
document.addEventListener('click', event => {
  if (!event.target.closest?.('#activity-weeks-toggle')) return;
  activityShowWeeks = !activityShowWeeks;
  renderActivityViewPreservingScroll();
});
document.addEventListener('input', event => {
  if (event.target?.id !== 'activity-search') return;
  activitySearch = event.target.value;
  applyActivitySearch();
});function renderActivityMemberView(member) {
  return `<section class="panel activity-member-panel"><div class="panel-head"><div><p class="eyebrow">PONTAJE MEMBRU</p><h2>${escapeHtml(member.name || 'Membru')}</h2><p class="muted">${escapeHtml(normalizeCallsign(member.callsign))} · ${escapeHtml(member.rank || '—')}</p></div><button class="outline" type="button" data-back-to-activity>← Înapoi la evidență</button></div>${renderAttendanceProfilePanel(member, { loaded: activityDataLoaded })}</section>`;
}
function openActivityMember(member, { push = true, previousView: requestedPreviousView } = {}) {
  if (!canViewAttendanceRooms(currentUser)) return;
  const callsign = normalizeCallsign(member.callsign);
  const currentState = window.history.state || {};
  const previousView = requestedPreviousView || (currentState.view === 'activity-member' ? currentState.previousView : document.querySelector('.nav-item.active')?.dataset.view || 'activity');
  const canReturnHistory = push && previousView === 'activity';
  const routeState = { view: 'activity-member', callsign, previousView, canReturnHistory };
  const route = `#activity-member-${encodeURIComponent(callsign)}`;
  if (push) window.history.pushState(routeState, '', route);
  else window.history.replaceState(routeState, '', route);
  saveActiveRoute(routeState);
  document.querySelector('#overview-view').hidden = true;
  document.querySelector('#overview-view').style.display = 'none';
  viewContent.hidden = false;
  viewContent.style.display = 'block';
  viewContent.innerHTML = renderActivityMemberView(member);
  document.querySelector('#section-label').textContent = 'SITE TESTERI';
  document.querySelector('#page-label').textContent = `Pontaje: ${member.name || normalizeCallsign(member.callsign)}`;
  document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.view === 'activity'));
  loadActivityEntries();
}
function testQuestionEditorHtml(question, index) {
  return `<fieldset class="test-editor-question"><legend>Întrebarea ${index + 1}</legend><label>Întrebare<textarea data-question-text rows="2">${escapeHtml(question?.text || '')}</textarea></label><label>Răspuns<textarea data-question-answer rows="2">${escapeHtml(question?.answer || '')}</textarea></label><button type="button" class="outline danger-button" data-remove-question="${index}">Șterge întrebarea</button></fieldset>`;
}
function renderTestQuestionEditor(container, questions) {
  container.innerHTML = questions.map(testQuestionEditorHtml).join('') || '<p class="muted">Nu există întrebări. Adaugă una pentru a începe.</p>';
}
function wireTestersEvents() {
  const add = document.querySelector('#view-add'); if (add) add.onclick = () => openAddModal();
  const remove = document.querySelector('#view-remove'); if (remove) remove.onclick = () => openRemoveModal();
}
function wireSettingsEvents() {
  const editor = document.querySelector('#test-editor-select');
  const editorTitle = document.querySelector('#test-editor-title');
  const editorDescription = document.querySelector('#test-editor-description');
  const editorInstructions = document.querySelector('#test-editor-instructions');
  const editorMaxWrong = document.querySelector('#test-editor-max-wrong');
  const questionContainer = document.querySelector('#test-editor-questions');
  const editorStatus = document.querySelector('#test-editor-status');
  if (!editor || !questionContainer) return;
  let currentDefinition = {};
  const readEditorQuestions = () => [...questionContainer.querySelectorAll('.test-editor-question')].map(item => ({
    text: item.querySelector('[data-question-text]').value.trim(),
    answer: item.querySelector('[data-question-answer]').value.trim()
  }));
  const loadDefinition = definition => {
    const value = definition || testDefinitions[editor.value] || {};
    currentDefinition = value;
    editorTitle.value = value.title || (editor.value === 'Test parașutiști' ? 'Test Parasutism' : editor.value);
    editorDescription.value = value.description || '';
    editorInstructions.value = value.instructions || '';
    editorMaxWrong.value = Number.isFinite(Number(value.maxWrong)) ? value.maxWrong : '';
    renderTestQuestionEditor(questionContainer, Array.isArray(value.questions) ? value.questions : []);
  };
  editor.onchange = () => loadDefinition();
  loadDefinition();
  questionContainer.onclick = event => {
    const removeButton = event.target.closest('[data-remove-question]');
    if (!removeButton) return;
    const questions = readEditorQuestions();
    questions.splice(Number(removeButton.dataset.removeQuestion), 1);
    renderTestQuestionEditor(questionContainer, questions);
  };
  document.querySelector('#add-test-question').onclick = () => {
    renderTestQuestionEditor(questionContainer, [...readEditorQuestions(), { text: '', answer: '' }]);
  };
  document.querySelector('#save-test-definition').onclick = async () => {
    try {
      const value = {
        ...currentDefinition,
        name: editor.value,
        title: editorTitle.value.trim() || editor.value,
        description: editorDescription.value.trim(),
        instructions: editorInstructions.value.trim(),
        questions: readEditorQuestions()
      };
      if (editorMaxWrong.value.trim() === '') delete value.maxWrong;
      else value.maxWrong = Number(editorMaxWrong.value);
      if (!Number.isFinite(value.maxWrong) && value.maxWrong !== undefined) throw new Error('Număr maxim de greșeli invalid');
      testDefinitions[editor.value] = value;
      currentDefinition = value;
      editorStatus.textContent = 'Se salvează global…';
      try {
        await persistTestDefinitions();
        saveTestDefinitions();
        editorStatus.textContent = 'Test salvat global (vizibil pentru toți).';
      } catch (serverError) {
        saveTestDefinitions();
        editorStatus.textContent = `Salvat doar local: ${serverError.message}`;
      }
      renderRows();
    } catch (error) { editorStatus.textContent = error.message || 'Definiție JSON invalidă.'; }
  };
}


const ADVENT_MEDICAL_ITEMS = [
  ['Stetoscop', '🩺'],
  ['Tensiometru', '🩸'],
  ['Termometru', '🌡️'],
  ['Oximetru', '💓'],
  ['Trusă medicală', '🧰'],
  ['Sticluță de perfuzie', '💧'],
  ['Seringă', '💉'],
  ['Tavă chirurgicală', '🧪'],
  ['Mască de oxigen', '😷'],
  ['Sutură', '🪡'],
  ['Vată medicală', '☁️'],
  ['Bandaj elastic', '🩹'],
  ['Placă defibrilator', '⚡'],
  ['Ambulance kit', '🚑'],
  ['Lumină de examinare', '🔦'],
  ['Cutie cu medicamente', '💊'],
  ['Lămpi chirurgicale', '🔆'],
  ['Stativ perfuzie', '🧷'],
  ['Vaselină medicală', '🧴'],
  ['Foarfecă medicală', '✂️'],
  ['Lupă medicală', '🔬'],
  ['Scaun cu role', '♿'],
  ['Mască de reanimare', '🫁'],
  ['Cadou medical', '🎁']
];
let adventCalendarData = null;
let adventCalendarLoading = false;
let adventCalendarRefreshQueued = false;
let adventCalendarQueuedLiveOnly = true;

function adventCountdownForDay(year, day) {
  const now = new Date();
  const openTime = day === 1
    ? new Date(`${year}-11-30T21:01:00+02:00`).getTime()
    : new Date(`${year}-12-${String(day - 1).padStart(2, '0')}T21:01:00+02:00`).getTime();
  const closeTime = new Date(`${year}-12-${String(day).padStart(2, '0')}T20:59:00+02:00`).getTime();
  const drawTime = new Date(`${year}-12-${String(day).padStart(2, '0')}T21:00:00+02:00`).getTime();
  const nowTime = now.getTime();

  if (nowTime < openTime) {
    const remaining = openTime - nowTime;
    const label = '21:01';
    return `Ziua ${day}.12 · deschidere ${label} · ${adventDurationText(remaining)}`;
  }
  if (nowTime < closeTime) {
    return `Ziua ${day}.12 · rămâne ${adventDurationText(closeTime - nowTime)} · închidere 20:59`;
  }
  if (nowTime < drawTime) {
    return `Ziua ${day}.12 · extragere în ${adventDurationText(drawTime - nowTime)}`;
  }
  return `Ziua ${day}.12 · înscrieri închise · extragere 21:00`;
}

function adventDurationText(milliseconds) {
  let seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  seconds %= 3600;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(remainingSeconds).padStart(2, '0')}s`;
  return `${String(minutes).padStart(2, '0')}m ${String(remainingSeconds).padStart(2, '0')}s`;
}

function renderAdventCalendarView() {
  const calendarYear = adventCalendarData?.year || new Date().getFullYear();
  const canViewParticipants = hasLeadershipCallsign(currentUser);
  const cards = ADVENT_MEDICAL_ITEMS.map(([name, icon], index) => {
    const day = index + 1;
    const data = adventCalendarData?.days?.find(item => item.day === day);
    const registered = Boolean(data?.registered);
    const winner = data?.winner;
    const participantCount = data?.participantCount || 0;
    const participantNames = Array.isArray(data?.participantNames) ? data.participantNames : [];
    const currentDate = adventCalendarData?.date ? adventCalendarData.date.slice(-2).replace(/^0/, '') : '';
    const isToday = Number(currentDate) === day;
    const isDecember = String(adventCalendarData?.date || '').slice(5, 7) === '12';
    const openAt = data?.openAt ? new Date(data.openAt).getTime() : Number.POSITIVE_INFINITY;
    const closeAt = data?.closeAt ? new Date(data.closeAt).getTime() : 0;
    const registrationOpen = Date.now() >= openAt && Date.now() < closeAt;
    const canRegister = registrationOpen && !registered && !winner;
    const meta = winner
      ? `<div class="advent-calendar-winner" data-advent-meta>🏆 ${escapeHtml(winner.callsign)} · ${escapeHtml(winner.name)}</div>`
      : `<div class="advent-calendar-participants" data-advent-meta>${participantCount} înscris${participantCount === 1 ? '' : 'i'}</div>`;
    const timing = winner
      ? '<div class="advent-calendar-timing">Extragere 21:00 · finalizată</div>'
      : `<div class="advent-calendar-timing">${escapeHtml(adventCountdownForDay(calendarYear, day))}</div>`;
    const participantList = canViewParticipants
      ? `<div class="advent-calendar-roster">
          <button type="button" class="advent-calendar-roster-toggle" data-advent-participants aria-expanded="false" aria-controls="advent-participant-list-${day}">Vezi participanții (${participantCount})</button>
          <div class="advent-calendar-roster-list" id="advent-participant-list-${day}" data-advent-roster hidden>
            ${participantNames.length ? `<ul>${participantNames.map(participantName => `<li>${escapeHtml(participantName)}</li>`).join('')}</ul>` : '<p>Nu există participanți.</p>'}
          </div>
        </div>`
      : '';
    return `<article class="advent-calendar-card" data-advent-card="${day}">
      <div class="advent-calendar-day" aria-label="Ziua ${day}">${day}</div>
      <div class="advent-calendar-object" role="img" aria-label="${escapeHtml(name)}"><span aria-hidden="true">${icon}</span></div>
      ${meta}
      ${timing}
      ${participantList}
      <button type="button" class="advent-calendar-register" data-advent-day="${day}" ${canRegister ? '' : 'disabled'}>${registered ? 'Înscris' : winner ? 'Închis' : 'Înscriere'}</button>
    </article>`;
  }).join('');
  const testPanel = isLeadershipUser(currentUser) ? `
    <section class="advent-test-panel">
      <h3>Test mesaj extragere</h3>
      <p class="muted">Trimite mesajul test în chatul spitalului și va menționa rolul și membrul selectat.</p>
      <div class="advent-test-controls">
        <label>Ziua
          <select id="advent-test-day">${ADVENT_MEDICAL_ITEMS.map((_, index) => `<option value="${index + 1}">Ziua ${index + 1}</option>`).join('')}</select>
        </label>
        <label>Premiu fictiv (doar pentru test)
          <input id="advent-test-prize" type="text" maxlength="120" value="Premiu fictiv de test 🎁" autocomplete="off">
        </label>
        <label>Callsign câștigător
          <input id="advent-test-callsign" type="text" inputmode="numeric" placeholder="M-001" autocomplete="off">
        </label>
        <label>Nume membru
          <input id="advent-test-name" type="text" readonly placeholder="Se completează după callsign">
        </label>
        <button class="outline" id="advent-test-preview" type="button">Trimite mesaj test în chat</button>
      </div>
      <p id="advent-test-status" class="muted" role="status" aria-live="polite"></p>
      <pre id="advent-test-message" class="advent-test-message" hidden></pre>
    </section>` : '';
  return `<section class="panel advent-calendar-panel">
    <div class="panel-head advent-calendar-head">
      <div><p class="eyebrow">CALENDAR DE CRĂCIUN</p><h2>Advent Calendar</h2><p class="muted">1-24 decembrie · extragere la 21:00</p></div>
      <span class="advent-calendar-status" id="advent-calendar-status" role="status" aria-live="polite"></span>
    </div>
    <div class="advent-calendar-grid">${cards}</div>
    ${testPanel}
  </section>`;
}

function wireAdventCalendarEvents() {
  const status = document.querySelector('#advent-calendar-status');
  document.querySelectorAll('[data-advent-participants]').forEach(button => {
    button.addEventListener('click', () => {
      const list = button.closest('.advent-calendar-card')?.querySelector('.advent-calendar-roster-list');
      if (!list) return;
      const isExpanded = button.getAttribute('aria-expanded') === 'true';
      list.hidden = isExpanded;
      button.setAttribute('aria-expanded', String(!isExpanded));
      const day = Number(button.closest('[data-advent-card]')?.dataset.adventCard);
      const participantCount = adventCalendarData?.days?.find(item => item.day === day)?.participantCount || 0;
      button.textContent = isExpanded ? `Vezi participanții (${participantCount})` : 'Ascunde participanții';
    });
  });
  document.querySelectorAll('[data-advent-day]').forEach(button => {
    button.addEventListener('click', () => registerForAdventDay(Number(button.dataset.adventDay), status, button));
  });
  wireAdventPreviewEvents();
}

function wireAdventPreviewEvents() {
  const callsignInput = document.querySelector('#advent-test-callsign');
  const nameInput = document.querySelector('#advent-test-name');
  const prizeInput = document.querySelector('#advent-test-prize');
  const status = document.querySelector('#advent-test-status');
  const preview = document.querySelector('#advent-test-message');
  const button = document.querySelector('#advent-test-preview');
  if (!callsignInput || !nameInput || !prizeInput || !status || !preview || !button) return;
  let lookupTimer;
  const lookupMember = async () => {
    const callsign = callsignInput.value.trim();
    nameInput.value = '';
    preview.hidden = true;
    if (!callsign) { status.textContent = ''; return null; }
    const testPrize = prizeInput.value.trim();
    if (!testPrize) { status.textContent = 'Introdu premiul fictiv pentru test.'; return null; }
    status.textContent = 'Se caută membrul...';
    try {
      const response = await fetch('/api/access/advent-calendar', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requesterId: currentUser.discordId, action: 'preview-winner', callsign, day: Number(document.querySelector('#advent-test-day').value), testPrize })
      });
      const payload = await parseApiResponse(response);
      if (!response.ok) throw new Error(payload.error || 'Membrul nu a putut fi găsit.');
      nameInput.value = payload.winner.name;
      status.textContent = `Membru găsit: ${payload.winner.callsign} · ${payload.winner.name}`;
      return payload;
    } catch (error) {
      status.textContent = error.message || 'Membrul nu a putut fi găsit.';
      return null;
    }
  };
  callsignInput.addEventListener('input', () => {
    clearTimeout(lookupTimer);
    lookupTimer = setTimeout(lookupMember, 350);
  });
  button.addEventListener('click', async () => {
    clearTimeout(lookupTimer);
    const payload = await lookupMember();
    if (!payload) return;
    if (!window.confirm(`Trimiți mesajul test pentru ${payload.winner.callsign} · ${payload.winner.name}, cu premiul „${payload.prize}”, în chatul spitalului? Va fi menționat rolul Advent și membrul.`)) return;
    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = 'Se trimite testul...';
    try {
      const response = await fetch('/api/access/advent-calendar', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterId: currentUser.discordId,
          action: 'send-test',
          callsign: callsignInput.value.trim(),
          day: Number(document.querySelector('#advent-test-day').value),
          testPrize: prizeInput.value.trim()
        })
      });
      const result = await parseApiResponse(response);
      if (!response.ok) throw new Error(result.error || 'Mesajul test nu a putut fi trimis.');
      preview.textContent = result.preview;
      preview.hidden = false;
      status.textContent = 'Mesajul test a fost trimis în chatul spitalului.';
    } catch (error) {
      status.textContent = error.message || 'Previzualizarea nu a putut fi generată.';
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });
}

setInterval(() => {
  if (window.history.state?.view !== 'advent-calendar' || !adventCalendarData) return;
  document.querySelectorAll('[data-advent-day]').forEach(button => {
    const day = Number(button.dataset.adventDay);
    const card = button.closest('.advent-calendar-card');
    const timing = card?.querySelector('.advent-calendar-timing');
    const data = adventCalendarData.days?.find(item => item.day === day);
    const winner = data?.winner;
    const registered = Boolean(data?.registered);
    const openAt = data?.openAt ? new Date(data.openAt).getTime() : Number.POSITIVE_INFINITY;
    const closeAt = data?.closeAt ? new Date(data.closeAt).getTime() : 0;
    if (timing && !winner) {
      timing.textContent = adventCountdownForDay(adventCalendarData.year, day);
    }
    if (!winner && !registered && button.dataset.registering !== 'true') {
      button.disabled = !(Date.now() >= openAt && Date.now() < closeAt);
    }
  });
}, 1000);

function refreshAdventCalendarCards() {
  if (window.history.state?.view !== 'advent-calendar' || !adventCalendarData) return;
  document.querySelectorAll('[data-advent-card]').forEach(card => {
    const day = Number(card.dataset.adventCard);
    const data = adventCalendarData.days?.find(item => item.day === day);
    if (!data) return;
    const winner = data.winner;
    const participantCount = Number(data.participantCount) || 0;
    const meta = card.querySelector('[data-advent-meta]');
    if (meta) {
      meta.className = winner ? 'advent-calendar-winner' : 'advent-calendar-participants';
      meta.textContent = winner
        ? `🏆 ${winner.callsign || ''} · ${winner.name || ''}`
        : `${participantCount} înscris${participantCount === 1 ? '' : 'i'}`;
    }
    const timing = card.querySelector('.advent-calendar-timing');
    if (timing && winner) timing.textContent = 'Extragere 21:00 · finalizată';

    const registerButton = card.querySelector('[data-advent-day]');
    if (registerButton && registerButton.dataset.registering !== 'true') {
      registerButton.textContent = data.registered ? 'Înscris' : winner ? 'Închis' : 'Înscriere';
      const openAt = data.openAt ? new Date(data.openAt).getTime() : Number.POSITIVE_INFINITY;
      const closeAt = data.closeAt ? new Date(data.closeAt).getTime() : 0;
      registerButton.disabled = Boolean(data.registered || winner || Date.now() < openAt || Date.now() >= closeAt);
    }

    const names = Array.isArray(data.participantNames) ? data.participantNames : [];
    const roster = card.querySelector('[data-advent-roster]');
    if (roster) {
      roster.innerHTML = names.length
        ? `<ul>${names.map(name => `<li>${escapeHtml(name)}</li>`).join('')}</ul>`
        : '<p>Nu există participanți.</p>';
    }
    const rosterButton = card.querySelector('[data-advent-participants]');
    if (rosterButton) {
      const expanded = rosterButton.getAttribute('aria-expanded') === 'true';
      rosterButton.textContent = expanded ? 'Ascunde participanții' : `Vezi participanții (${participantCount})`;
    }
  });
}

setInterval(() => {
  if (window.history.state?.view !== 'advent-calendar'
    || document.visibilityState !== 'visible'
    || !hasLeadershipCallsign(currentUser)) return;
  loadAdventCalendar(true);
}, 5000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible'
    && window.history.state?.view === 'advent-calendar'
    && hasLeadershipCallsign(currentUser)) loadAdventCalendar(true);
});

async function loadAdventCalendar(liveOnly = false) {
  if (adventCalendarLoading) {
    adventCalendarRefreshQueued = true;
    adventCalendarQueuedLiveOnly = adventCalendarQueuedLiveOnly && liveOnly;
    return;
  }
  adventCalendarLoading = true;
  let reloadQueued = false;
  let reloadLiveOnly = false;
  try {
    const requestLiveOnly = liveOnly && Boolean(adventCalendarData);
    const liveQuery = requestLiveOnly ? '&view=participants' : '';
    const response = await fetch(`/api/access/advent-calendar?requesterId=${encodeURIComponent(currentUser.discordId)}${liveQuery}`, { credentials: 'same-origin', cache: 'no-store' });
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Advent Calendar nu a putut fi încărcat.');
    if (requestLiveOnly && adventCalendarData) {
      const currentDays = new Map((adventCalendarData.days || []).map(day => [day.day, day]));
      adventCalendarData.days = (payload.days || []).map(day => ({ ...currentDays.get(day.day), ...day }));
    } else {
      adventCalendarData = payload;
    }
    const status = document.querySelector('#advent-calendar-status');
    if (status?.dataset.loadError === 'true') {
      status.textContent = '';
      delete status.dataset.loadError;
    }
  } catch (error) {
    if (!adventCalendarData) adventCalendarData = { days: [] };
    const status = document.querySelector('#advent-calendar-status');
    if (status) {
      status.textContent = error.message || 'Advent Calendar nu este disponibil.';
      status.dataset.loadError = 'true';
    }
  } finally {
    adventCalendarLoading = false;
    reloadQueued = adventCalendarRefreshQueued;
    reloadLiveOnly = adventCalendarQueuedLiveOnly;
    adventCalendarRefreshQueued = false;
    adventCalendarQueuedLiveOnly = true;
  }
  if (window.history.state?.view === 'advent-calendar') {
    if (viewContent.querySelector('[data-advent-card]')) refreshAdventCalendarCards();
    else {
      viewContent.innerHTML = renderAdventCalendarView();
      wireAdventCalendarEvents();
    }
  }
  if (reloadQueued && window.history.state?.view === 'advent-calendar') setTimeout(() => loadAdventCalendar(reloadLiveOnly), 0);
}

async function registerForAdventDay(day, status, button) {
  if (!currentUser?.discordId || button?.dataset.registering === 'true') return;
  if (button) {
    button.dataset.registering = 'true';
    button.disabled = true;
    button.textContent = 'Se înscrie...';
  }
  if (status) status.textContent = 'Se înregistrează înscrierea...';
  try {
    const response = await fetch('/api/access/advent-calendar', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requesterId: currentUser.discordId, day })
    });
    const payload = await parseApiResponse(response);
    if (!response.ok) throw new Error(payload.error || 'Înscrierea nu a putut fi efectuată.');
    const dayData = adventCalendarData?.days?.find(item => item.day === day);
    if (dayData) {
      dayData.registered = true;
      dayData.participantCount = Number(payload.participantCount) || dayData.participantCount;
      if (Array.isArray(payload.participantNames)) dayData.participantNames = payload.participantNames;
    }
    refreshAdventCalendarCards();
    if (status) status.textContent = `Te-ai înscris la premiul din ziua ${day}.`;
    loadAdventCalendar(hasLeadershipCallsign(currentUser));
  } catch (error) {
    if (status) status.textContent = error.message || 'Înscrierea nu a putut fi efectuată.';
    loadAdventCalendar(hasLeadershipCallsign(currentUser));
  } finally {
    if (button) delete button.dataset.registering;
    refreshAdventCalendarCards();
  }
}

function renderView(view) {
  const overview = document.querySelector('#overview-view');
  const isOverview = view === 'overview';
  document.querySelector('#app')?.classList.toggle('activity-wide', view === 'activity');
  viewContent.hidden = isOverview;
  overview.hidden = !isOverview;
  viewContent.style.display = isOverview ? 'none' : 'block';
  overview.style.display = isOverview ? '' : 'none';
  if (isOverview) { renderProfileData(); return; }
  const title = labels[view] || 'Panel Medici';
  document.querySelector('#section-label').textContent = 'Panel Medici';
  if (view === 'members') { viewContent.innerHTML = renderMembersView(); wireMembersView(); loadMembersRoom({ force: true }); }
  else if (view === 'testers') { viewContent.innerHTML = renderTestersView(); wireTestersEvents(); }
  else if (view === 'statistics') { viewContent.innerHTML = renderStatisticsView(); renderDashboardData(); }
  else if (view === 'bonuses') { viewContent.innerHTML = renderBonusesView(); wireBonusesEvents(); }
  else if (view === 'advent-calendar') { viewContent.innerHTML = renderAdventCalendarView(); wireAdventCalendarEvents(); loadAdventCalendar(); }
  else if (view === 'attendance') { attendanceAllowedTypes = ['regular']; attendancePermissionsError = ''; attendanceRecordsLoaded = false; viewContent.innerHTML = renderAttendanceView(); wireAttendanceEvents(); loadAttendanceRecords(false); loadAttendancePermissions(); }
  else if (view === 'active-attendance') { activeAttendanceMessage = ''; viewContent.innerHTML = renderActiveAttendanceView(); wireActiveAttendanceEvents(); loadAttendanceRecords(true, { view: 'active', dateKey: activeAttendanceDate }); }
  else if (view === 'activity') { viewContent.innerHTML = renderActivityView(); loadActivityEntries(); }
  else if (view === 'certifica-trusa') viewContent.innerHTML = renderCertificaTrusaView();
  else if (view === 'guide') { viewContent.innerHTML = renderGuideView(); wireGuideContentEvents(); renderGuideSubmenu(); }
  else if (view === 'cooldowns') { viewContent.innerHTML = renderCooldownPaymentsView(); wireCooldownPaymentsEvents(); }
  else if (view === 'bugfix') { viewContent.innerHTML = renderBugFixView(); wireBugFixView(); }
  else { viewContent.innerHTML = renderSettingsView(title); wireSettingsEvents(); }
}
  const BONUS_ANCHOR_UTC = Date.UTC(2026, 8, 21);
  const BONUS_PERIOD_MS = 14 * 24 * 60 * 60 * 1000;
const BONUS_CATEGORIES = [
  { label: 'PILOT', tests: ['Test PILOT'] },
  { label: 'MOTO', tests: ['Test MOTO'] },
  { label: 'ADMITERE', tests: ['Test admitere', 'Test transfer'] },
  { label: 'ADEVERINȚE', tests: ['Adeverință medicală'] },
  { label: 'ALS', tests: ['Test ALS'] },
  { label: 'S.M.U.L.S.', tests: ['Test SMULS'] }
];
const BONUS_TEST_CATEGORY = new Map(BONUS_CATEGORIES.flatMap((category, index) => category.tests.map(test => [test, index])));
function bonusClipboardValues(rows) { return rows.map(row => row.counts.join('\t')).join('\n'); }
function bonusRowGroups(rows) {
  const groups = [];
  for (const row of rows) {
    const current = callsignNumber(row.callsign);
    const previousGroup = groups[groups.length - 1];
    const previous = previousGroup?.[previousGroup.length - 1];
    if (!previous || current !== callsignNumber(previous.callsign) + 1) groups.push([]);
    groups[groups.length - 1].push(row);
  }
  return groups;
}
async function copyBonusText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (clipboardError) {
    const input = document.createElement('textarea');
    input.value = text;
    document.body.append(input);
    input.select();
    const copied = document.execCommand('copy');
    input.remove();
    if (!copied) throw clipboardError;
  }
}
function updateBonusSelection() {
  const rows = [...document.querySelectorAll('#bonus-rows tr[data-bonus-row]')];
  const selected = rows.filter(row => row.querySelector('[data-bonus-select]')?.checked);
  const selectionToggle = document.querySelector('#bonus-select-all');
  const copySelected = document.querySelector('#bonus-copy-selected');
  if (selectionToggle) {
    selectionToggle.checked = rows.length > 0 && selected.length === rows.length;
    selectionToggle.indeterminate = selected.length > 0 && selected.length < rows.length;
  }
  if (copySelected) {
    copySelected.disabled = selected.length === 0;
    copySelected.textContent = `Copiază selectați (${selected.length})`;
  }
}
  function departmentCalendarDate(date) {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day));
  }
  function latestCompleteBonusPeriodIndex(now = new Date()) {
    const today = departmentCalendarDate(now);
    const currentIndex = Math.floor((today - BONUS_ANCHOR_UTC) / BONUS_PERIOD_MS);
    const currentStart = BONUS_ANCHOR_UTC + currentIndex * BONUS_PERIOD_MS;
    return today < currentStart + BONUS_PERIOD_MS ? currentIndex - 1 : currentIndex;
  }
function activeBonusPeriodIndex(now = new Date()) {
  return Math.floor((departmentCalendarDate(now) - BONUS_ANCHOR_UTC) / BONUS_PERIOD_MS);
}
  function bonusPeriodFor(index) {
    const start = BONUS_ANCHOR_UTC + index * BONUS_PERIOD_MS;
    const end = start + BONUS_PERIOD_MS - 24 * 60 * 60 * 1000;
    return { index, from: new Date(start).toISOString().slice(0, 10), to: new Date(end).toISOString().slice(0, 10) };
  }
  function bonusPeriodLabel(period) {
    const format = value => new Date(`${value}T12:00:00Z`).toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest', day: '2-digit', month: '2-digit' });
    return `${format(period.from)}–${format(period.to)}`;
  }
  function renderBonusesView() {
    if (selectedBonusPeriodIndex === null) selectedBonusPeriodIndex = activeBonusPeriodIndex();
    const period = bonusPeriodFor(selectedBonusPeriodIndex);
    const activePeriod = bonusPeriodFor(activeBonusPeriodIndex());
    return `<section class="panel bonus-panel"><div class="panel-head"><div><p class="eyebrow">ACTIVITATE TESTERI</p><h2>Bonusuri</h2></div></div><p class="bonus-active-period"><strong>Perioada activă:</strong> ${bonusPeriodLabel(activePeriod)}</p><div class="bonus-period-controls"><button class="outline" type="button" data-bonus-shift="-1" aria-label="Perioada anterioară">←</button><strong>Perioada afișată: ${bonusPeriodLabel(period)}</strong><button class="outline" type="button" data-bonus-shift="1" aria-label="Perioada următoare" ${selectedBonusPeriodIndex >= activePeriod.index ? 'disabled' : ''}>→</button></div><p class="bonus-period-status muted" id="bonus-period-status" role="status" aria-live="polite">Se încarcă testele...</p><div class="bonus-copy-controls"><label><input id="bonus-select-all" type="checkbox" aria-label="Selectează toți testerii cu teste"> Selectează toți</label><button class="primary" id="bonus-copy-selected" type="button" disabled>Copiază selectați (0)</button><span class="muted">Bifează testerii pentru a copia bonusurile în ordine numerică.</span></div><div class="bonus-copy-groups" id="bonus-copy-groups" aria-label="Copiere pe blocuri consecutive"></div><div class="bonus-table-wrap"><table class="bonus-table"><thead><tr><th></th><th>CALLSIGN</th><th>MEDIC</th>${BONUS_CATEGORIES.map(category => `<th>${category.label}</th>`).join('')}<th></th></tr></thead><tbody id="bonus-rows"><tr><td colspan="10">Se încarcă...</td></tr></tbody></table></div><img class="test-corner-logo bonus-corner-logo" src="/assets/bonusuri.png" alt="Sigla Bonusuri" aria-hidden="true"></section>`;
  }
  async function loadBonusEntries(period) {
    const status = document.querySelector('#bonus-period-status');
    const body = document.querySelector('#bonus-rows');
    try {
      const query = new URLSearchParams({ requesterId: currentUser.discordId, view: 'bonuses', from: period.from, to: period.to });
      const response = await fetch(`/api/access/test-results?${query}`);
      const payload = await parseApiResponse(response);
      if (!response.ok) throw new Error(payload.error || 'Bonusurile nu au putut fi încărcate.');
      const rowsByCallsign = new Map();
      for (const entry of payload.entries || []) {
        const callsign = bonusTesterCallsign(entry.callsign);
        const category = BONUS_TEST_CATEGORY.get(entry.testName);
        if (!callsign || category === undefined) continue;
        const key = callsign;
        const row = rowsByCallsign.get(key) || { callsign: key, name: entry.testerName || '—', counts: Array(BONUS_CATEGORIES.length).fill(0) };
        row.counts[category] += 1;
        rowsByCallsign.set(key, row);
      }
      const rows = [...rowsByCallsign.values()].sort((left, right) => callsignNumber(left.callsign) - callsignNumber(right.callsign));
      const groups = bonusRowGroups(rows);
      const groupByCallsign = new Map(groups.flatMap((group, index) => group.map(row => [row.callsign, index])));
      const groupControls = document.querySelector('#bonus-copy-groups');
      if (groupControls) groupControls.innerHTML = groups.length > 1
        ? groups.map((group, index) => `<button class="outline bonus-group-copy" type="button" data-bonus-group-copy="${index}">Copiază ${escapeHtml(group[0].callsign)}–${escapeHtml(group[group.length - 1].callsign)} (${group.length})</button>`).join('')
        : '';
      if (body) body.innerHTML = rows.length
        ? rows.map(row => `<tr data-bonus-row data-bonus-group="${groupByCallsign.get(row.callsign)}"><td><input type="checkbox" data-bonus-select aria-label="Selectează ${escapeHtml(row.callsign)}"></td><td>${escapeHtml(row.callsign)}</td><td>${escapeHtml(row.name)}</td>${row.counts.map(count => `<td data-bonus-count>${count}</td>`).join('')}<td><button class="outline bonus-row-copy" type="button" data-bonus-copy title="Copiază doar valorile pentru rândul ${escapeHtml(row.callsign)}">Copiază</button></td></tr>`).join('')
        : '<tr><td colspan="10">Nu sunt teste în această perioadă.</td></tr>';
      if (status) status.textContent = `${rows.length} persoane cu teste în perioada ${bonusPeriodLabel(period)}.`;
      updateBonusSelection();
    } catch (error) {
      if (status) status.textContent = error.message;
    }
  }
  function wireBonusesEvents() {
    const period = bonusPeriodFor(selectedBonusPeriodIndex ?? activeBonusPeriodIndex());
    loadBonusEntries(period);
    document.querySelectorAll('[data-bonus-shift]').forEach(button => button.addEventListener('click', () => {
      selectedBonusPeriodIndex += Number(button.dataset.bonusShift);
      navigateTo('bonuses', { push: false });
    }));
    document.querySelector('#bonus-select-all')?.addEventListener('change', event => {
      document.querySelectorAll('#bonus-rows [data-bonus-select]').forEach(input => { input.checked = event.currentTarget.checked; });
      updateBonusSelection();
    });
    document.querySelector('#bonus-rows')?.addEventListener('change', event => {
      if (event.target.matches('[data-bonus-select]')) updateBonusSelection();
    });
    document.querySelector('#bonus-copy-selected')?.addEventListener('click', async () => {
      const selected = [...document.querySelectorAll('#bonus-rows tr[data-bonus-row]')]
        .filter(row => row.querySelector('[data-bonus-select]')?.checked);
      if (!selected.length) return;
      const values = bonusClipboardValues(selected.map(row => ({
        counts: [...row.querySelectorAll('[data-bonus-count]')].map(cell => cell.textContent.trim())
      })));
      const status = document.querySelector('#bonus-period-status');
      try {
        await copyBonusText(values);
        status.textContent = `Bonusurile pentru ${selected.length} testeri au fost copiate în ordine numerică.`;
      } catch (error) {
        status.textContent = `Copierea a eșuat: ${error.message || 'clipboard indisponibil'}.`;
      }
    });
    document.querySelector('#bonus-copy-groups')?.addEventListener('click', async event => {
      const button = event.target.closest('[data-bonus-group-copy]');
      if (!button) return;
      const groupRows = [...document.querySelectorAll(`#bonus-rows tr[data-bonus-group="${button.dataset.bonusGroupCopy}"]`)];
      const values = bonusClipboardValues(groupRows.map(row => ({
        counts: [...row.querySelectorAll('[data-bonus-count]')].map(cell => cell.textContent.trim())
      })));
      const status = document.querySelector('#bonus-period-status');
      try {
        await copyBonusText(values);
        status.textContent = `Bonusurile pentru ${groupRows.length} testeri (${button.textContent.replace(/^Copiază\s*/, '')}) au fost copiate.`;
      } catch (error) {
        status.textContent = `Copierea a eșuat: ${error.message || 'clipboard indisponibil'}.`;
      }
    });
    document.querySelector('#bonus-rows')?.addEventListener('click', async event => {
      const button = event.target.closest('[data-bonus-copy]');
      if (!button) return;
      const values = [...button.closest('tr').querySelectorAll('[data-bonus-count]')].map(cell => cell.textContent.trim()).join('\t');
      const status = document.querySelector('#bonus-period-status');
      try {
        await copyBonusText(values);
        status.textContent = `Valorile pentru ${button.closest('tr').cells[1].textContent} au fost copiate.`;
      } catch (error) {
        status.textContent = `Copierea a eșuat: ${error.message || 'clipboard indisponibil'}.`;
      }
    });
  }
function renderCooldownPaymentsView() {
  const draft = readStored(cooldownDraftStorageKey(currentUser), {}) || {};
  const testOptions = Object.entries(COOLDOWN_PAYMENT_LABELS)
    .map(([value, label]) => `<option value="${value}" ${draft.test === value ? 'selected' : ''}>${label} — ${new Intl.NumberFormat('ro-RO').format(COOLDOWN_PAYMENT_RATES[value])}$/zi</option>`)
    .join('');
  return `<section class="panel cooldown-payment-panel"><div class="panel-head cooldown-payment-heading"><div class="cooldown-payment-heading-icon" aria-hidden="true"><svg viewBox="0 0 48 48" focusable="false"><path d="M17 8h17a3 3 0 0 1 3 3v23a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3Z"/><path d="M14 14H11a3 3 0 0 0-3 3v22a3 3 0 0 0 3 3h17a3 3 0 0 0 3-3v-2M20 16h11M20 22h14M20 28h10"/><path class="cooldown-payment-pulse" d="M5 28h7l3-6 5 12 4-8h5"/></svg></div><div><p class="eyebrow">MODEL DE COPIAT</p><h2>Cooldown-uri</h2><p class="muted">Completează callsign-ul persoanei care plătește. Datele se preiau din director, iar testerul aplică manual cooldown-ul.</p></div></div><div class="cooldown-payment-grid"><label><span class="cooldown-field-label"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2.5h7l4 4v11H5zM12 2.5v4h4M8 10h5M8 13h5"/></svg>Callsign plătitor</span><span class="cooldown-callsign-input"><span aria-hidden="true">M-</span><input id="cooldown-payer-callsign" type="text" value="" placeholder="507" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Numărul callsign-ului plătitor, prefixul M este adăugat automat"></span></label><label><span class="cooldown-field-label"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 2.5h4l.6 2.1 1.8 1 2-.7 2 3.5-1.5 1.6v2l1.5 1.6-2 3.5-2-.7-1.8 1-.6 2.1H8l-.6-2.1-1.8-1-2 .7-2-3.5L3 12v-2L1.6 8.4l2-3.5 2 .7 1.8-1z"/><circle cx="10" cy="11" r="2.5"/></svg>Calificare</span><select id="cooldown-payment-test"><option value="">Alege testul</option>${testOptions}</select></label><label><span class="cooldown-field-label"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 2 5 18M15 2l-2 16M2 7h16M1 13h16"/></svg>Număr zile</span><input id="cooldown-payment-days" type="number" min="1" max="5" step="1" inputmode="numeric" value="${escapeHtml(draft.days || '')}" placeholder="3"></label></div><p class="cooldown-payer-status muted" id="cooldown-payer-status" role="status" aria-live="polite">Introdu numărul callsign-ului. Prefixul M- este adăugat automat.</p><dl class="cooldown-payer-details" id="cooldown-payer-details" hidden><div><dt>NUME</dt><dd id="cooldown-payer-name">—</dd></div><div><dt>GRAD</dt><dd id="cooldown-payer-rank">—</dd></div><div><dt>DISCORD ID</dt><dd id="cooldown-payer-discord">—</dd></div><div><dt>PREȚ / ZI</dt><dd id="cooldown-payment-rate">—</dd></div><div><dt>TOTAL</dt><dd id="cooldown-payment-total">—</dd></div></dl><label class="cooldown-payment-model-label"><span class="cooldown-field-label"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 2.5h9l3 3v12H4zM13 2.5v3h3M7 9h6M7 12h6M7 15h4"/></svg>Model pentru Discord</span><textarea id="cooldown-payment-model" rows="6" readonly placeholder="Modelul complet va apărea aici după ce alegi callsign-ul, testul și numărul de zile."></textarea></label><div class="cooldown-payment-actions"><button class="primary" id="cooldown-payment-copy" type="button" disabled><span aria-hidden="true">▣</span>Copiază modelul</button><button class="outline site-guide-frame cooldown-reset-button" id="cooldown-payment-reset" type="button"><span aria-hidden="true">↻</span>Resetează formularul</button><span class="muted" id="cooldown-payment-copy-status" role="status" aria-live="polite"></span></div><p class="cooldown-payment-note"><span aria-hidden="true">ⓘ</span>Acest formular doar calculează și generează textul. Nu modifică evidența cooldownurilor și nu trimite mesaje.</p></section>`;
}

function wireCooldownPaymentsEvents() {
  const callsignInput = document.querySelector('#cooldown-payer-callsign');
  const testSelect = document.querySelector('#cooldown-payment-test');
  const daysInput = document.querySelector('#cooldown-payment-days');
  const payerStatus = document.querySelector('#cooldown-payer-status');
  const copyStatus = document.querySelector('#cooldown-payment-copy-status');
  const model = document.querySelector('#cooldown-payment-model');
  const copyButton = document.querySelector('#cooldown-payment-copy');
  const resetButton = document.querySelector('#cooldown-payment-reset');
  if (!callsignInput || !testSelect || !daysInput || !payerStatus || !copyStatus || !model || !copyButton || !resetButton) return;

  const update = () => {
    callsignInput.value = callsignInput.value.replace(/\D/g, '');
    const enteredCallsign = callsignInput.value.trim();
    const payer = cooldownPaymentPayerForCallsign(enteredCallsign, directoryMembers);
    const indexedPayer = cooldownPaymentPayerForCallsign(enteredCallsign, cooldownPayerMembers);
    const test = testSelect.value;
    const days = daysInput.value;
    saveCooldownDraft(test, days);
    const maxDays = cooldownPaymentMaxDays(test);
    daysInput.max = String(maxDays || 5);
    const rate = COOLDOWN_PAYMENT_RATES[test];
    const amount = cooldownPaymentAmount(test, days);
    const details = document.querySelector('#cooldown-payer-details');
    const selectedPayer = indexedPayer || payer;
    document.querySelector('#cooldown-payer-name').textContent = selectedPayer?.name || '—';
    document.querySelector('#cooldown-payer-rank').textContent = selectedPayer?.rank || '—';
    document.querySelector('#cooldown-payer-discord').textContent = selectedPayer?.discordId || '—';
    document.querySelector('#cooldown-payment-rate').textContent = rate ? `${new Intl.NumberFormat('ro-RO').format(rate)}$/zi` : '—';
    document.querySelector('#cooldown-payment-total').textContent = amount ? `${new Intl.NumberFormat('ro-RO').format(amount)}$` : '—';

    if (!enteredCallsign) payerStatus.textContent = 'Introdu numărul callsign-ului. Prefixul M- este adăugat automat.';
    else if (!indexedPayer && !payer && !cooldownPayersLoaded) payerStatus.textContent = 'Se caută membrul în director…';
    else if (!indexedPayer && !payer) payerStatus.textContent = 'Nu am găsit în director un membru cu acest callsign și Discord ID valid.';
    else payerStatus.textContent = 'Membru găsit. Verifică datele completate automat.';
    if (test && Number(days) > maxDays) {
      payerStatus.textContent = `Pentru ${COOLDOWN_PAYMENT_LABELS[test]} se pot plăti maximum ${maxDays} zile.`;
    }
    details.hidden = !selectedPayer;

    model.value = cooldownPaymentMessage(selectedPayer, test, days);
    copyButton.disabled = !model.value;
    if (copyStatus) copyStatus.textContent = '';
  };
  callsignInput.addEventListener('input', update);
  testSelect.addEventListener('change', update);
  daysInput.addEventListener('input', update);
  resetButton.addEventListener('click', () => {
    callsignInput.value = '';
    testSelect.value = '';
    daysInput.value = '';
    clearCooldownDraft();
    update();
  });
  update();
  loadCooldownPayers().then(update).catch(error => {
    payerStatus.textContent = error.message;
  });
  copyButton.addEventListener('click', async () => {
    if (!model.value) return;
    try {
      await navigator.clipboard.writeText(model.value);
      copyStatus.textContent = 'Modelul a fost copiat. Îl poți lipi manual în canalul Discord.';
    } catch (error) {
      let copied = false;
      let fallback;
      try {
        fallback = document.createElement('textarea');
        fallback.value = model.value;
        fallback.setAttribute('readonly', '');
        fallback.style.position = 'fixed';
        fallback.style.opacity = '0';
        document.body.append(fallback);
        fallback.select();
        copied = document.execCommand('copy');
      } catch (fallbackError) {
        console.error('Cooldown model clipboard fallback failed:', fallbackError);
      } finally {
        fallback?.remove();
      }
      if (!copied) {
        copyStatus.textContent = 'Copierea automată nu a reușit. Selectează și copiază modelul manual.';
        console.error('Cooldown model clipboard copy failed:', error);
        return;
      }
      copyStatus.textContent = 'Modelul a fost copiat. Îl poți lipi manual în canalul Discord.';
    }
  });
}

function testNameFromHash(hash) {
  const match = String(hash || '').match(/^#test-(.+)$/);
  if (!match) return '';
  try { return decodeURIComponent(match[1]); }
  catch { return ''; }
}
function openTest(testName, { push = true, previousView: requestedPreviousView } = {}) {
  if (!catalog.includes(testName)) return;
  navigationRevision += 1;
  // A route change must never leave stage/view state from the previous test behind.
  document.body.classList.remove('smuls-stage-active', 'als-stage-active', 'moto-stage-active', 'pilot-stage-active', 'parachutism-stage-active');
  const savedScrollPosition = window.scrollY;
  const isSameTestRoute = window.history.state?.view === 'test' && window.history.state?.testName === testName;
  document.body.classList.toggle('smuls-background-mode', testName === 'Test SMULS');
  document.body.classList.toggle('als-background-mode', testName === 'Test ALS');
  document.body.classList.toggle('admission-background-mode', testName === 'Test admitere');
  document.body.classList.toggle('transfer-background-mode', testName === 'Test transfer');
  document.body.classList.toggle('moto-background-mode', testName === 'Test MOTO');
  document.body.classList.toggle('pilot-background-mode', testName === 'Test PILOT');
  document.body.classList.toggle('adeverinta-background-mode', testName === 'Adeverință medicală');
  document.body.classList.toggle('parasutism-background-mode', testName === 'Test parașutiști');
  const definition = testDefinitions[testName] || { description: 'Test disponibil.', questions: [] };
  const questions = Array.isArray(definition.questions) ? definition.questions : [];
  const currentView = window.history.state?.view;
  const previousView = requestedPreviousView || (currentView === 'test' ? window.history.state.previousView : labels[currentView] ? currentView : document.querySelector('.nav-item.active')?.dataset.view || 'overview');
  const routeState = { view: 'test', testName, previousView };
  const route = `#test-${encodeURIComponent(testName)}`;
  if (push && currentView !== 'test') window.history.pushState(routeState, '', route);
  else window.history.replaceState(routeState, '', route);
  saveActiveRoute(routeState);
  document.querySelector('#overview-view').hidden = true;
  document.querySelector('#overview-view').style.display = 'none';
  viewContent.hidden = false;
  viewContent.style.display = 'block';
  renderAvailableTestsSubmenu();
  document.querySelector('#section-label').textContent = 'Panel Medici';
  document.querySelector('#page-label').textContent = displayTestName(testName);
  document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.id === 'available-tests-toggle'));
  document.querySelectorAll('[data-available-test]').forEach(item => item.classList.toggle('active', item.dataset.availableTest === testName));
  document.querySelector('.sidebar').classList.remove('open');
  viewContent.innerHTML = buildTestMarkup(testName, definition, questions);
  const panel = viewContent.querySelector('.view-panel');
  if (panel) {
    panel.dataset.testRoute = testName;
    panel.dataset.testInstance = String((Number(panel.dataset.testInstance) || 0) + 1);
  }
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  panel?.addEventListener('input', () => saveTestProgress(testName));
  panel?.addEventListener('change', () => saveTestProgress(testName));
  wireTestAccessEvents();
  wireTestEvents(testName, definition);
  // Preserve the old position only for same-route refreshes; switching tests starts cleanly.
  if (isSameTestRoute && !push) window.scrollTo({ top: savedScrollPosition, left: 0, behavior: 'instant' });
}
function admissionChecklistHtml() {
  return `<section class="admission-checklist site-guide-frame" aria-labelledby="admission-checklist-title"><h3 id="admission-checklist-title">Verificări înainte de proba teoretică</h3>${admissionRequirements.map((requirement, index) => `<label class="admission-check-row"><span>${escapeHtml(requirement)}</span><span class="admission-check-control"><input type="checkbox" data-admission-check="${index}" aria-label="${escapeHtml(requirement)}"><span class="admission-check-error" aria-hidden="true">!</span></span></label>`).join('')}</section>`;
}
function admissionChecksComplete(checks) { return checks.length === admissionRequirements.length && checks.every(Boolean); }
function motoChecklistHtml() {
  return `<section class="admission-checklist moto-checklist site-guide-frame" aria-labelledby="moto-checklist-title"><h3 id="moto-checklist-title">Verificări înainte de test</h3>${motoRequirements.map((requirement, index) => `<label class="admission-check-row"><span>${escapeHtml(requirement)}</span><span class="admission-check-control"><input type="checkbox" data-moto-check="${index}" aria-label="${escapeHtml(requirement)}"><span class="admission-check-error" aria-hidden="true">!</span></span></label>`).join('')}</section>`;
}
function pilotLicenseChecklistHtml() {
  return '<section class="admission-checklist pilot-license-checklist site-guide-frame" aria-labelledby="pilot-license-title"><h3 id="pilot-license-title">Criterii pentru proba teoretică</h3><label class="admission-check-row"><span>Licență Pilot</span><span class="admission-check-control"><input type="checkbox" data-pilot-license-check aria-label="Licență Pilot"><span class="admission-check-error" aria-hidden="true">!</span></span></label></section>';
}
function motoCandidateBriefingHtml(briefing = {}) {
  const points = (briefing.points || []).map(point => `<li>${escapeHtml(point)}</li>`).join('');
  return `<section class="moto-candidate-briefing"><h3>Candidatului i se vor aduce la cunoștință următoarele:</h3><ul>${points}</ul><h4>Atenție</h4><p>${escapeHtml(briefing.warning || '')}</p><p>${escapeHtml(briefing.route || '')}</p></section>`;
}
function parachutismChecklistHtml(criteria = []) {
  return `<section class="admission-checklist parachutism-checklist site-guide-frame" aria-labelledby="parachutism-checklist-title"><h3 id="parachutism-checklist-title">Criterii pentru proba teoretică</h3>${criteria.map((criterion, index) => `<label class="admission-check-row"><span>${escapeHtml(criterion)}</span><span class="admission-check-control"><input type="checkbox" data-parachutism-check="${index}" aria-label="${escapeHtml(criterion)}"><span class="admission-check-error" aria-hidden="true">!</span></span></label>`).join('')}</section>`;
}
function parachutismInformationHtml(definition = {}) {
  const candidatePoints = (definition.candidateInformation || []).map(point => `<li>${escapeHtml(point)}</li>`).join('');
  const testerPoints = (definition.testerInformation || []).map(point => `<li>${escapeHtml(point)}</li>`).join('');
  return `<div class="parachutism-information-grid"><section class="parachutism-information-card"><h3>Candidatului i se va aduce la cunoștință:</h3><ul>${candidatePoints}</ul></section><section class="parachutism-information-card"><h3>Informații pentru tester:</h3><ul>${testerPoints}</ul></section></div>`;
}
function motoChecksComplete(checks) { return checks.length === motoRequirements.length && checks.every(Boolean); }
function smulsChecklistHtml() {
  const requirements = ['Verificare test teoretic', 'Licență Navală', 'Permis Categoria B', 'Mașina Stalker full tunată'];
  return `<section class="admission-checklist smuls-checklist site-guide-frame" aria-labelledby="smuls-checklist-title"><h3 id="smuls-checklist-title">Verificări înainte de test</h3>${requirements.map((requirement, index) => `<label class="admission-check-row"><span>${escapeHtml(requirement)}</span><span class="admission-check-control"><input type="checkbox" data-smuls-check="${index}" aria-label="${escapeHtml(requirement)}"><span class="admission-check-error" aria-hidden="true">!</span></span></label>`).join('')}</section>`;
}
function smulsChecksComplete(checks) { return checks.length === 4 && checks.every(Boolean); }
function alsChecklistHtml() {
  return `<section class="admission-checklist als-checklist site-guide-frame" aria-labelledby="als-checklist-title"><h3 id="als-checklist-title">Verificări înainte de test</h3>${alsRequirements.map((requirement, index) => `<label class="admission-check-row"><span>${escapeHtml(requirement)}</span><span class="admission-check-control"><input type="checkbox" data-als-check="${index}" aria-label="${escapeHtml(requirement)}"><span class="admission-check-error" aria-hidden="true">!</span></span></label>`).join('')}</section>`;
}
function alsChecksComplete(checks) { return checks.length === alsRequirements.length && checks.every(Boolean); }
function alsCaseListHtml(cases) {
  const caseDetails = (cases || []).map((item, index) => `<details class="als-case"${index === 0 ? ' open' : ''}><summary>${escapeHtml(item.title || `Cazul ${index + 1}`)}</summary><div class="als-case-content"><p>${escapeHtml(item.description || '')}</p><p class="als-case-count">${Number(item.minimumMe) || 0} /me-uri</p><h4>/me-uri orientative</h4><ol>${(item.steps || []).map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ol></div></details>`).join('');
  return `<section class="als-case-stage"><h3>PROBA ALS: Folosirea tărgii + cazurile de urgență</h3><p class="als-stretcher-note">După ce ajungeți la destinație, îl puneți să folosească targa complet (să deschidă ușile din spate, să scoată targa, să blocheze rotile, să pună targa în ambulanță). Neștiind să folosească targa se va considera greșeală.</p><h3>PROBA ALS: Cazuri de intervenție</h3><div class="als-case-list">${caseDetails}</div><div class="evaluation-stage-actions"><button type="button" class="primary evaluation-verdict evaluation-verdict-admitted" data-als-result="Admis">Admis ALS</button><button type="button" class="primary evaluation-verdict evaluation-verdict-rejected" data-als-result="Respins">Respins ALS</button></div></section>`;
}
function smulsCaseListHtml(cases, images = []) {
  const caseDetails = (cases || []).map(item => `<details class="smuls-case"><summary>${escapeHtml(item.title)}</summary><div class="smuls-case-content"><ol>${(item.steps || []).map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ol></div></details>`).join('');
  const imageSlots = `<aside class="smuls-descarceration-images" aria-label="Imagini de descarcerare">${Array.from({ length: 2 }, (_, index) => {
    const image = images[index];
    const content = image?.url ? `<img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.label || `Imagine ${index + 1}`)}">` : `Imagine ${index + 1}`;
    return `<div class="smuls-case-image-slot" role="img" aria-label="${escapeHtml(image?.label || `Imagine ${index + 1}`)}">${content}</div>`;
  }).join('')}</aside>`;
  return `<section class="smuls-descarceration-stage"><h3>PROBA 1: Descarcerare</h3><div class="smuls-descarceration-layout"><div class="smuls-descarceration-copy"><div class="smuls-case-list">${caseDetails}</div><div class="evaluation-stage-actions"><button type="button" class="primary evaluation-verdict evaluation-verdict-admitted" data-smuls-descarceration-result="Admis">Admis Descarcerare</button><button type="button" class="primary evaluation-verdict evaluation-verdict-rejected" data-smuls-descarceration-result="Respins">Respins Descarcerare</button></div></div>${imageSlots}</div></section>`;
}
function isTestFailed(wrong, maxWrong) { return wrong > maxWrong; }
function canUseAdmittedVerdict(wrong, maxWrong) { return !isTestFailed(wrong, maxWrong); }
function startVerdictButtonCooldown(button, canAdmit, schedule = globalThis.setTimeout) {
  if (button.dataset.verdictCooldown === 'active') return false;
  const wasDisabled = button.disabled;
  button.dataset.verdictCooldown = 'active';
  button.disabled = true;
  schedule(() => {
    delete button.dataset.verdictCooldown;
    if (!button.isConnected) return;
    button.disabled = wasDisabled || button.dataset.verdictLocked === 'true'
      || (button.classList.contains('evaluation-verdict-admitted') && !canAdmit());
  }, 15_000);
  return true;
}
function maxWrongForTest(testName, maxWrong) { return testName === 'Test admitere' ? 3 : testName === 'Test PILOT' ? 1 : Number(maxWrong ?? Infinity); }
function questionItemHtml(question, index, allowWrong = true) {
  const answerText = question.answer || 'Verifică ghidul.';
  const wrongCheck = allowWrong ? `<label class="answer-check"><input type="checkbox" data-wrong="${index}"> Răspuns greșit</label>` : '';
  const answer = `<details class="correct-answer"><summary class="correct-answer-toggle"><span>Vezi răspunsul</span></summary><div class="correct-answer-body"><span>${answerText}</span>${wrongCheck}</div></details>`;
  return `<fieldset><p class="question-prompt">${index + 1}. ${question.text}</p>${answer}</fieldset>`;
}
function evaluationStageHtml(stage, verdictLabels) {
  const paragraphs = (stage.paragraphs || []).map(text => `<p>${escapeHtml(text)}</p>`).join('');
  const conditions = stage.conditions?.length ? `<h4>Condiții</h4><ul>${stage.conditions.map(condition => `<li>${escapeHtml(condition)}</li>`).join('')}</ul>` : '';
  const buttons = verdictLabels.map(label => `<button type="button" class="primary evaluation-verdict evaluation-verdict-${label.result === 'Admis' ? 'admitted' : 'rejected'}" data-evaluation-result="${label.result}">${escapeHtml(label.text)}</button>`).join('');
  const imageCount = Number(stage.imageSlots) || 0;
  const imageSlots = imageCount > 0 ? `<aside class="evaluation-stage-images" aria-label="Imagini de referință" style="--image-slot-count:${imageCount}">${Array.from({ length: imageCount }, (_, index) => {
    const image = stage.images?.[index];
    const content = image?.url ? `<img src="${escapeHtml(image.url)}" alt="">` : `<span>Imagine ${index + 1}</span>`;
    return `<div class="evaluation-stage-image-slot" role="img" aria-label="${escapeHtml(image?.label || `Imagine de referință ${index + 1}`)}">${content}</div>`;
  }).join('')}</aside>` : '';
  return `<section class="evaluation-stage-card${imageSlots ? ' has-image-slots' : ''}"><div class="evaluation-stage-copy"><h3>${escapeHtml(stage.title)}</h3>${paragraphs}${conditions}<div class="evaluation-stage-actions">${buttons}</div></div>${imageSlots}</section>`;
}
function parseIdentityCardText(text) {
  const rawText = String(text || '');
  const lines = rawText.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const fieldMarker = /\b(?:Nume|Nom|Last|name|Prenume|Prenom|Pren\w*|First|CNP|SERIE?|ID|Nationality|Sex|Birth)\b/i;
  const cleanNameValue = value => {
    const words = (String(value || '').match(/[\p{L}][\p{L}'’\-]*/gu) || []).filter(word => !fieldMarker.test(word));
    const cleanedWords = words.filter(word => !/^(?:sec|rc|in|f[aă]r[aă]|anna)$/i.test(word));
    const meaningfulWords = cleanedWords.filter(word => word.length > 2);
    if (meaningfulWords.length) return meaningfulWords.join(' ');
    return cleanedWords.length === 1 ? cleanedWords[0] : '';
  };
  const isNameValue = value => {
    if (/(?:Pren\w{3,}|Fir[1lI3]t)/i.test(String(value || ''))) return false;
    const candidate = cleanNameValue(value);
    return Boolean(candidate && !fieldMarker.test(candidate) && /^[\p{L}][\p{L}'’ -]{0,79}$/u.test(candidate) && candidate.split(/\s+/).length <= 5);
  };
  const labelPrefix = '^\\s*(?:[iIl|]*\\s*)?';
  // Romanian ID cards print "Nume/Nom/Last name"; the Los Santos style card
  // prints "Name/Nom/Last name", so bare "Name" must be a last-name alias too.
  const lastNameAliases = '(?:Nume|Nom|Last\\s*name|Name)';
  // Tesseract mangles the "First name" label on the hologram-overlapped row of the
  // staff card ("First name" -> "Firs anime", "F1rst name", "Firs anune"), so the
  // token missed the first-name label and the parser returned the LABEL itself as
  // the name ("Grebla Firs anime"). The mangled TAIL is required so that a real
  // surname such as "Firs" is never mistaken for a label.
  const ocrFirstNameLabel = 'F[il1I][rs5t]{1,3}\\s+(?:name|anime|anune|amne|nane|mane|nme|amme|em|ene)';
  const firstNameAliases = '(?:Prenume|Prenom|First\\s*name|' + ocrFirstNameLabel + ')';
  const lastNamePattern = new RegExp(`${labelPrefix}${lastNameAliases}(?:\\s*[\\/|]\\s*${lastNameAliases})*\\b`, 'i');
  const firstNamePattern = new RegExp(`(?:^|[\\s/|])(?:[iIl|]*\\s*)?${firstNameAliases}(?:\\s*[\\/|]\\s*${firstNameAliases})*\\b`, 'i');
  const fuzzyFirstNamePattern = /^\s*(?:[iIl|]*\s*)?Pren\w{3,}(?:\s+[a-z]{2,8})?\b/i;
  const anyLabelAtStart = new RegExp(`${labelPrefix}(?:Nume|Nom|Last\\s*name|Name|Prenume|Prenom|First\\s*name|CNP|SERIE?|ID|Nationality|Sex|Birth)\\b`, 'i');
  const extractName = (labelPattern, stripPattern, stopPattern, fuzzyPattern = null) => {
    let index = lines.findIndex(line => labelPattern.test(line));
    let fuzzyMatch = false;
    if (index < 0 && fuzzyPattern) {
      index = lines.findIndex(line => fuzzyPattern.test(line));
      fuzzyMatch = index >= 0;
    }
    if (index < 0) return '';
    const labelMatch = lines[index].match(fuzzyMatch ? fuzzyPattern : labelPattern);
    let inline = fuzzyMatch || !labelMatch
      ? ''
      : lines[index].slice(labelMatch.index + labelMatch[0].length).replace(stripPattern, '');
    const nextField = inline.search(stopPattern);
    if (nextField >= 0) inline = inline.slice(0, nextField);
    if (isNameValue(inline)) return cleanNameValue(inline);
    for (const line of lines.slice(index + 1)) {
      if (anyLabelAtStart.test(line)) break;
      if (fuzzyFirstNamePattern.test(line)) break;
      const valueEnd = line.search(stopPattern);
      const value = valueEnd < 0 ? line : line.slice(0, valueEnd);
      if (isNameValue(value)) return cleanNameValue(value);
    }
    return isNameValue(inline) ? cleanNameValue(inline) : '';
  };
  const lastName = extractName(
    lastNamePattern,
    /^\s*(?:[iIl|]*\s*)?(?:Nume|Nom|Last\s*name)(?:\s*[\/|]\s*(?:Nume|Nom|Last\s*name))*\s*[:\-]?\s*/i,
    /(?:Prenume|Prenom|First\s*name|CNP|SERIE?|ID)\b/i,
  );
  const firstName = extractName(
    firstNamePattern,
    /^(?:\s|\/|\|)*(?:Prenume|Prenom|First\s*name)(?:\s*[\/|]\s*(?:Prenume|Prenom|First\s*name))*\s*[:\-]?\s*/i,
    /(?:CNP|SERIE?|ID)\b/i,
    fuzzyFirstNamePattern,
  );
  const cnpIndex = lines.findIndex(line => /^\s*C\s*N\s*P\b/i.test(line));
  const cnpLine = cnpIndex < 0 ? '' : lines[cnpIndex];
  const cnpLabel = cnpLine.match(/^\s*C\s*N\s*P\b/i);
  let cnpValue = cnpLabel
    ? cnpLine.slice(cnpLabel.index + cnpLabel[0].length).trim() || lines[cnpIndex + 1] || ''
    : '';
  const nextCnpField = cnpValue.search(/(?:Nume|Nom|Last\s*name|Prenume|Prenom|First\s*name|SERIE?|ID)\b/i);
  if (nextCnpField >= 0) cnpValue = cnpValue.slice(0, nextCnpField);
  // The staff card prints a 9-digit CNP, which the previous 13-char window dropped.
  const cnpToken = [...cnpValue.matchAll(/[A-Z0-9](?:[\s.-]*[A-Z0-9]){7,23}/gi)]
    .map(match => match[0].replace(/[\s.-]/g, '').toUpperCase())
    .find(value => value.length >= 8 && value.length <= 24 && /\d{6,}/.test(value)) || '';
  const cnp = /[A-Z]/i.test(cnpToken) && cnpToken.length > 13 ? cnpToken.slice(0, 13) : cnpToken;
  return { name: [lastName, firstName].filter(Boolean).join(' '), lastName, firstName, cnp };
}
function mergeIdentityCardDetails(primary, retry) {
  const lastName = primary.lastName || retry.lastName;
  const firstName = primary.firstName || retry.firstName;
  return {
    name: [lastName, firstName].filter(Boolean).join(' ') || primary.name || retry.name,
    lastName,
    firstName,
    cnp: primary.cnp || retry.cnp
  };
}
function bulletinGifArtworkHtml(id) {
  return `<img class="bulletin-dot-art" src="/assets/gif.gif" alt="" aria-hidden="true" draggable="false"><img class="candidate-photo-preview" data-photo-preview="${escapeHtml(id)}" alt="Previzualizare ${escapeHtml(id)}" hidden>`;
}
function candidateImageFieldHtml(id, label) {
  const isBulletinPhoto = id === 'candidate-document' || id === 'certificate-document';
  const hasArtwork = isBulletinPhoto || ['candidate-medical-sheet', 'candidate-drug-test', 'certificate-medical-sheet'].includes(id);
  const artwork = hasArtwork ? bulletinGifArtworkHtml(id) : '';
  return `<section class="candidate-photo-field" data-photo-field="${id}" data-photo-state="empty"><div class="image-paste-target${hasArtwork ? ' photo-artwork-target' : ''}" data-paste-for="${id}" tabindex="0" aria-label="${label}: selectează sau lipește o fotografie">${artwork}<span class="candidate-photo-spinner" aria-hidden="true"></span></div><div class="candidate-document-upload"><span class="candidate-upload-title">${label}</span><button type="button" class="candidate-file-select" data-photo-select="${id}" aria-label="Selectează ${escapeHtml(label)}">Choose File</button><span class="candidate-file-name" id="${id}-file-name">No file chosen</span><input class="candidate-photo-file-input" id="${id}" type="file" accept="image/*" aria-hidden="true" tabindex="-1"></div><div class="candidate-photo-progress" role="status" aria-live="polite"><span id="${id}-status">Așteaptă fotografia</span></div></section>`;
}
function setCandidatePhotoStatus(id, state, message) {
  const input = document.querySelector(`#${id}`);
  const photoField = input?.closest('.candidate-photo-field');
  const status = document.querySelector(`#${id}-status`);
  if (photoField) photoField.dataset.photoState = state;
  if (status) status.textContent = message;
}
function setCandidatePhotoPreview(id, file) {
  const preview = document.querySelector(`[data-photo-preview="${id}"]`);
  if (!preview) return;
  const previousUrl = preview.dataset.objectUrl;
  if (previousUrl) URL.revokeObjectURL(previousUrl);
  delete preview.dataset.objectUrl;
  if (!file) {
    preview.removeAttribute('src');
    preview.hidden = true;
    return;
  }
  const objectUrl = URL.createObjectURL(file);
  preview.src = objectUrl;
  preview.dataset.objectUrl = objectUrl;
  preview.hidden = false;
}
function admissionCandidateDetailsHtml(isTransferTest = false) {
  const photoField = candidateImageFieldHtml;
  const admissionTypeOptions = isTransferTest
    ? '<option value="Admitere">Admitere</option>'
    : '<option value="Admitere">Admitere</option><option value="Reintegrare">Reintegrare</option>';
  const admissionTypeChoices = isTransferTest
    ? '<button class="admission-type-option is-selected" type="button" data-admission-type-choice="Admitere" aria-pressed="true"><span aria-hidden="true">✚</span>Admitere</button>'
    : '<button class="admission-type-option is-selected" type="button" data-admission-type-choice="Admitere" aria-pressed="true"><span aria-hidden="true">✚</span>Admitere</button><button class="admission-type-option" type="button" data-admission-type-choice="Reintegrare" aria-pressed="false"><span aria-hidden="true">↻</span>Reintegrare</button>';
  return `<section class="admission-candidate-details site-guide-frame" aria-labelledby="admission-candidate-title"><h3 id="admission-candidate-title">Date candidat</h3><div class="admission-candidate-grid"><label class="admission-type-field">Tip admitere<select id="admission-type" hidden>${admissionTypeOptions}</select><span class="admission-type-picker${isTransferTest ? ' is-single' : ''}" role="group" aria-label="Alege tipul admiterii">${admissionTypeChoices}</span></label><label>Nume<input id="candidate-last-name" type="text" autocomplete="family-name"></label><label>Prenume<input id="candidate-first-name" type="text" autocomplete="given-name"></label><label>CNP<input id="candidate-cnp" type="text" inputmode="numeric" maxlength="24" autocomplete="off"></label><label>ID candidat<input id="candidate-id" type="text" autocomplete="off"></label><label class="admission-callsign-field">Callsign atribuit<span class="cooldown-callsign-input"><span aria-hidden="true">M-</span><input id="candidate-callsign" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Numărul callsign-ului candidatului; prefixul M este adăugat automat"></span></label></div><div class="candidate-photo-grid">${photoField('candidate-document', 'Fotografie buletin')}${photoField('candidate-medical-sheet', 'Fotografie fișă medicală')}${photoField('candidate-drug-test', 'Fotografie drug-test')}</div></section>`;
}
function admissionConsentHtml() {
  return '<section class="admission-consent site-guide-frame" aria-label="Declarație de acord"><p>Sunteți de acord să respectați toate reglementările și procedurile stabilite de către Departamentul Medical Los Santos și să vă asumați în totalitate responsabilitatea pentru eventualele repercusiuni care pot decurge din nerespectarea acestora?</p></section>';
}
function medicalCertificateDetailsHtml() {
  return `<section class="admission-candidate-details site-guide-frame" aria-labelledby="medical-certificate-title"><h3 id="medical-certificate-title">Date adeverință</h3><div class="admission-candidate-grid"><label>Nume<input id="certificate-last-name" type="text" autocomplete="family-name"></label><label>Prenume<input id="certificate-first-name" type="text" autocomplete="given-name"></label><label>CNP<input id="certificate-cnp" type="text" inputmode="numeric" maxlength="24" autocomplete="off"></label><label>ID (CNP)<input id="certificate-id" type="text" inputmode="numeric" autocomplete="off"></label><label>Număr de telefon<input id="certificate-phone" type="tel" autocomplete="tel"></label><label>Ore cont<input id="certificate-hours-account" type="number" min="0" step="0.01"></label><label>Ore character<input id="certificate-hours-character" type="number" min="0" step="0.01"></label><label class="admission-type-field">Rezultat<select id="certificate-medical-status" hidden><option value="Admis">Admis</option><option value="Respins">Respins</option></select><span class="admission-type-picker" role="group" aria-label="Alege rezultatul"><button class="admission-type-option certificate-result-option is-selected" type="button" data-certificate-result-choice="Admis" aria-pressed="true">Admis</button><button class="admission-type-option certificate-result-option" type="button" data-certificate-result-choice="Respins" aria-pressed="false">Respins</button></span></label></div><div class="candidate-photo-grid certificate-photo-grid">${candidateImageFieldHtml('certificate-document', 'Fotografie buletin')}${candidateImageFieldHtml('certificate-medical-sheet', 'Fotografie fișă medicală')}</div></section>`;
}
function admissionCandidateSummary(result) {
  const value = selector => document.querySelector(selector)?.value?.trim() || '—';
  const candidateName = ['#candidate-last-name', '#candidate-first-name'].map(value).filter(name => name !== '—').join(' ') || '—';
  const summary = [`Nume candidat: ${candidateName}`, `CNP: ${value('#candidate-cnp')}`, `ID: ${value('#candidate-id')}`];
  if (result === 'Admis') summary.push(`Callsign atribuit: ${value('#candidate-callsign')}`);
  summary.push(`Rezultat: ${result}`);
  return summary.join('\n');
}
// Reads the card through our own server, which calls OCR.space.
// The API key never reaches the browser. Falls back to local Tesseract when the
// request fails, so the feature keeps working without the service.
async function readIdentityCardWithVision(file) {
  const dataUrl = await encodeIdentityPhoto(file, 1400 * 1024);
  const image = String(dataUrl).split(',')[1] || '';
  const response = await fetch('/api/identity-ocr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image })
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || 'OCR nu a putut citi imaginea.');
  }
  const payload = await response.json().catch(() => null);
  const text = String(payload?.text || '');
  if (!text.trim()) throw new Error('OCR nu a găsit text pe imagine.');
  return text;
}
let identityOcrLibraryPromise;
async function loadIdentityOcr() {
  if (window.Tesseract) return window.Tesseract;
  if (!identityOcrLibraryPromise) identityOcrLibraryPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
    script.onload = () => window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Biblioteca OCR nu este disponibilă.'));
    script.onerror = () => reject(new Error('Biblioteca OCR nu a putut fi încărcată.'));
    document.head.append(script);
  });
  return identityOcrLibraryPromise;
}
// Identity card photos come in two layouts: the upright Romanian card and the
  // landscape Los Santos card. A fixed crop only suited one of them and cut the
  // name rows off the other, leaving OCR noise in the fields. Crop generously
  // and proportionally so both layouts keep their name rows.
function identityCardCrop(image) {
  const portrait = image.height >= image.width;
  const insetX = portrait ? 0.04 : 0.06;
  const insetY = portrait ? 0.08 : 0.1;
  const sourceX = Math.round(image.width * insetX);
  const sourceY = Math.round(image.height * insetY);
  const sourceWidth = Math.max(1, Math.round(image.width * (1 - insetX * 2)));
  const sourceHeight = Math.max(1, Math.round(image.height * (portrait ? 0.62 : 0.78)));
  return { sourceX, sourceY, sourceWidth, sourceHeight };
}
// Discards OCR output that cannot be a human name. The staff cards are low
// contrast and the OCR happily returns fragments like "ae" or "Aaa PEN", which
// must never be written into the candidate fields.
function plausibleIdentityDetails(details) {
  // Determine if a field value is implausible for a Romanian name.
  // Criteria:
  //   • Contains at most two words (first and last name).
  //   • Each word is at least three characters long.
  //   • Begins with an uppercase letter and may include letters, hyphens or apostrophes.
  //   • No digits or other symbols are allowed.
  //   • Reject if more than two words are present (e.g., "Ana Maria Popescu").
  const implausible = value => {
    const text_ = String(value || '').trim();
    if (!text_) return true;
    const words = text_.split(/\s+/).filter(Boolean);
    // Allow hyphenated names as a single word (e.g., "Ana-Maria").
    const wordPattern = /^[\p{Lu}][\p{L}'’-]*$/u;
    // Reject if any word is too short, contains disallowed characters, or more than two words total.
    if (words.length === 0 || words.length > 2) return true;
    return words.some(word => word.length < 3 || !wordPattern.test(word));
  };
  const safe = {};
  for (const field of ['lastName', 'firstName']) {
    const value = details?.[field];
    safe[field] = implausible(value) ? '' : String(value).trim();
  }
  return safe;
}
async function readIdentityCard(file) {
  // OCR.space first: far more accurate on low-contrast cards than browser OCR.
  // If its result is incomplete, try local OCR rather than trusting a partial parse.
  let visionError = null;
  let visionDetails = null;
  try {
    const text = await readIdentityCardWithVision(file);
    const parsedVision = parseIdentityCardText(text);
    const plausibleVision = plausibleIdentityDetails(parsedVision);
    visionDetails = {
      ...parsedVision,
      ...plausibleVision,
      name: [plausibleVision.lastName, plausibleVision.firstName].filter(Boolean).join(' ')
    };
    if (visionDetails.lastName && visionDetails.firstName && visionDetails.cnp) {
      return visionDetails;
    }
    visionError = new Error('OCR nu a returnat toate datele lizibile.');
  } catch (error) {
    visionError = error;
  }
  try {
    const localDetails = await readIdentityCardLocally(file);
    const localPlausible = plausibleIdentityDetails(localDetails);
    const merged = {
      ...mergeIdentityCardDetails(localDetails, { ...(visionDetails || {}), cnp: visionDetails?.cnp || '' }),
      ...localPlausible,
      lastName: localPlausible.lastName || visionDetails?.lastName || '',
      firstName: localPlausible.firstName || visionDetails?.firstName || '',
      cnp: localDetails.cnp || visionDetails?.cnp || '',
    };
    if (merged.lastName || merged.firstName || merged.cnp) return merged;
  } catch (localError) {
    if (!visionDetails?.lastName && !visionDetails?.firstName && !visionDetails?.cnp) throw localError;
  }
  if (visionDetails && (visionDetails.lastName || visionDetails.firstName || visionDetails.cnp)) return visionDetails;
  throw visionError || new Error('Buletinul nu a putut fi citit.');
}
async function readIdentityCardLocally(file) {
  const tesseract = await loadIdentityOcr();
  const worker = await tesseract.createWorker('ron+eng');
  try {
    const image = await createImageBitmap(file);
    const { sourceX, sourceY, sourceWidth, sourceHeight } = identityCardCrop(image);
    const scale = Math.min(5, 2200 / Math.max(sourceWidth, sourceHeight));
    const crop = document.createElement('canvas');
    crop.width = Math.round(sourceWidth * scale);
    crop.height = Math.round(sourceHeight * scale);
    const context = crop.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, crop.width, crop.height);
    image.close();
    await worker.setParameters({ tessedit_pageseg_mode: 6, preserve_interword_spaces: '1' });
    const standardText = (await worker.recognize(crop)).data.text;
    const standardDetails = parseIdentityCardText(standardText);
    const pixels = context.getImageData(0, 0, crop.width, crop.height);
    const histogram = new Uint32Array(256);
    for (let index = 0; index < pixels.data.length; index += 4) {
      const gray = Math.round(pixels.data[index] * 0.299 + pixels.data[index + 1] * 0.587 + pixels.data[index + 2] * 0.114);
      histogram[gray] += 1;
    }
    const pixelCount = pixels.data.length / 4;
    let sum = 0;
    for (let value = 0; value < histogram.length; value += 1) sum += value * histogram[value];
    let backgroundWeight = 0;
    let backgroundSum = 0;
    let threshold = 170;
    let maxVariance = 0;
    for (let value = 0; value < histogram.length; value += 1) {
      backgroundWeight += histogram[value];
      if (!backgroundWeight) continue;
      const foregroundWeight = pixelCount - backgroundWeight;
      if (!foregroundWeight) break;
      backgroundSum += value * histogram[value];
      const meanBackground = backgroundSum / backgroundWeight;
      const meanForeground = (sum - backgroundSum) / foregroundWeight;
      const variance = backgroundWeight * foregroundWeight * (meanBackground - meanForeground) ** 2;
      if (variance > maxVariance) {
        maxVariance = variance;
        threshold = value;
      }
    }
    for (let index = 0; index < pixels.data.length; index += 4) {
      const gray = Math.round(pixels.data[index] * 0.299 + pixels.data[index + 1] * 0.587 + pixels.data[index + 2] * 0.114);
      const color = gray > threshold ? 255 : 0;
      pixels.data[index] = color;
      pixels.data[index + 1] = color;
      pixels.data[index + 2] = color;
    }
    context.putImageData(pixels, 0, 0);
    await worker.setParameters({ tessedit_pageseg_mode: 11, preserve_interword_spaces: '1' });
    const focusedText = (await worker.recognize(crop)).data.text;
    const merged = mergeIdentityCardDetails(standardDetails, parseIdentityCardText(focusedText));
    return merged;
  } finally {
    await worker.terminate();
  }
}
async function encodeIdentityPhoto(file, maxBytes = 600 * 1024) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.8, 0.66, 0.52, 0.4]) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= maxBytes) {
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Fotografia nu a putut fi pregătită pentru trimitere.'));
        reader.readAsDataURL(blob);
      });
    }
  }
  throw new Error('Fotografia este prea mare pentru trimitere. Încarcă o imagine mai mică.');
}
function buildTestMarkup(testName, definition, questions) {
  const isAdmissionTest = testName === 'Test admitere';
  const isTransferTest = testName === 'Test transfer';
  const isAlsTest = testName === 'Test ALS';
  const isMotoTest = testName === 'Test MOTO';
  const isParachutismTest = testName === 'Test parașutiști';
  const isSmulsTest = testName === 'Test SMULS';
  const isPilotTest = testName === 'Test PILOT';
  const isMedicalCertificate = testName === 'Adeverință medicală';
  const isApplicationTest = isAdmissionTest || testName === 'Test transfer';
  const isStagedTest = ['Test PILOT', 'Test MOTO', 'Test SMULS', 'Test ALS'].includes(testName);
  const maxWrong = maxWrongForTest(testName, definition.maxWrong);
  const candidateDetails = isApplicationTest ? admissionCandidateDetailsHtml(testName === 'Test transfer') : isMedicalCertificate ? medicalCertificateDetailsHtml() : '';
  const admissionChecks = isAdmissionTest ? admissionChecklistHtml() : '';
  const transferChecks = isTransferTest ? admissionChecklistHtml() : '';
  const admissionLayout = isAdmissionTest
    ? `<div class="admission-test-layout">${candidateDetails}<div class="admission-section-divider" aria-hidden="true"></div>${admissionConsentHtml()}<div class="admission-section-divider" aria-hidden="true"></div>${admissionChecks}</div>`
    : '';
  const motoChecks = isMotoTest ? motoChecklistHtml() : '';
  const parachutismChecks = isParachutismTest ? parachutismChecklistHtml(definition.eligibilityCriteria) : '';
  const parachutismInformation = isParachutismTest ? parachutismInformationHtml(definition) : '';
  const admissionPromotionText = 'Candidatul poate greși de maximum 3 ori; la a 4-a greșeală este respins. Promovare: minimum 17/20.';
  const admissionPromotionNote = isAdmissionTest ? `<p class="admission-promotion-note">${admissionPromotionText}</p>` : '';
  const rawDescription = isAdmissionTest
    ? String(definition.description || '').replace(admissionPromotionText, '').trim()
    : definition.description;
  const description = isParachutismTest || isAdmissionChecklistReminder(rawDescription) ? '' : rawDescription;
  const images = (definition.images || []).map(image => `<a class="test-image-link${image.inline ? ' test-image-preview' : ''}" href="${image.url}" target="_blank" rel="noopener">${image.inline ? `<img src="${image.url}" alt="${escapeHtml(image.label || testName)}">` : image.label || 'Deschide imaginea'}</a>`).join('');
  const cases = isSmulsTest || isAlsTest ? '' : (definition.cases || []).map((item, index) => `<option value="${index}">${item.title}</option>`).join('');
  const parachutismPracticalOptions = (definition.practical || []).map((item, index) => `<option value="${index}">${item.name}</option>`).join('');
  const practical = isParachutismTest ? '' : parachutismPracticalOptions;
  const parachutismPracticalStage = isParachutismTest && parachutismPracticalOptions
    ? `<section class="parachutism-practical-stage" id="parachutism-practical-stage" hidden><h3>Probe practice de parașutism</h3><div id="practical-steps" class="parachutism-case-list"></div><div class="evaluation-stage-actions"><button type="button" class="primary evaluation-verdict evaluation-verdict-admitted" data-parachutism-final-result="Admis">Admis Test Parasutism</button><button type="button" class="primary evaluation-verdict evaluation-verdict-rejected" data-parachutism-final-result="Respins">Respins Test Parasutism</button></div></section>`
    : '';
  const candidateCallsign = isApplicationTest || isMedicalCertificate ? '' : '<label class="candidate-call-sign">Callsign candidat<input id="candidate-callsign" type="text" placeholder="510 sau M-510"><span id="candidate-callsign-error" class="candidate-callsign-error" role="alert" hidden></span></label>';
  const candidateNameField = ['Test ALS', 'Test SMULS', 'Test MOTO', 'Test PILOT', 'Test parașutiști'].includes(testName) ? '<label class="candidate-call-sign">Nume candidat<input id="als-candidate-name" type="text" autocomplete="name" readonly placeholder="Se completează după callsign"></label>' : '';
  const candidateIdentityFields = candidateCallsign || candidateNameField
    ? `<section class="candidate-identity-fields site-guide-frame">${candidateCallsign}${candidateNameField}${['Test ALS', 'Test SMULS', 'Test MOTO', 'Test PILOT', 'Test parașutiști'].includes(testName) ? '<div id="candidate-cooldown" class="candidate-cooldown" role="status" hidden></div>' : ''}</section>`
    : '';
  const candidateIdentityBeforeChecks = isMotoTest || isSmulsTest || isAlsTest || isParachutismTest || isPilotTest ? candidateIdentityFields : '';
  const candidateIdentityInQuiz = isMotoTest || isSmulsTest || isAlsTest || isParachutismTest || isPilotTest ? '' : candidateIdentityFields;
  const stagedCandidateSummary = isSmulsTest || isAlsTest || isParachutismTest || isPilotTest ? '<div id="candidate-summary" class="candidate-summary"></div>' : '';
  const smulsChecks = isSmulsTest ? smulsChecklistHtml() : '';
  const alsChecks = isAlsTest ? alsChecklistHtml() : '';
  const pilotLicenseCheck = isPilotTest ? pilotLicenseChecklistHtml() : '';
  const evaluationActions = testName === 'Test PILOT'
    ? '<div class="evaluation-stage-actions"><button class="primary evaluation-verdict evaluation-verdict-admitted" type="submit" data-pilot-theory-result="Admis">Admis Proba Teoretică</button><button class="primary evaluation-verdict evaluation-verdict-rejected" type="submit" data-pilot-theory-result="Respins">Respins Proba Teoretică</button></div>'
    : isMotoTest
      ? '<div class="evaluation-stage-actions"><button class="primary evaluation-verdict evaluation-verdict-admitted" type="submit" data-moto-theory-result="Admis">Admis Proba Teoretică</button><button class="primary evaluation-verdict evaluation-verdict-rejected" type="submit" data-moto-theory-result="Respins">Respins Proba Teoretică</button></div>'
      : isParachutismTest
        ? '<div class="evaluation-stage-actions"><button class="primary evaluation-verdict evaluation-verdict-admitted" type="submit" data-parachutism-theory-result="Admis">Admis Test Teoretic</button><button class="primary evaluation-verdict evaluation-verdict-rejected" type="submit" data-parachutism-theory-result="Respins">Respins Test Teoretic</button></div>'
    : isAdmissionTest
      ? '<div class="evaluation-stage-actions"><button class="primary evaluation-verdict evaluation-verdict-admitted" type="submit" data-admission-result="Admis">Admis</button><button class="primary evaluation-verdict evaluation-verdict-rejected" type="submit" data-admission-result="Respins">Respins</button></div>'
    : '<button class="primary" type="submit">Finalizează evaluarea</button>';
  const candidateDocument = !isApplicationTest && !isMedicalCertificate && testName === 'Adeverință medicală' ? '<label>Imagine document candidat<input id="candidate-document" type="file" accept="image/*"></label><p class="muted">Imaginea este disponibilă testerului pentru verificare manuală.</p>' : '';
  const questionForm = isAlsTest || isSmulsTest ? '' : questions.length ? `<form id="test-form" class="question-list">${candidateIdentityInQuiz}${stagedCandidateSummary ? '' : '<div id="candidate-summary" class="candidate-summary"></div>'}${candidateDocument}${questions.map((question, index) => questionItemHtml(question, index, !isMedicalCertificate)).join('')}${isMedicalCertificate ? '' : `<p>Greșeli: <strong id="wrong-count">0</strong> / ${Number.isFinite(maxWrong) ? maxWrong : '—'}</p>`}${admissionPromotionNote}${evaluationActions}</form>` : '<div class="test-runner"><p>Acest ghid nu are întrebări teoretice configurate.</p></div>';
  const gatedQuestionForm = (isAdmissionTest || isTransferTest || isMotoTest || isSmulsTest || isAlsTest || isParachutismTest || isPilotTest) && questions.length ? `<div id="${isAdmissionTest ? 'admission-test-content' : isTransferTest ? 'transfer-test-content' : isMotoTest ? 'moto-test-content' : isSmulsTest ? 'smuls-test-content' : isAlsTest ? 'als-test-content' : isParachutismTest ? 'parachutism-test-content' : 'pilot-test-content'}" hidden>${questionForm}</div>` : questionForm;
  const evaluationStageFlow = ['Test PILOT', 'Test MOTO', 'Test SMULS', 'Test ALS'].includes(testName) ? '<div id="evaluation-stage-flow" hidden></div>' : '';
  const parachutismResultStageFlow = isParachutismTest ? '<div id="evaluation-stage-flow" hidden></div>' : '';
  const instructions = isAdmissionTest || testName === 'Test transfer' || isMedicalCertificate || !definition.instructions ? '' : `<p class="test-instructions">${definition.instructions}</p>`;
  const introBoxClass = testName === 'Test PILOT' ? 'pilot-intro-box' : isMotoTest ? 'moto-intro-box' : isSmulsTest ? 'smuls-intro-box' : 'als-intro-box';
  const descriptionMarkup = description ? `<p class="muted">${description}</p>` : '';
  const testIntro = isTransferTest || isMedicalCertificate ? '' : isStagedTest ? `<div class="${introBoxClass}">${descriptionMarkup}${instructions}</div>` : `${descriptionMarkup}${instructions}`;
  const motoBriefing = isMotoTest ? motoCandidateBriefingHtml(definition.candidateBriefing) : '';
  const sideBySideGuide = isStagedTest || isParachutismTest;
  const guideCriteria = `${candidateIdentityBeforeChecks}${pilotLicenseCheck}${stagedCandidateSummary}${alsChecks}${motoChecks}${smulsChecks}${parachutismChecks}`;
  const guideInformation = `${testIntro}${parachutismInformation}${motoBriefing}`;
  const guideExtras = `${cases ? `<label>Cazul ales de candidat<select id="case-select">${cases}</select></label><div id="case-steps" class="case-steps"></div>` : ''}${practical ? `<label>Probă practică<select id="practical-select">${practical}</select><div id="practical-steps" class="case-steps"></div>` : ''}${gatedQuestionForm}${isSmulsTest || isAlsTest || isParachutismTest ? '' : evaluationStageFlow}`;
  const guideBody = sideBySideGuide
    ? `<div class="test-guide-columns"><div class="test-guide-criteria">${guideCriteria}</div><div class="test-guide-information site-guide-frame">${guideInformation}</div></div>${guideExtras}`
    : `${isAdmissionTest ? admissionLayout : candidateDetails}${isAdmissionTest ? '' : admissionChecks}${transferChecks}${testIntro}${guideCriteria}${parachutismInformation}${motoBriefing}${guideExtras}`;
  const content = isSmulsTest || isAlsTest || isParachutismTest
    ? guideBody
    : testName === 'Test SMULS' && images
    ? `<div class="test-with-map"><div class="test-main-column">${guideBody}</div><aside class="test-map-column">${images}</aside></div>`
    : `${guideBody}${images ? `<div class="test-images">${images}</div>` : ''}`;
  const testAccessControl = testAccessMarkup(testName);
  const headerActions = `<div class="test-guide-header-actions">${testAccessControl}<button class="outline danger-button site-guide-frame" id="cancel-test" type="button">Renunță la test</button><button class="outline site-guide-frame" id="back-to-tests">← Înapoi</button></div>`;
  return `<div class="panel view-panel${isSmulsTest ? ' smuls-background-panel' : isAlsTest ? ' als-background-panel' : isAdmissionTest ? ' admission-background-panel' : isTransferTest ? ' transfer-background-panel' : isMotoTest ? ' moto-background-panel' : isPilotTest ? ' pilot-background-panel' : isMedicalCertificate ? ' adeverinta-background-panel' : isParachutismTest ? ' parasutism-background-panel' : ''}"><div class="panel-head"><div><p class="eyebrow">GHID PENTRU TESTER</p><h2>${displayTestName(testName)}</h2></div>${headerActions}</div>${content}${isSmulsTest || isAlsTest ? evaluationStageFlow : ''}${parachutismResultStageFlow}${parachutismPracticalStage}${isAlsTest ? '<img class="test-corner-logo" src="/assets/logo%20als%202.png" alt="Sigla ALS" aria-hidden="true">' : ''}${isSmulsTest ? '<img class="test-corner-logo" src="/assets/logo%20smuls%202.png" alt="Sigla S.M.U.L.S." aria-hidden="true">' : isMotoTest ? '<img class="test-corner-logo" src="/assets/moto%202.png" alt="Sigla Moto" aria-hidden="true">' : isPilotTest ? '<img class="test-corner-logo" src="/assets/logo%20pilot.png" alt="Sigla Pilot" aria-hidden="true">' : isParachutismTest ? '<img class="test-corner-logo" src="/assets/logo%20parasuta.png" alt="Sigla parașutism" aria-hidden="true">' : ''}</div>`;
}
function confirmTestCancellation() {
  const dialog = document.querySelector('#test-cancel-dialog');
  return new Promise(resolve => {
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'discard'), { once: true });
    dialog.showModal();
    dialog.querySelector('[value="keep"]').focus();
  });
}
function wireTestEvents(testName, definition) {
  const isAdmissionTest = testName === 'Test admitere';
  const isTransferTest = testName === 'Test transfer';
  const isPilotTest = testName === 'Test PILOT';
  const isAlsTest = testName === 'Test ALS';
  const isMotoTest = testName === 'Test MOTO';
  const isParachutismTest = testName === 'Test parașutiști';
  const isSmulsTest = testName === 'Test SMULS';
  const isMedicalCertificate = testName === 'Adeverință medicală';
  const isApplicationTest = isAdmissionTest || testName === 'Test transfer';
  const restoredProgress = restoreTestProgress(testName);
  const admissionTypeSelect = document.querySelector('#admission-type');
  const admissionTypeOptions = [...document.querySelectorAll('[data-admission-type-choice]')];
  if (isTransferTest && admissionTypeSelect) admissionTypeSelect.value = 'Admitere';
  const updateAdmissionTypePicker = () => admissionTypeOptions.forEach(option => {
    const selected = option.dataset.admissionTypeChoice === admissionTypeSelect?.value;
    option.classList.toggle('is-selected', selected);
    option.setAttribute('aria-pressed', String(selected));
  });
  admissionTypeOptions.forEach(option => option.addEventListener('click', () => {
    if (!admissionTypeSelect || admissionTypeSelect.value === option.dataset.admissionTypeChoice) return;
    admissionTypeSelect.value = option.dataset.admissionTypeChoice;
    updateAdmissionTypePicker();
    admissionTypeSelect.dispatchEvent(new Event('change', { bubbles: true }));
  }));
  updateAdmissionTypePicker();
  const certificateStatusSelect = document.querySelector('#certificate-medical-status');
  const certificateResultOptions = [...document.querySelectorAll('[data-certificate-result-choice]')];
  const updateCertificateResultPicker = () => certificateResultOptions.forEach(option => {
    const selected = option.dataset.certificateResultChoice === certificateStatusSelect?.value;
    option.classList.toggle('is-selected', selected);
    option.setAttribute('aria-pressed', String(selected));
  });
  certificateResultOptions.forEach(option => option.addEventListener('click', () => {
    if (!certificateStatusSelect) return;
    certificateStatusSelect.value = option.dataset.certificateResultChoice;
    updateCertificateResultPicker();
    certificateStatusSelect.dispatchEvent(new Event('change', { bubbles: true }));
  }));
  updateCertificateResultPicker();
  let restoreSavedTestStage = () => {};
  let restoreSavedStageUI = () => {};
  let candidateCooldowns = {};
  let candidateCooldownMessage = '';
  if (isApplicationTest) {
    const assignedCallsignInput = document.querySelector('#candidate-callsign');
    if (assignedCallsignInput) {
      assignedCallsignInput.value = assignedCallsignInput.value.replace(/\D/g, '');
      assignedCallsignInput.addEventListener('input', () => {
        const digits = assignedCallsignInput.value.replace(/\D/g, '');
        if (assignedCallsignInput.value !== digits) assignedCallsignInput.value = digits;
        saveTestProgress(testName);
      });
      saveTestProgress(testName);
    }
  }
  const finishRestoredStage = async (stageFlow, finalResult) => {
    stageFlow.querySelectorAll('button').forEach(button => { button.disabled = true; });
    stageFlow.innerHTML = '<p class="muted">Se înregistrează rezultatul...</p>';
    const candidateCallsign = document.querySelector('#candidate-callsign')?.value?.trim() || '';
    const candidateName = document.querySelector('#als-candidate-name')?.value?.trim() || '';
    try {
      const saved = await recordTestRun(testName, finalResult, { candidateCallsign, candidateName });
      clearTestProgress(testName);
      const notificationStatus = saved.discordNotificationsSent ? 'Notificarea Discord a fost trimisă.' : `Notificarea Discord nu a fost trimisă. ${saved.discordNotificationError || ''}`;
      stageFlow.innerHTML = `<pre class="candidate-summary">Test: ${escapeHtml(displayTestName(testName))}\nCandidat: ${escapeHtml(candidateName)}\nCallsign: ${escapeHtml(candidateCallsign)}\nRezultat: ${finalResult}</pre><p class="muted">Testul a fost înregistrat. ${escapeHtml(notificationStatus)}</p>`;
    } catch (error) {
      stageFlow.innerHTML = `<p class="error-text">Rezultatul nu s-a putut înregistra: ${escapeHtml(error.message)}</p>`;
    }
  };
  document.querySelector('#back-to-tests').onclick = () => {
    if (window.history.state?.view === 'test') window.history.back();
    else navigateTo('overview');
  };
  document.querySelector('#cancel-test').onclick = async () => {
    if (!await confirmTestCancellation()) return;
    clearTestProgress(testName);
    openTest(testName);
  };
  if (isApplicationTest || isMedicalCertificate) {
    if (isAdmissionTest || isTransferTest) {
      const checks = [...document.querySelectorAll('[data-admission-check]')];
      const testContent = document.querySelector(isAdmissionTest ? '#admission-test-content' : '#transfer-test-content');
      const updateAdmissionGate = () => {
        const complete = admissionChecksComplete(checks.map(check => check.checked));
        checks.forEach(check => { check.closest('.admission-check-row').classList.toggle('is-incomplete', !check.checked); });
        if (testContent) testContent.hidden = !complete;
      };
      checks.forEach(check => check.onchange = updateAdmissionGate);
      updateAdmissionGate();
    }
    const imageFields = isMedicalCertificate
      ? [{ id: 'certificate-document', readIdentity: true }, { id: 'certificate-medical-sheet' }]
      : [{ id: 'candidate-document', readIdentity: true }, { id: 'candidate-medical-sheet' }, { id: 'candidate-drug-test' }];
    let activePhotoPasteTarget = null;
    for (const field of imageFields) {
      const input = document.querySelector(`#${field.id}`);
      const pasteTarget = document.querySelector(`[data-paste-for="${field.id}"]`);
      const fileSelect = document.querySelector(`[data-photo-select="${field.id}"]`);
      const fileName = document.querySelector(`#${field.id}-file-name`);
      const status = document.querySelector(`#${field.id}-status`);
      if (!input || !pasteTarget || !fileSelect || !fileName || !status) continue;
      fileSelect.onclick = () => input.click();
      input.onchange = async () => {
        const file = input.files?.[0];
        fileName.textContent = file?.name || 'No file chosen';
        setCandidatePhotoPreview(field.id, file);
        if (window.activePhotoPasteTarget === pasteTarget && file) {
          pasteTarget.blur();
          window.activePhotoPasteTarget = null;
        }
        if (!file) {
          try { await saveTestProgressPhoto(testName, field.id, null); }
          catch (error) {
            console.error(`Photo draft for ${testName} could not be cleared:`, error);
            if (input.isConnected) {
              setCandidatePhotoStatus(field.id, 'error', error.message);
              return;
            }
          }
          if (input.isConnected) setCandidatePhotoStatus(field.id, 'empty', 'Așteaptă fotografia');
          return;
        }
        status.classList.remove('error-text');
        const restoringProgressPhoto = input.dataset.restoringProgressPhoto === 'true';
        delete input.dataset.restoringProgressPhoto;
        let persistenceError = '';
        try { await saveTestProgressPhoto(testName, field.id, file); }
        catch (error) {
          console.error(`Photo draft for ${testName} could not be saved:`, error);
          persistenceError = error.message;
        }
        if (!input.isConnected) return;
        if (!field.readIdentity) {
          setCandidatePhotoStatus(field.id, persistenceError ? 'error' : 'ready', persistenceError || 'Fotografie pregătită pentru trimitere.');
          return;
        }
        if (restoringProgressPhoto) {
          setCandidatePhotoStatus(field.id, persistenceError ? 'error' : 'ready', persistenceError || 'Fotografie restaurată din formularul salvat.');
          return;
        }
        if (isMedicalCertificate) {
          document.querySelector('#certificate-last-name').value = '';
          document.querySelector('#certificate-first-name').value = '';
          document.querySelector('#certificate-cnp').value = '';
        } else {
          document.querySelector('#candidate-last-name').value = '';
          document.querySelector('#candidate-first-name').value = '';
          document.querySelector('#candidate-cnp').value = '';
        }
        setCandidatePhotoStatus(field.id, 'loading', 'Se citește buletinul...');
        try {
          const details = await readIdentityCard(file);
          if (!input.isConnected) return;
          if (isMedicalCertificate) {
            if (details.lastName) document.querySelector('#certificate-last-name').value = details.lastName;
            if (details.firstName) document.querySelector('#certificate-first-name').value = details.firstName;
            if (details.cnp) document.querySelector('#certificate-cnp').value = details.cnp;
          } else {
            if (details.lastName) document.querySelector('#candidate-last-name').value = details.lastName;
            if (details.firstName) document.querySelector('#candidate-first-name').value = details.firstName;
            if (details.cnp) document.querySelector('#candidate-cnp').value = details.cnp;
          }
          setCandidatePhotoStatus(field.id, 'ready', details.name || details.cnp
            ? 'Datele au fost completate automat. Verifică-le înainte de continuare.'
            : 'Fotografie pregătită; completează datele manual.');
        } catch (error) {
          if (!input.isConnected) return;
          console.error('Identity card OCR failed:', error);
          setCandidatePhotoStatus(field.id, 'ready', 'Fotografie pregătită; citirea automată nu este disponibilă.');
        }
        if (persistenceError) setCandidatePhotoStatus(field.id, 'error', persistenceError);
        saveTestProgress(testName);
      };
      pasteTarget.onclick = event => {
        event.preventDefault();
        pasteTarget.focus({ preventScroll: true });
      };
      pasteTarget.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          pasteTarget.focus({ preventScroll: true });
        }
      };
      pasteTarget.onpaste = event => {
        const item = [...(event.clipboardData?.items || [])].find(clipboardItem => clipboardItem.type.startsWith('image/'));
        const file = item?.getAsFile();
        if (!file) return;
        event.preventDefault();
        const transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      };
      pasteTarget.onfocus = () => { window.activePhotoPasteTarget = pasteTarget; };
      pasteTarget.onblur = () => {
        if (window.activePhotoPasteTarget === pasteTarget) {
          window.setTimeout(() => {
            if (window.activePhotoPasteTarget === pasteTarget && document.activeElement !== pasteTarget) window.activePhotoPasteTarget = null;
          }, 0);
        }
      };
      const savedPhoto = restoredProgress?.media?.[field.id];
      if (savedPhoto?.dataUrl) {
        try {
          const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(savedPhoto.dataUrl);
          if (!match) throw new Error('Fotografia salvată are un format invalid.');
          const bytes = Uint8Array.from(atob(match[2]), character => character.charCodeAt(0));
          const file = new File([bytes], savedPhoto.name || 'fotografie.jpg', { type: match[1] });
          const transfer = new DataTransfer();
          transfer.items.add(file);
          input.files = transfer.files;
          input.dataset.restoringProgressPhoto = 'true';
          input.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (error) {
          console.error(`Photo draft for ${testName} could not be restored:`, error);
          setCandidatePhotoStatus(field.id, 'error', `Fotografia salvată nu a putut fi restaurată: ${error.message}`);
        }
      }
    }
  }
  if (isMotoTest) {
    const checks = [...document.querySelectorAll('[data-moto-check]')];
    const testContent = document.querySelector('#moto-test-content');
    const updateMotoGate = () => {
      const checked = checks.map(check => check.checked);
      const candidateComplete = Boolean(document.querySelector('#candidate-callsign')?.value.trim() && document.querySelector('#als-candidate-name')?.value.trim());
      const complete = motoChecksComplete(checked) && candidateComplete && !candidateCooldownMessage;
      checks.forEach(check => { check.closest('.admission-check-row').classList.toggle('is-incomplete', !check.checked); });
      if (testContent) testContent.hidden = !complete;
    };
    checks.forEach(check => check.onchange = updateMotoGate);
    updateMotoGate();
  }
  let refreshSmulsStageGate = () => {};
  if (isSmulsTest) {
    const checks = [...document.querySelectorAll('[data-smuls-check]')];
    const stageFlow = document.querySelector('#evaluation-stage-flow');
    let stageOpened = false;
    const finishSmulsTest = async finalResult => {
      stageFlow.querySelectorAll('button').forEach(button => { button.disabled = true; });
      stageFlow.innerHTML = '<p class="muted">Se înregistrează rezultatul...</p>';
      const candidateCallsign = document.querySelector('#candidate-callsign')?.value?.trim() || '';
      const candidateName = document.querySelector('#als-candidate-name')?.value?.trim() || '';
      try {
        const saved = await recordTestRun(testName, finalResult, { candidateCallsign, candidateName });
        clearTestProgress(testName);
        const notificationStatus = saved.discordNotificationsSent ? 'Notificarea Discord a fost trimisă.' : `Notificarea Discord nu a fost trimisă. ${saved.discordNotificationError || ''}`;
        stageFlow.innerHTML = `<pre class="candidate-summary">Test: ${escapeHtml(displayTestName(testName))}\nCandidat: ${escapeHtml(candidateName)}\nCallsign: ${escapeHtml(candidateCallsign)}\nRezultat: ${finalResult}</pre><p class="muted">Testul a fost înregistrat. ${escapeHtml(notificationStatus)}</p>`;
      } catch (error) {
        stageFlow.innerHTML = `<p class="error-text">Rezultatul nu s-a putut înregistra: ${escapeHtml(error.message)}</p>`;
      }
    };
    const showOffroadStage = () => {
      const verdicts = [
        { result: 'Admis', text: 'Admis test SMULS' },
        { result: 'Respins', text: 'Respins test SMULS' }
      ];
      const offroadCard = evaluationStageHtml(definition.practicalStage, verdicts);
      const routeImages = (definition.images || []).map(image => `<a class="test-image-link${image.inline ? ' test-image-preview' : ''}" href="${escapeHtml(image.url)}" target="_blank" rel="noopener">${image.inline ? `<img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.label || testName)}">` : escapeHtml(image.label || 'Deschide imaginea')}</a>`).join('');
      stageFlow.innerHTML = routeImages
        ? `<div class="smuls-offroad-layout"><div>${offroadCard}</div><aside class="test-map-column">${routeImages}</aside></div>`
        : offroadCard;
      saveTestProgressStage(testName, 'smuls-offroad');
      stageFlow.scrollIntoView({ behavior: 'smooth', block: 'start' });
      stageFlow.querySelectorAll('[data-evaluation-result]').forEach(button => button.onclick = async () => finishSmulsTest(button.dataset.evaluationResult));
    };
    refreshSmulsStageGate = () => {
      const complete = smulsChecksComplete(checks.map(check => check.checked));
      checks.forEach(check => check.closest('.admission-check-row').classList.toggle('is-incomplete', !check.checked));
      if (!complete || stageOpened) return;
      const candidateCallsign = document.querySelector('#candidate-callsign')?.value?.trim() || '';
      const candidateName = document.querySelector('#als-candidate-name')?.value?.trim() || '';
      const summary = document.querySelector('#candidate-summary');
      if (!candidateCallsign || !candidateName) {
        if (summary) summary.textContent = 'Completează callsign-ul candidatului înainte de continuare.';
        return;
      }
      if (candidateCooldownMessage) { if (summary) summary.textContent = candidateCooldownMessage; return; }
      stageOpened = true;
      checks.forEach(check => { check.disabled = true; });
      document.querySelector('#candidate-callsign').disabled = true;
      document.querySelector('#als-candidate-name').disabled = true;
      document.querySelector('.view-panel')?.classList.add('smuls-stage-active');
      stageFlow.hidden = false;
      stageFlow.innerHTML = smulsCaseListHtml(definition.cases, definition.descarcerationImages);
      saveTestProgressStage(testName, 'smuls-cases');
      stageFlow.scrollIntoView({ behavior: 'smooth', block: 'start' });
      stageFlow.querySelectorAll('[data-smuls-descarceration-result]').forEach(button => button.onclick = async () => {
        if (button.dataset.smulsDescarcerationResult === 'Respins') await finishSmulsTest('Respins');
        else showOffroadStage();
      });
    };
    checks.forEach(check => check.onchange = refreshSmulsStageGate);
    refreshSmulsStageGate();
    restoreSavedTestStage = progress => {
      if (!['smuls-cases', 'smuls-offroad'].includes(progress?.stage)) return;
      stageOpened = true;
      checks.forEach(check => { check.disabled = true; });
      document.querySelector('#candidate-callsign').disabled = true;
      document.querySelector('#als-candidate-name').disabled = true;
      document.querySelector('.view-panel')?.classList.add('smuls-stage-active');
      stageFlow.hidden = false;
      if (progress.stage === 'smuls-offroad') showOffroadStage();
      else {
        stageFlow.innerHTML = smulsCaseListHtml(definition.cases, definition.descarcerationImages);
        saveTestProgressStage(testName, 'smuls-cases');
        stageFlow.querySelectorAll('[data-smuls-descarceration-result]').forEach(button => button.onclick = async () => {
          if (button.dataset.smulsDescarcerationResult === 'Respins') await finishRestoredStage(stageFlow, 'Respins');
          else showOffroadStage();
        });
      }
    };
  }
  let refreshAlsStageGate = () => {};
  if (isAlsTest) {
    const checks = [...document.querySelectorAll('[data-als-check]')];
    const stageFlow = document.querySelector('#evaluation-stage-flow');
    let stageOpened = false;
    const finishAlsTest = async finalResult => {
      stageFlow.querySelectorAll('button').forEach(button => { button.disabled = true; });
      stageFlow.innerHTML = '<p class="muted">Se înregistrează rezultatul...</p>';
      const candidateCallsign = document.querySelector('#candidate-callsign')?.value?.trim() || '';
      const candidateName = document.querySelector('#als-candidate-name')?.value?.trim() || '';
      try {
        const saved = await recordTestRun(testName, finalResult, { candidateCallsign, candidateName });
        clearTestProgress(testName);
        const notificationStatus = saved.discordNotificationsSent ? 'Notificarea Discord a fost trimisă.' : `Notificarea Discord nu a fost trimisă. ${saved.discordNotificationError || ''}`;
        stageFlow.innerHTML = `<pre class="candidate-summary">Test: ${escapeHtml(displayTestName(testName))}\nCandidat: ${escapeHtml(candidateName)}\nCallsign: ${escapeHtml(candidateCallsign)}\nRezultat: ${finalResult}</pre><p class="muted">Testul a fost înregistrat. ${escapeHtml(notificationStatus)}</p>`;
      } catch (error) {
        stageFlow.innerHTML = `<p class="error-text">Rezultatul nu s-a putut înregistra: ${escapeHtml(error.message)}</p>`;
      }
    };
    refreshAlsStageGate = () => {
      const complete = alsChecksComplete(checks.map(check => check.checked));
      checks.forEach(check => check.closest('.admission-check-row').classList.toggle('is-incomplete', !check.checked));
      if (!complete || stageOpened) return;
      const candidateCallsign = document.querySelector('#candidate-callsign')?.value?.trim() || '';
      const candidateName = document.querySelector('#als-candidate-name')?.value?.trim() || '';
      const summary = document.querySelector('#candidate-summary');
      if (!candidateCallsign || !candidateName) {
        if (summary) summary.textContent = 'Completează callsign-ul candidatului înainte de continuare.';
        return;
      }
      if (candidateCooldownMessage) { if (summary) summary.textContent = candidateCooldownMessage; return; }
      stageOpened = true;
      checks.forEach(check => { check.disabled = true; });
      document.querySelector('#candidate-callsign').disabled = true;
      document.querySelector('#als-candidate-name').disabled = true;
      document.querySelector('.view-panel')?.classList.add('als-stage-active');
      stageFlow.hidden = false;
      stageFlow.innerHTML = alsCaseListHtml(definition.cases);
      saveTestProgressStage(testName, 'als-cases');
      stageFlow.scrollIntoView({ behavior: 'smooth', block: 'start' });
      stageFlow.querySelectorAll('[data-als-result]').forEach(button => button.onclick = async () => finishAlsTest(button.dataset.alsResult));
    };
    checks.forEach(check => check.onchange = refreshAlsStageGate);
    refreshAlsStageGate();
    restoreSavedTestStage = progress => {
      if (progress?.stage !== 'als-cases') return;
      stageOpened = true;
      checks.forEach(check => { check.disabled = true; });
      document.querySelector('#candidate-callsign').disabled = true;
      document.querySelector('#als-candidate-name').disabled = true;
      document.querySelector('.view-panel')?.classList.add('als-stage-active');
      stageFlow.hidden = false;
      stageFlow.innerHTML = alsCaseListHtml(definition.cases);
      saveTestProgressStage(testName, 'als-cases');
      stageFlow.querySelectorAll('[data-als-result]').forEach(button => button.onclick = async () => finishRestoredStage(stageFlow, button.dataset.alsResult));
    };
  }
  const caseSelect = document.querySelector('#case-select'); const caseSteps = document.querySelector('#case-steps');
  const renderCase = () => { if (!caseSelect || !caseSteps) return; const item = definition.cases[Number(caseSelect.value)]; caseSteps.innerHTML = `<h3>${item.title}</h3><p>Minimum interacțiuni: ${item.minimumMe || 0} /me</p><ol>${item.steps.map(step => `<li>${step}</li>`).join('')}</ol>`; }; if (caseSelect) { caseSelect.onchange = renderCase; renderCase(); }
  const practicalSelect = document.querySelector('#practical-select'); const practicalSteps = document.querySelector('#practical-steps');
  let openParachutismCase = 0;
  const renderPractical = () => {
    if (isParachutismTest && practicalSteps) {
      practicalSteps.innerHTML = (definition.practical || []).map((item, caseIndex) => {
        const imageSlots = Array.from({ length: Number(item.imageSlots) || 0 }, (_, imageIndex) => {
          const imageUrl = item.images?.[imageIndex]?.url;
          const preview = imageUrl ? `<img src="${imageUrl}" alt="Fotografie ${imageIndex + 1} pentru ${escapeHtml(item.name)}">` : `<span class="parachutism-photo-empty">Imagine ${imageIndex + 1}</span>`;
          return `<div class="evaluation-stage-image-slot parachutism-photo-slot" role="img" aria-label="Imagine ${imageIndex + 1} pentru ${escapeHtml(item.name)}">${preview}</div>`;
        }).join('');
        return `<details class="als-case parachutism-case" data-parachutism-case-card="${caseIndex}"${caseIndex === openParachutismCase ? ' open' : ''}><summary>${escapeHtml(item.name)}</summary><div class="als-case-content"><p><b>Locație:</b> ${escapeHtml(item.location)}</p><p><b>Altitudine:</b> ${escapeHtml(item.altitude)}</p><p><b>Aterizare:</b> ${escapeHtml(item.landing)}</p><div class="parachutism-photo-grid" aria-label="Fotografii pentru ${escapeHtml(item.name)}">${imageSlots}</div></div></details>`;
      }).join('');
      return;
    }
    if (!practicalSelect || !practicalSteps) return;
    const item = definition.practical[Number(practicalSelect.value)];
    practicalSteps.innerHTML = `<h3>${item.name}</h3><p><b>Locație:</b> ${item.location}</p><p><b>Altitudine:</b> ${item.altitude}</p><p><b>Aterizare:</b> ${item.landing}</p>${(item.images || []).map(image => `<a class="test-image-link" href="${image.url}" target="_blank" rel="noopener">${image.label || 'Imagine traseu'}</a>`).join('')}`;
  };
  if (isParachutismTest && practicalSteps) {
    renderPractical();
    practicalSteps.addEventListener('toggle', event => {
      const caseCard = event.target.closest('[data-parachutism-case-card]');
      if (caseCard?.open) openParachutismCase = Number(caseCard.dataset.parachutismCaseCard);
    }, true);
  } else if (practicalSelect) {
    practicalSelect.onchange = renderPractical;
    renderPractical();
  }
  const wrongInputs = [...document.querySelectorAll('[data-wrong]')];
  const testPanel = viewContent.querySelector('.view-panel');
  const wrongAnswerCount = () => wrongInputs.filter(item => item.checked).length;
  const canAdmit = () => canUseAdmittedVerdict(wrongAnswerCount(), maxWrongForTest(testName, definition.maxWrong));
  const updateAdmittedVerdicts = () => {
    testPanel?.querySelectorAll('.evaluation-verdict-admitted').forEach(button => {
      if (button.dataset.verdictCooldown !== 'active' && button.dataset.verdictLocked !== 'true') button.disabled = !canAdmit();
    });
  };
  if (testPanel) {
    testPanel.addEventListener('click', event => {
      const button = event.target.closest('.evaluation-verdict');
      if (button?.classList.contains('evaluation-verdict-admitted') && !canAdmit()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        updateAdmittedVerdicts();
      }
    }, true);
    testPanel.addEventListener('click', event => {
      const button = event.target.closest('.evaluation-verdict');
      if (button && button.type !== 'submit') startVerdictButtonCooldown(button, canAdmit);
    });
    const verdictObserver = new MutationObserver(updateAdmittedVerdicts);
    verdictObserver.observe(testPanel, { childList: true, subtree: true });
  }
  updateAdmittedVerdicts();
  wrongInputs.forEach(input => input.onchange = () => {
    if (input.checked && wrongAnswerCount() > maxWrongForTest(testName, definition.maxWrong)) input.checked = false;
    const wrongCount = wrongAnswerCount();
    const count = document.querySelector('#wrong-count');
    if (count) count.textContent = wrongCount;
    updateAdmittedVerdicts();
  });
  const candidateInput = document.querySelector('#candidate-callsign'); const candidateSummaryEl = document.querySelector('#candidate-summary'); const alsCandidateNameInput = document.querySelector('#als-candidate-name');
  const candidateCallsignErrorEl = document.querySelector('#candidate-callsign-error');
  const showCandidateCallsignError = message => {
    if (!candidateCallsignErrorEl) return;
    candidateCallsignErrorEl.textContent = message;
    candidateCallsignErrorEl.hidden = !message;
  };
  let candidateLookupTimer;
  let candidateLookupSequence = 0;
  let refreshParachutismTheoryGate = () => {};
  let refreshPilotTheoryGate = () => {};
  let candidateCooldownTimer;
  const candidateCooldownEl = document.querySelector('#candidate-cooldown');
  const stopCandidateCooldown = () => {
    clearInterval(candidateCooldownTimer);
    if (candidateCooldownEl) { candidateCooldownEl.hidden = true; candidateCooldownEl.textContent = ''; }
    const license = document.querySelector('[data-pilot-license-check]');
    if (license) license.disabled = false;
  };
  const startCandidateCooldown = (expiry, expiryDate) => {
    const license = document.querySelector('[data-pilot-license-check]');
    if (license) { license.checked = false; license.disabled = true; }
    const render = () => {
      const left = expiry - Date.now();
      if (left <= 0) { candidateCooldownMessage = ''; stopCandidateCooldown(); candidateInput?.dispatchEvent(new Event('input', { bubbles: true })); return; }
      const days = Math.floor(left / 86400000), hours = Math.floor(left % 86400000 / 3600000), minutes = Math.floor(left % 3600000 / 60000);
      const parts = [days ? `${days} ${days === 1 ? 'zi' : 'zile'}` : '', `${hours} ${hours === 1 ? 'oră' : 'ore'}`, `${minutes} ${minutes === 1 ? 'minut' : 'minute'}`].filter(Boolean);
      if (candidateCooldownEl) { candidateCooldownEl.textContent = `Candidatul are cooldown pentru ${displayTestName(testName)} până pe ${expiryDate}. Mai are ${parts.join(', ')} până poate da testul.`; candidateCooldownEl.hidden = false; }
    };
    render();
    clearInterval(candidateCooldownTimer);
    candidateCooldownTimer = setInterval(() => { if (!document.body.contains(candidateCooldownEl)) clearInterval(candidateCooldownTimer); else render(); }, 30000);
    refreshPilotTheoryGate();
  };
  if (candidateInput && !isApplicationTest) candidateInput.oninput = () => {
    const sequence = ++candidateLookupSequence;
    clearTimeout(candidateLookupTimer);
    const callsign = candidateInput.value.trim();
    candidateCooldowns = {};
    candidateCooldownMessage = '';
    stopCandidateCooldown();
    showCandidateCallsignError('');
    if (isPilotTest) { const content = document.querySelector('#pilot-test-content'); if (content) content.hidden = true; }
    if (isMotoTest) { const content = document.querySelector('#moto-test-content'); if (content) content.hidden = true; }
    if (alsCandidateNameInput) alsCandidateNameInput.value = '';
    if (!callsignNumber(callsign)) { if (candidateSummaryEl) candidateSummaryEl.textContent = ''; refreshParachutismTheoryGate(); refreshPilotTheoryGate(); return; }
    if (!callsignWithinTestLimit(callsign, testName)) {
      showCandidateCallsignError('Callsign-ul selectat nu este valabil.');
      if (candidateSummaryEl) candidateSummaryEl.textContent = '';
      refreshParachutismTheoryGate();
      refreshPilotTheoryGate();
      return;
    }
    if (candidateSummaryEl) candidateSummaryEl.textContent = 'Se caută candidatul…';
    candidateLookupTimer = setTimeout(async () => {
      try {
        const query = new URLSearchParams({ requesterId: currentUser.discordId, callsign });
        const response = await fetch(`/api/access/directory?${query}`);
        const payload = await parseApiResponse(response);
        if (sequence !== candidateLookupSequence) return;
        if (!response.ok) throw new Error(payload.error || 'Numele candidatului nu a putut fi căutat.');
        const candidate = payload.candidate;
        if (!candidate) {
          if (candidateSummaryEl) candidateSummaryEl.textContent = 'Nu a fost găsit un candidat cu acest callsign.';
          refreshParachutismTheoryGate();
          return;
        }
        if (alsCandidateNameInput) alsCandidateNameInput.value = candidate.name;
        candidateCooldowns = candidate.cooldowns || {};
        if (candidateSummaryEl) candidateSummaryEl.textContent = `Candidat: @[${normalizeCallsign(candidate.callsign)}] ${candidate.name}`;
        const activeCooldown = candidateCooldowns[testName];
        if (activeCooldown && activeCooldown > Date.now()) {
          const expiryDate = new Date(activeCooldown).toLocaleDateString('ro-RO', { timeZone: 'Europe/Bucharest', day: '2-digit', month: '2-digit', year: 'numeric' });
          candidateCooldownMessage = `CD activ pentru ${displayTestName(testName)} până pe ${expiryDate}. Testarea nu poate continua.`;
          if (candidateSummaryEl) candidateSummaryEl.textContent = candidateCooldownMessage;
          startCandidateCooldown(activeCooldown, expiryDate);
        }
        if (isSmulsTest) refreshSmulsStageGate();
        if (isAlsTest) refreshAlsStageGate();
        if (isParachutismTest) refreshParachutismTheoryGate();
        if (isPilotTest) refreshPilotTheoryGate();
        if (isMotoTest) {
          const checks = [...document.querySelectorAll('[data-moto-check]')];
          const testContent = document.querySelector('#moto-test-content');
          if (testContent && candidateCooldownMessage) testContent.hidden = true;
          else if (testContent) testContent.hidden = !motoChecksComplete(checks.map(check => check.checked)) || !candidate.name;
        }
        if (restoredProgress && !candidateCooldownMessage) restoreSavedStageUI(restoredProgress);
      } catch (error) {
        if (sequence === candidateLookupSequence && candidateSummaryEl) candidateSummaryEl.textContent = error.message;
        if (sequence === candidateLookupSequence && isParachutismTest) refreshParachutismTheoryGate();
      }
    }, 300);
  };
  if (isParachutismTest) {
    const checks = [...document.querySelectorAll('[data-parachutism-check]')];
    const testContent = document.querySelector('#parachutism-test-content');
    refreshParachutismTheoryGate = () => {
      const criteriaComplete = checks.length === 2 && checks.every(check => check.checked);
      const candidateComplete = Boolean(candidateInput?.value.trim() && alsCandidateNameInput?.value.trim());
      checks.forEach(check => check.closest('.admission-check-row')?.classList.toggle('is-incomplete', !check.checked));
      if (testContent) testContent.hidden = !(criteriaComplete && candidateComplete) || Boolean(candidateCooldownMessage);
      if (criteriaComplete && !candidateComplete && candidateSummaryEl) candidateSummaryEl.textContent = 'Completează callsign-ul și verifică identitatea candidatului înainte de proba teoretică.';
    };
    checks.forEach(check => check.onchange = refreshParachutismTheoryGate);
    refreshParachutismTheoryGate();
  }
  if (isPilotTest) {
    const testContent = document.querySelector('#pilot-test-content');
    const pilotLicenseCheck = document.querySelector('[data-pilot-license-check]');
    refreshPilotTheoryGate = () => {
      const candidateComplete = Boolean(candidateInput?.value.trim() && alsCandidateNameInput?.value.trim());
      const licenseVerified = Boolean(pilotLicenseCheck?.checked);
      if (testContent) testContent.hidden = !candidateComplete || !licenseVerified || Boolean(candidateCooldownMessage);
      if (candidateCooldownMessage) { if (candidateSummaryEl) candidateSummaryEl.textContent = ''; return; }
      if (!candidateComplete && candidateSummaryEl && candidateInput?.value.trim()) candidateSummaryEl.textContent = 'Verifică callsign-ul candidatului înainte de proba teoretică.';
      else if (candidateComplete && !licenseVerified && candidateSummaryEl) candidateSummaryEl.textContent = 'Verifică și bifează licența Pilot înainte de proba teoretică.';
      else if (candidateComplete && licenseVerified && candidateSummaryEl?.textContent.includes('licența Pilot')) candidateSummaryEl.textContent = '';
    };
    pilotLicenseCheck?.addEventListener('change', refreshPilotTheoryGate);
    refreshPilotTheoryGate();
  }
  let testFormSubmissionInProgress = false;
  const form = document.querySelector('#test-form'); if (form) form.onsubmit = async event => {
    event.preventDefault();
    if (testFormSubmissionInProgress) return;
    testFormSubmissionInProgress = true;
    try {
    if (testName === 'Test PILOT' && !event.submitter?.dataset.pilotTheoryResult) return;
    if (isPilotTest && !document.querySelector('[data-pilot-license-check]')?.checked) { refreshPilotTheoryGate(); return; }
    if (isMotoTest && !event.submitter?.dataset.motoTheoryResult) return;
    if (isParachutismTest && !event.submitter?.dataset.parachutismTheoryResult) return;
    const wrong = wrongInputs.filter(item => item.checked).length;
    const limit = maxWrongForTest(testName, definition.maxWrong);
    if (event.submitter?.classList.contains('evaluation-verdict')) {
      if (event.submitter.classList.contains('evaluation-verdict-admitted') && !canUseAdmittedVerdict(wrong, limit)) {
        updateAdmittedVerdicts();
        return;
      }
      if (!startVerdictButtonCooldown(event.submitter, canAdmit)) return;
    }
    const result = isMedicalCertificate
      ? document.querySelector('#certificate-medical-status').value
      : isAdmissionTest && ['Admis', 'Respins'].includes(event.submitter?.dataset.admissionResult)
        ? event.submitter.dataset.admissionResult
        : isTestFailed(wrong, limit) ? 'Respins' : 'Admis';
    const member = directoryMembers.find(item => normalizeCallsign(item.callsign) === normalizeCallsign(candidateInput?.value));
    let submissionDetails = {};
    let status = 'Testul a fost înregistrat.';
    if (isApplicationTest) {
      const candidateName = ['#candidate-last-name', '#candidate-first-name']
        .map(selector => document.querySelector(selector).value.trim())
        .filter(Boolean)
        .join(' ');
      const candidateId = document.querySelector('#candidate-id').value.trim();
      const candidateCallsign = normalizeCallsign(document.querySelector('#candidate-callsign').value);
      const identityPhoto = document.querySelector('#candidate-document').files?.[0];
      const medicalSheetPhoto = document.querySelector('#candidate-medical-sheet').files?.[0];
      const drugTestPhoto = document.querySelector('#candidate-drug-test').files?.[0];
      const statusElement = document.querySelector('#candidate-document-status');
      if (!candidateName || !candidateId || !identityPhoto || !medicalSheetPhoto || !drugTestPhoto || (result === 'Admis' && !candidateCallsign)) {
        statusElement.textContent = 'Completează numele și ID-ul, încarcă buletinul, fișa medicală și drug-testul; callsign-ul este necesar la Admis.';
        statusElement.classList.add('error-text');
        return;
      }
      for (const id of ['candidate-document', 'candidate-medical-sheet', 'candidate-drug-test']) setCandidatePhotoStatus(id, 'loading', 'Se pregătește fotografia pentru trimitere...');
      try {
        const [identityImage, medicalSheetImage, drugTestImage] = await Promise.all([
          encodeIdentityPhoto(identityPhoto),
          encodeIdentityPhoto(medicalSheetPhoto),
          encodeIdentityPhoto(drugTestPhoto)
        ]);
        submissionDetails = { candidateName, candidateId, candidateCallsign, identityImage, medicalSheetImage, drugTestImage, testType: document.querySelector('#admission-type')?.value || 'Admitere' };
        for (const id of ['candidate-document', 'candidate-medical-sheet', 'candidate-drug-test']) setCandidatePhotoStatus(id, 'ready', 'Fotografie pregătită pentru trimitere.');
      } catch (error) {
        setCandidatePhotoStatus('candidate-document', 'error', error.message);
        statusElement.classList.add('error-text');
        return;
      }
    } else if (isMedicalCertificate) {
      const lastName = document.querySelector('#certificate-last-name').value.trim();
      const firstName = document.querySelector('#certificate-first-name').value.trim();
      const candidateId = document.querySelector('#certificate-id').value.trim();
      const phone = document.querySelector('#certificate-phone').value.trim();
      const hoursAccount = document.querySelector('#certificate-hours-account').value.trim();
      const hoursCharacter = document.querySelector('#certificate-hours-character').value.trim();
      const identityPhoto = document.querySelector('#certificate-document').files?.[0];
      const medicalSheetPhoto = document.querySelector('#certificate-medical-sheet').files?.[0];
      const statusElement = document.querySelector('#certificate-document-status');
      if (!lastName || !firstName || !candidateId || !phone || !hoursAccount || !hoursCharacter || !identityPhoto || !medicalSheetPhoto) {
        statusElement.textContent = 'Completează toate rubricile și încarcă buletinul și fișa medicală.';
        statusElement.classList.add('error-text');
        return;
      }
      try {
        const [identityImage, medicalSheetImage] = await Promise.all([encodeIdentityPhoto(identityPhoto), encodeIdentityPhoto(medicalSheetPhoto)]);
        submissionDetails = { lastName, firstName, candidateId, phone, hoursAccount, hoursCharacter, medicalStatus: result, identityImage, medicalSheetImage };
      } catch (error) {
        statusElement.textContent = error.message;
        statusElement.classList.add('error-text');
        return;
      }
    } else if (['Test ALS', 'Test SMULS', 'Test MOTO', 'Test PILOT', 'Test parașutiști'].includes(testName)) {
      const candidateCallsign = candidateInput?.value?.trim() || '';
      const candidateName = alsCandidateNameInput?.value?.trim() || '';
      if (!candidateCallsign || !candidateName) {
        candidateSummaryEl.textContent = 'Completează callsign-ul și numele candidatului.';
        candidateSummaryEl.classList.add('error-text');
        return;
      }
      submissionDetails = { candidateCallsign, candidateName };
    }
    if (isParachutismTest) {
      const practicalStage = document.querySelector('#parachutism-practical-stage');
      const stageFlow = document.querySelector('#evaluation-stage-flow');
      const reportParachutismResult = async finalResult => {
        practicalStage.querySelectorAll('button').forEach(button => { button.disabled = true; });
        stageFlow.querySelectorAll('button').forEach(button => { button.disabled = true; });
        const output = !practicalStage.hidden ? practicalStage : stageFlow;
        output.innerHTML = '<p class="muted">Se înregistrează rezultatul...</p>';
        try {
          const saved = await recordTestRun(testName, finalResult, submissionDetails);
          clearTestProgress(testName);
          const candidateCallsign = submissionDetails.candidateCallsign || '—';
          const candidateName = submissionDetails.candidateName || '—';
          const notificationStatus = saved.discordNotificationsSent ? 'Notificarea Discord a fost trimisă.' : `Notificarea Discord nu a fost trimisă. ${saved.discordNotificationError || ''}`;
          output.innerHTML = `<pre class="candidate-summary">Test: ${escapeHtml(displayTestName(testName))}\nCandidat: ${escapeHtml(candidateName)}\nCallsign: ${escapeHtml(candidateCallsign)}\nRezultat: ${finalResult}</pre><p class="muted">Testul a fost înregistrat. ${escapeHtml(notificationStatus)}</p>`;
        } catch (error) {
          output.innerHTML = `<p class="error-text">Rezultatul nu s-a putut înregistra: ${escapeHtml(error.message)}</p>`;
        }
      };
      const theoryResult = event.submitter.dataset.parachutismTheoryResult;
      form.hidden = true;
      if (theoryResult === 'Respins') {
        stageFlow.hidden = false;
        await reportParachutismResult('Respins');
        return;
      }
      if (wrongInputs.filter(item => item.checked).length > maxWrongForTest(testName, definition.maxWrong)) {
        form.hidden = false;
        return;
      }
      document.querySelector('.view-panel')?.classList.add('parachutism-stage-active');
      practicalStage.hidden = false;
      saveTestProgressStage(testName, 'parachutism-practical');
      practicalStage.scrollIntoView({ behavior: 'smooth', block: 'start' });
      practicalStage.querySelectorAll('[data-parachutism-final-result]').forEach(button => {
        button.onclick = async () => {
          await reportParachutismResult(button.dataset.parachutismFinalResult);
        };
      });
      return;
    }
    if (testName === 'Test PILOT' || isMotoTest || isSmulsTest) {
      const stageFlow = document.querySelector('#evaluation-stage-flow');
      const disableTheoryInputs = () => form.querySelectorAll('input,button').forEach(input => {
        input.disabled = true;
        if (input.matches('.evaluation-verdict')) input.dataset.verdictLocked = 'true';
      });
      const finishStagedTest = async finalResult => {
        stageFlow.querySelectorAll('button').forEach(button => { button.disabled = true; });
        stageFlow.innerHTML = '<p class="muted">Se înregistrează rezultatul...</p>';
        try {
          const saved = await recordTestRun(testName, finalResult, submissionDetails);
          clearTestProgress(testName);
          const candidate = candidateInput?.value?.trim() || '—';
          const candidateName = alsCandidateNameInput?.value?.trim() || '—';
          const notificationStatus = saved.discordNotificationsSent ? 'Notificarea Discord a fost trimisă.' : `Notificarea Discord nu a fost trimisă. ${saved.discordNotificationError || ''}`;
          stageFlow.innerHTML = `<pre class="candidate-summary">Test: ${escapeHtml(displayTestName(testName))}\nCandidat: ${escapeHtml(candidateName)}\nCallsign: ${escapeHtml(candidate)}\nRezultat: ${finalResult}</pre><p class="muted">Testul a fost înregistrat. ${escapeHtml(notificationStatus)}</p>`;
        } catch (error) {
          stageFlow.innerHTML = `<p class="error-text">Rezultatul nu s-a putut înregistra: ${escapeHtml(error.message)}</p>`;
        }
      };
      disableTheoryInputs();
      stageFlow.hidden = false;
      if (testName === 'Test PILOT') {
        form.hidden = true;
        form.closest('.view-panel')?.classList.add('pilot-stage-active');
        const theoryResult = event.submitter.dataset.pilotTheoryResult;
        const stages = window.MEDICAL_TESTS?.['Test PILOT']?.evaluationStages || definition.evaluationStages || [];
        const renderPilotStage = stageIndex => {
          const isFinalStage = stageIndex === stages.length - 1;
          const stage = stages[stageIndex];
          const verdicts = isFinalStage
            ? [{ result: 'Admis', text: 'Admis test Pilot' }, { result: 'Respins', text: 'Respins Test pilot' }]
            : [{ result: 'Admis', text: `Admis Proba ${stageIndex + 2}` }, { result: 'Respins', text: `Respins Proba ${stageIndex + 2}` }];
          stageFlow.replaceChildren();
          stageFlow.innerHTML = evaluationStageHtml(stage, verdicts);
          saveTestProgressStage(testName, 'pilot-stage', stageIndex);
          stageFlow.scrollIntoView({ behavior: 'smooth', block: 'start' });
          stageFlow.querySelectorAll('[data-evaluation-result]').forEach(button => button.onclick = async () => {
            if (button.dataset.evaluationResult === 'Respins') { await finishStagedTest('Respins'); return; }
            if (isFinalStage) { await finishStagedTest('Admis'); return; }
            renderPilotStage(stageIndex + 1);
          });
        };
        if (theoryResult === 'Respins') await finishStagedTest('Respins');
        else if (stages.length) renderPilotStage(0);
        else await finishStagedTest('Admis');
        return;
      }
      form.hidden = true;
      if (isMotoTest) {
        form.closest('.view-panel')?.classList.add('moto-stage-active');
        const theoryResult = event.submitter.dataset.motoTheoryResult;
        if (theoryResult === 'Respins') { await finishStagedTest('Respins'); return; }
        stageFlow.innerHTML = evaluationStageHtml(definition.practicalStage, [
          { result: 'Admis', text: 'Admis Proba 2' },
          { result: 'Respins', text: 'Respins Proba 2' }
        ]);
        saveTestProgressStage(testName, 'moto-practical');
        stageFlow.scrollIntoView({ behavior: 'smooth', block: 'start' });
        stageFlow.querySelectorAll('[data-evaluation-result]').forEach(button => button.onclick = async () => finishStagedTest(button.dataset.evaluationResult));
        return;
      }

      form.closest('.view-panel')?.classList.add('smuls-stage-active');
      if (result === 'Respins') { await finishStagedTest('Respins'); return; }
      stageFlow.innerHTML = smulsCaseListHtml(definition.cases, definition.descarcerationImages);
      saveTestProgressStage(testName, 'smuls-cases');
      stageFlow.scrollIntoView({ behavior: 'smooth', block: 'start' });
      stageFlow.querySelectorAll('[data-smuls-descarceration-result]').forEach(button => button.onclick = async () => {
        if (button.dataset.smulsDescarcerationResult === 'Respins') { await finishStagedTest('Respins'); return; }
        const routeImages = (definition.images || []).map(image => `<a class="test-image-link${image.inline ? ' test-image-preview' : ''}" href="${escapeHtml(image.url)}" target="_blank" rel="noopener">${image.inline ? `<img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.label || testName)}">` : escapeHtml(image.label || 'Deschide imaginea')}</a>`).join('');
        const offroadCard = evaluationStageHtml(definition.practicalStage, [
          { result: 'Admis', text: 'Admis test SMULS' },
          { result: 'Respins', text: 'Respins test SMULS' }
        ]);
        stageFlow.innerHTML = routeImages
          ? `<div class="smuls-offroad-layout"><div>${offroadCard}</div><aside class="test-map-column">${routeImages}</aside></div>`
          : offroadCard;
        saveTestProgressStage(testName, 'smuls-offroad');
        stageFlow.scrollIntoView({ behavior: 'smooth', block: 'start' });
        stageFlow.querySelectorAll('[data-evaluation-result]').forEach(resultButton => resultButton.onclick = async () => finishStagedTest(resultButton.dataset.evaluationResult));
      });
      return;
    }
    let certificateNumber = null;
    try {
      const saved = await recordTestRun(testName, result, submissionDetails);
      clearTestProgress(testName);
      if ((isApplicationTest || isMedicalCertificate || Object.hasOwn({ 'Test ALS': true, 'Test SMULS': true, 'Test MOTO': true, 'Test PILOT': true, 'Test parașutiști': true }, testName)) && !saved.discordNotificationsSent) status = `Rezultatul a fost salvat, dar notificările Discord nu au fost trimise. ${saved.discordNotificationError || 'Verifică setările webhook.'}`;
      if (isMedicalCertificate) {
        certificateNumber = saved.certificateNumber;
        if (saved.discordNotificationsSent) status = `Adeverința cu numărul ${certificateNumber} a fost trimisă.`;
      }
    }
    catch (error) { status = `Rezultatul a fost afișat, dar numărătoarea nu s-a salvat: ${error.message}`; }
    const isSpecialtyTest = ['Test ALS', 'Test SMULS', 'Test MOTO', 'Test PILOT', 'Test parașutiști'].includes(testName);
    const specialtySummary = isSpecialtyTest ? `Callsign: ${candidateInput.value.trim()}\nNume candidat: ${alsCandidateNameInput.value.trim()}\nRezultat: ${result}` : '';
    const summary = isApplicationTest ? admissionCandidateSummary(result) : isMedicalCertificate ? `D.M.L.S. - EVIDENTA MEDICA NR. ${certificateNumber || '—'}\nNume: ${document.querySelector('#certificate-last-name').value.trim()}\nPrenume: ${document.querySelector('#certificate-first-name').value.trim()}\nRezultat: ${result}` : specialtySummary || candidateSummary(member, result) || `Rezultat: ${result}`;
    form.innerHTML = `<pre class="candidate-summary">${escapeHtml(summary)}</pre><p class="muted">${escapeHtml(status)}</p>`;
    } finally {
      testFormSubmissionInProgress = false;
    }
  };
  const runner = document.querySelector('.test-runner');
  if (runner) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'primary'; button.textContent = 'Înregistrează testul susținut';
    const status = document.createElement('p'); status.className = 'muted';
    runner.append(button, status);
    button.onclick = async () => {
      button.disabled = true;
      try { await recordTestRun(testName); status.textContent = 'Testul a fost înregistrat.'; }
      catch (error) { status.textContent = error.message; button.disabled = false; }
    };
  }
  if (restoredProgress) {
    const panel = viewContent.querySelector('.view-panel');
    panel?.querySelectorAll('input[type="checkbox"],input[type="radio"],select').forEach(control => {
      control.dispatchEvent(new Event('change', { bubbles: true }));
    });
    candidateInput?.dispatchEvent(new Event('input', { bubbles: true }));
    restoreSavedStageUI = progress => {
    if (progress.stage === 'pilot-stage') {
      const form = document.querySelector('#test-form');
      const stageFlow = document.querySelector('#evaluation-stage-flow');
      const stages = window.MEDICAL_TESTS?.['Test PILOT']?.evaluationStages || definition.evaluationStages || [];
      if (form && stageFlow && stages.length) {
        form.hidden = true;
        form.querySelectorAll('input,button').forEach(input => { input.disabled = true; });
        panel?.classList.add('pilot-stage-active');
        stageFlow.hidden = false;
        const render = stageIndex => {
          const index = Math.min(Math.max(0, progress.stageIndex + (stageIndex || 0)), stages.length - 1);
          const isFinalStage = index === stages.length - 1;
          const stage = stages[index];
          const verdicts = isFinalStage
            ? [{ result: 'Admis', text: 'Admis test Pilot' }, { result: 'Respins', text: 'Respins Test pilot' }]
            : [{ result: 'Admis', text: `Admis Proba ${index + 2}` }, { result: 'Respins', text: `Respins Proba ${index + 2}` }];
          stageFlow.innerHTML = evaluationStageHtml(stage, verdicts);
          saveTestProgressStage(testName, 'pilot-stage', index);
          stageFlow.querySelectorAll('[data-evaluation-result]').forEach(button => button.onclick = async () => {
            if (button.dataset.evaluationResult === 'Respins' || isFinalStage) await finishRestoredStage(stageFlow, button.dataset.evaluationResult);
            else {
              progress.stageIndex = index + 1;
              render(0);
            }
          });
        };
        render(0);
      }
    } else if (progress.stage === 'moto-practical') {
      const form = document.querySelector('#test-form');
      const stageFlow = document.querySelector('#evaluation-stage-flow');
      if (form && stageFlow) {
        form.hidden = true;
        form.querySelectorAll('input,button').forEach(input => { input.disabled = true; });
        panel?.classList.add('moto-stage-active');
        stageFlow.hidden = false;
        stageFlow.innerHTML = evaluationStageHtml(definition.practicalStage, [
          { result: 'Admis', text: 'Admis Proba 2' },
          { result: 'Respins', text: 'Respins Proba 2' }
        ]);
        saveTestProgressStage(testName, 'moto-practical');
        stageFlow.querySelectorAll('[data-evaluation-result]').forEach(button => button.onclick = async () => finishRestoredStage(stageFlow, button.dataset.evaluationResult));
      }
    } else if (progress.stage === 'parachutism-practical') {
      const form = document.querySelector('#test-form');
      const practicalStage = document.querySelector('#parachutism-practical-stage');
      if (form && practicalStage) {
        form.hidden = true;
        panel?.classList.add('parachutism-stage-active');
        practicalStage.hidden = false;
        practicalStage.querySelectorAll('[data-parachutism-final-result]').forEach(button => button.onclick = async () => finishRestoredStage(practicalStage, button.dataset.parachutismFinalResult));
      }
    }
      restoreSavedTestStage(progress);
    };
    if (!candidateInput || !restoredProgress.stage) restoreSavedStageUI(restoredProgress);
  }
}
renderRows();
const modal = document.querySelector('#modal'); const callsignInput=document.querySelector('#callsign'); const memberResult=document.querySelector('#member-result'); const grantChecks=document.querySelector('#grant-checks');
function openAddModal(member) {
  if (!hasLeadershipCallsign(currentUser)) { alert('Doar callsign-urile 001–020 pot acorda acces.'); return; }
  modal.classList.add('open');
  callsignInput.value = member ? normalizeCallsign(member.callsign) : '';
  grantChecks.innerHTML = '';
  if (member) {
    selectedMembers = [{ ...member }];
    selectedGrantDraft = normalizeGrantBundle([...(member.grantedTests || []), ...docsAssignedTests(member)]);
    renderGrantChecks(catalog);
    memberResult.textContent = `${memberNameFor(member)} · ${normalizeCallsign(member.callsign)}`;
  } else { selectedMembers = []; selectedGrantDraft = []; memberResult.textContent = ''; lookupMember(); }
}
document.querySelector('#add-btn')?.addEventListener('click', () => openAddModal());
document.querySelector('#close-modal').onclick = () => modal.classList.remove('open');
modal.onclick = e => { if (e.target === modal) modal.classList.remove('open') };

// ===== Scoatere Tester =====
const removeModal = document.querySelector('#remove-modal');
const removeMemberSelect = document.querySelector('#remove-member-select');
const removeTestChecks = document.querySelector('#remove-test-checks');
const removeResult = document.querySelector('#remove-result');
function renderRemoveTestChecks() {
  const member = testers.find(item => normalizeCallsign(item.callsign) === normalizeCallsign(removeMemberSelect?.value || ''));
  const granted = member?.grantedTests || [];
  const automaticBundle = automaticTesterTests(member).length === coreTests.length;
  const hasTesterBundle = !automaticBundle && coreTests.every(test => granted.includes(test));
  const otherTests = granted.filter(test => !coreTests.includes(test));
  const removableTests = automaticBundle ? otherTests : granted;
  const testerOption = hasTesterBundle ? `<label><input type="checkbox" value="${TESTER_BUNDLE_KEY}"> Tester (admitere, transfer, adeverință)</label>` : '';
  const testOptions = removableTests.map(test => `<label><input type="checkbox" value="${escapeHtml(test)}"> ${escapeHtml(displayTestName(test))}</label>`).join('');
  removeTestChecks.innerHTML = automaticBundle && !otherTests.length
    ? '<p class="muted">Accesul Tester este automat pentru callsign-urile 200+ și nu poate fi retras din acest meniu.</p>'
    : `${testerOption}${testOptions}` || '<p class="muted">Acest tester nu are teste alocate.</p>';
  removeResult.textContent = member ? `Teste active: ${granted.length}` : '';
}
function openRemoveModal() {
  if (!hasLeadershipCallsign(currentUser)) { alert('Doar callsign-urile 001–020 pot retrage accesul.'); return; }
  if (!removeModal) return;
  removeMemberSelect.innerHTML = testers.map(member => `<option value="${escapeHtml(normalizeCallsign(member.callsign))}">${escapeHtml(memberNameFor(member))} · ${escapeHtml(normalizeCallsign(member.callsign))}</option>`).join('');
  removeTestChecks.innerHTML = '';
  removeResult.textContent = testers.length ? '' : 'Nu există testeri.';
  removeModal.classList.add('open');
  if (removeMemberSelect.options.length) renderRemoveTestChecks();
}
if (removeMemberSelect) removeMemberSelect.onchange = renderRemoveTestChecks;
document.querySelector('#close-remove-modal')?.addEventListener('click', () => removeModal.classList.remove('open'));
removeModal?.addEventListener('click', e => { if (e.target === removeModal) removeModal.classList.remove('open'); });
document.querySelector('#remove-btn')?.addEventListener('click', openRemoveModal);
document.querySelector('#confirm-remove-btn')?.addEventListener('click', async event => {
  const button = event.currentTarget;
  const member = testers.find(item => normalizeCallsign(item.callsign) === normalizeCallsign(removeMemberSelect?.value || ''));
  if (!member) { removeResult.textContent = 'Alege un tester din listă.'; return; }
  const selectedToRemove = [...removeTestChecks.querySelectorAll('input:checked')].map(input => input.value);
  const toRemove = selectedToRemove.flatMap(test => test === TESTER_BUNDLE_KEY ? coreTests : [test]);
  if (!toRemove.length) { removeResult.textContent = 'Bifează cel puțin un test de revocat.'; return; }
  button.disabled = true;
  try {
    const next = (member.grantedTests || []).filter(test => !toRemove.includes(test));
    const saved = await saveRemoteGrant(normalizeCallsign(member.callsign), next, false, member.discordId || '');
    const grant = saved?.grant || { ...member, grantedTests: next, updatedAt: new Date().toISOString() };
    const refreshed = await loadDirectory();
    const updated = testers.find(item => normalizeCallsign(item.callsign) === normalizeCallsign(member.callsign));
    if (updated) { updated.grantedTests = grant.grantedTests || next; updated.grantMode = grant.grantMode || 'override'; updated.updatedAt = grant.updatedAt; }
    else testers.push({ ...member, ...grant });
    saveTesters();
    renderRows();
    renderDashboardData();
    refreshCurrentView();
    removeModal.classList.remove('open');
    removeResult.textContent = '';
  } catch (error) { removeResult.textContent = error.message; }
  finally { button.disabled = false; }
});
let selectedMembers=[];
let selectedGrantDraft=[];
async function lookupMember() {
  const values = callsignInput.value.split(/[\s,;]+/).map(value => normalizeCallsign(value)).filter(Boolean);
  const uniqueValues = [...new Set(values)];
  if (!uniqueValues.length) { selectedMembers = []; selectedGrantDraft = []; memberResult.textContent = ''; grantChecks.innerHTML = ''; return; }
  const found = uniqueValues.map(normalized => {
    const member = directoryMembers.find(item => normalizeCallsign(item.callsign) === normalized && String(item.name || '').trim());
    const local = testers.find(item => normalizeCallsign(item.callsign) === normalized);
    if (!member) return { normalized, member: null };
    const grantMode = local?.grantMode || member.grantMode || '';
    const grantedTests = grantMode === 'override'
      ? (local?.grantMode === 'override' ? local.grantedTests : member.grantedTests)
      : normalizeGrantBundle([...(member.grantedTests || []), ...(local?.grantedTests || [])]);
    return { normalized, member: { ...member, ...local, callsign: normalized, name: member.name, functions: member.functions, grantMode, grantedTests: normalizeGrantBundle(grantedTests || []) } };
  });
  selectedMembers = found.filter(item => item.member).map(item => item.member);
  const missing = found.filter(item => !item.member).map(item => item.normalized);
  if (!selectedMembers.length) { selectedGrantDraft = []; memberResult.textContent = 'Niciun callsign valid găsit în lista departamentului.'; grantChecks.innerHTML = ''; return; }
  selectedGrantDraft = normalizeGrantBundle([...selectedMembers[0].grantedTests, ...docsAssignedTests(selectedMembers[0])]);
  memberResult.innerHTML = selectedMembers.map(member => `<span class="selected-member">${escapeHtml(memberNameFor(member))} · ${escapeHtml(normalizeCallsign(member.callsign))}</span>`).join('') + (missing.length ? `<span class="lookup-warning">Negăsite: ${escapeHtml(missing.join(', '))}</span>` : '');
  renderGrantChecks(catalog);
}
function renderGrantChecks(options) {
  const hasTesterBundle = coreTests.every(test => selectedGrantDraft.includes(test));
  const otherTests = options.filter(test => !coreTests.includes(test));
  grantChecks.innerHTML = `<button type="button" class="grant-preset" id="tester-preset">Preia testele din Docs</button><label><input type="checkbox" value="${TESTER_BUNDLE_KEY}" ${hasTesterBundle ? 'checked' : ''}> Tester (admitere, transfer, adeverință)</label>${otherTests.map(test => `<label><input type="checkbox" value="${escapeHtml(test)}" ${selectedGrantDraft.includes(test) ? 'checked' : ''}> ${escapeHtml(displayTestName(test))}</label>`).join('')}`;
  grantChecks.querySelectorAll('input[type="checkbox"]').forEach(input => input.onchange = () => {
    const checked = [...grantChecks.querySelectorAll('input:checked')].flatMap(item => item.value === TESTER_BUNDLE_KEY ? coreTests : [item.value]);
    selectedGrantDraft = normalizeGrantBundle(checked);
  });
  document.querySelector('#tester-preset').onclick = () => { const member = selectedMembers[0]; selectedGrantDraft = normalizeGrantBundle([...(member?.grantedTests || []), ...docsAssignedTests(member)]); renderGrantChecks(options); };
}
callsignInput.onchange=lookupMember;callsignInput.oninput=()=>{clearTimeout(window.lookupTimer);window.lookupTimer=setTimeout(lookupMember,350)};
document.querySelector('#invite-btn').onclick = async () => {
  if (!selectedMembers.length) { memberResult.textContent = 'Selectează cel puțin un membru existent.'; return; }
  const checked = [...grantChecks.querySelectorAll('input:checked')].map(input => input.value);
  const granted = normalizeGrantBundle(checked.flatMap(test => test === TESTER_BUNDLE_KEY ? coreTests : [test]));
  const withoutDiscord = selectedMembers.find(member => !member.discordId);
  if (withoutDiscord) { memberResult.textContent = `${memberNameFor(withoutDiscord)} nu are un Discord ID pe coloana T; nu i se poate salva accesul.`; return; }
  const button = document.querySelector('#invite-btn');
  button.disabled = true; button.textContent = 'Se salvează…';
  try {
    const savedGrants = await Promise.all(selectedMembers.map(async member => {
      const normalized = normalizeCallsign(member.callsign);
      const saved = await saveRemoteGrant(normalized, granted, false, member.discordId);
      const grant = saved?.grant || { discordId: member.discordId, callsign: normalized, grantedTests: granted, updatedAt: new Date().toISOString() };
      return { member, grant, normalized };
    }));
    savedGrants.forEach(({ member, grant, normalized }) => {
      const merged = { ...member, ...grant, grantedTests: grant.grantedTests || granted, name: member.name, callsign: normalized };
      const existing = testers.find(item => normalizeCallsign(item.callsign) === normalized);
      if (existing) Object.assign(existing, merged); else testers.push(merged);
    });
    saveTesters();
    renderRows();
    renderDashboardData();
    refreshCurrentView();
    modal.classList.remove('open');
  } catch (error) { memberResult.textContent = error.message || 'Salvarea a eșuat.'; }
  finally { button.disabled = false; button.innerHTML = 'Salvează accesul →'; }
};
viewContent.addEventListener('click', event => {
  const memberButton = event.target.closest('[data-activity-member]');
  if (memberButton && canViewAttendanceRooms(currentUser)) {
    const callsign = normalizeCallsign(memberButton.dataset.activityMember);
    const member = directoryMembers.find(item => normalizeCallsign(item.callsign) === callsign);
    if (member) openActivityMember(member);
    return;
  }
  if (event.target.closest('[data-back-to-activity]')) {
    const state = window.history.state || {};
    if (state.canReturnHistory) window.history.back();
    else navigateTo('activity', { push: false });
    return;
  }
  const button = event.target.closest('[data-statistics-member]');
  if (!button) return;
  if (!hasLeadershipCallsign(currentUser) && normalizeCallsign(currentUser?.callsign || currentUser?.callSign) !== normalizeCallsign(button.dataset.statisticsMember)) return;
  const member = testers.find(item => String(item.discordId || normalizeCallsign(item.callsign)) === button.dataset.statisticsMember);
  if (member) openTesterProfile(member, { previousView: 'statistics' });
});
const testFilterBtn = document.querySelector('#filter-btn');
const testFilterMenu = document.querySelector('#test-filter-menu');
function renderTestFilterMenu() {
  if (!testFilterMenu) return;
  const options = ['all', ...docsTesterFilters];
  const labels = { 'Test SMULS': 'S.M.U.L.S.', 'Test ALS': 'A.L.S.' };
  testFilterMenu.innerHTML = options.map(test => `<button type="button" class="test-filter-option ${activeTesterFilter === test ? 'active' : ''}" data-test-filter="${escapeHtml(test)}">${test === 'all' ? 'Toți testerii' : labels[test]}<em>${test === 'all' ? testers.length : testers.filter(member => memberCanGiveTest(member, test)).length}</em></button>`).join('');
  testFilterMenu.querySelectorAll('[data-test-filter]').forEach(option => { option.onclick = () => { activeTesterFilter = option.dataset.testFilter; if (testFilterBtn) testFilterBtn.textContent = activeTesterFilter === 'all' ? 'Filtrează după test ☷' : `${labels[activeTesterFilter]} ☷`; renderTestFilterMenu(); renderRows(); if (testFilterMenu) testFilterMenu.hidden = true; if (testFilterBtn) testFilterBtn.setAttribute('aria-expanded', 'false'); }; });
}
if (testFilterBtn) { testFilterBtn.onclick = event => { event.stopPropagation(); if (!testFilterMenu) return; testFilterMenu.hidden = !testFilterMenu.hidden; testFilterBtn.setAttribute('aria-expanded', String(!testFilterMenu.hidden)); if (!testFilterMenu.hidden) renderTestFilterMenu(); }; }
const VERDICT_COOLDOWN_MS = 15000;
let lastVerdictPressAt = 0;
document.addEventListener('click', event => {
  const button = event.target.closest?.('.view-panel button');
  if (!button || button.disabled || !/^(admis|respins|finalizeaz)/i.test(button.textContent.trim())) return;
  const remaining = lastVerdictPressAt + VERDICT_COOLDOWN_MS - Date.now();
  if (remaining > 0) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const note = document.querySelector('.verdict-cooldown-note') || Object.assign(document.createElement('div'), { className: 'verdict-cooldown-note', role: 'status' });
    note.textContent = `Așteaptă ${Math.ceil(remaining / 1000)} secunde până la următoarea apăsare.`;
    document.body.append(note);
    clearTimeout(note.hideTimer);
    note.hideTimer = setTimeout(() => note.remove(), 2500);
    return;
  }
  lastVerdictPressAt = Date.now();
}, true);
document.addEventListener('click', event => { if (testFilterMenu && !testFilterMenu.hidden && !document.querySelector('#test-filter')?.contains(event.target)) { testFilterMenu.hidden = true; testFilterBtn?.setAttribute('aria-expanded', 'false'); } });
document.addEventListener('paste', event => {
  const target = window.activePhotoPasteTarget;
  if (!target?.isConnected || !target.matches('[data-paste-for]')) return;
  const imageItem = [...(event.clipboardData?.items || [])].find(item => item.type.startsWith('image/'));
  const file = imageItem?.getAsFile();
  if (!file) return;
  const fieldId = target.dataset.pasteFor;
  const fileInput = document.querySelector(`#${CSS.escape(fieldId)}`);
  if (!fileInput) return;
  event.preventDefault();
  const transfer = new DataTransfer();
  transfer.items.add(file);
  fileInput.files = transfer.files;
  fileInput.dispatchEvent(new Event('change', { bubbles: true }));
});
testerGroups?.addEventListener('click', event => { const button = event.target.closest('[data-member-menu]'); if (!button) return; const member = testers.find(item => normalizeCallsign(item.callsign) === button.dataset.memberMenu); if (member) { selectedMember = member; openAddModal(member); } }); rows?.addEventListener('click', event => { const button = event.target.closest('[data-member-menu]'); if (!button) return; const member = testers.find(item => normalizeCallsign(item.callsign) === button.dataset.memberMenu); if (member) { selectedMember = member; openAddModal(member); } }); document.querySelector('#brand-settings').onclick = () => navigateTo('overview'); document.querySelector('#profile-settings').onclick = () => navigateTo('settings');
document.querySelector('#theme-nav-search').addEventListener('keydown', event => {
  if (event.key !== 'Enter') return;
  const query = event.currentTarget.value.trim().toLocaleLowerCase('ro-RO');
  if (!query) return;
  const destination = [...document.querySelectorAll('.sidebar .nav-item[data-view]')]
    .find(button => !button.hidden && button.textContent.toLocaleLowerCase('ro-RO').includes(query));
  if (destination) {
    destination.click();
    event.currentTarget.value = '';
    event.currentTarget.blur();
  }
});
const themePickerToggle = document.querySelector('#profile-theme-toggle');
const themePicker = document.querySelector('#profile-theme-picker');
themePickerToggle.addEventListener('click', () => {
  if (!currentUser?.discordId) return;
  const isOpening = themePicker.hidden;
  themePicker.hidden = !isOpening;
  themePickerToggle.setAttribute('aria-expanded', String(isOpening));
});
themePicker.addEventListener('click', event => {
  const option = event.target.closest('[data-theme-choice]');
  if (!option || !currentUser?.discordId) return;
  const nextTheme = option.dataset.themeChoice;
  if (![STANDARD_THEME, ECLIPSE_THEME, CHRISTMAS_THEME].includes(nextTheme)) return;
  try {
    localStorage.setItem(themeStorageKey(currentUser), JSON.stringify(nextTheme));
    applyUserTheme(currentUser, nextTheme);
    refreshCurrentView();
    themePicker.hidden = true;
    themePickerToggle.setAttribute('aria-expanded', 'false');
    themePickerToggle.focus();
    document.querySelector('#profile-theme-status').textContent = '';
  } catch (error) {
    console.error('Preferința pentru temă nu a putut fi salvată:', error);
    const status = document.querySelector('#profile-theme-status');
    if (status) status.textContent = 'Tema nu a putut fi salvată.';
  }
});
document.addEventListener('click', event => {
  if (themePicker.hidden || themePicker.contains(event.target) || themePickerToggle.contains(event.target)) return;
  themePicker.hidden = true;
  themePickerToggle.setAttribute('aria-expanded', 'false');
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || themePicker.hidden) return;
  themePicker.hidden = true;
  themePickerToggle.setAttribute('aria-expanded', 'false');
  themePickerToggle.focus();
});
viewContent.addEventListener('click', event => {
  const button = event.target.closest('[data-member-profile]');
  if (!button || !hasLeadershipCallsign(currentUser)) return;
  const member = testers.find(item => normalizeCallsign(item.callsign) === button.dataset.memberProfile);
  if (member) openTesterProfile(member);
});
document.querySelector('#admin-add-tester').addEventListener('click', () => openAddModal());
document.querySelector('#admin-remove-tester').addEventListener('click', () => openRemoveModal());
document.querySelector('#admin-reset-tests').addEventListener('click', resetAllTestCounts);
document.querySelector('#admin-import-lifetime-tests').addEventListener('click', importLifetimeTestCounts);
document.querySelector('#admin-settings').addEventListener('click', () => navigateTo('settings'));
document.querySelector('#admin-bugfix')?.addEventListener('click', () => navigateTo('bugfix'));
viewContent.addEventListener('click', event => {
  const button = event.target.closest('[data-member-functions]');
  if (!button || !hasLeadershipCallsign(currentUser)) return;
  const member = departmentMembers.find(item => item.discordId === button.dataset.memberFunctions);
  if (member) openMemberFunctionsModal(member);
});
document.querySelector('#close-member-functions-modal').addEventListener('click', () => document.querySelector('#member-functions-modal').classList.remove('open'));
document.querySelector('#member-functions-modal').addEventListener('click', event => {
  if (event.target === event.currentTarget) event.currentTarget.classList.remove('open');
});
document.querySelector('#save-member-functions').addEventListener('click', saveMemberFunctions);
document.querySelector('#use-docs-functions').addEventListener('click', useDocsMemberFunctions);
document.querySelector('#brand-settings').onclick = () => navigateTo('overview'); document.querySelector('#profile-settings').onclick = () => navigateTo('settings');
const labels = { overview: 'Profilul tău', testers: 'Testerii departamentului', members: 'Membri', statistics: 'Statistica Teste', cooldowns: 'Cooldown-uri', bonuses: 'Bonusuri', 'advent-calendar': 'Advent Calendar', attendance: 'Pontaje', 'active-attendance': 'Pontaje active', activity: 'Evidență activitate', guide: 'Ghid Spital', 'certifica-trusa': 'Certificat Trusa', settings: 'Setări', bugfix: 'BUG FIXER' };
function navigateTo(view, { push = true } = {}) {
  if (view === 'bonuses' && !hasLeadershipCallsign(currentUser)) view = 'overview';
  if (view === 'advent-calendar' && !currentUser?.discordId) view = 'overview';
  if (view === 'certifica-trusa' && !hasLeadershipCallsign(currentUser)) view = 'overview';
  if (view === 'bugfix' && !hasLeadershipCallsign(currentUser)) view = 'overview';
  if (view === 'attendance' && !currentUser?.discordId) view = 'overview';
  if (view === 'active-attendance' && !canViewAttendanceRooms(currentUser)) view = 'overview';
  if (view === 'activity' && !canViewAttendanceRooms(currentUser)) view = 'overview';
  if (view === 'guide' && !canViewGuide(currentUser)) view = 'overview';
  if (view === 'testers' && !canViewTestersRoom(currentUser)) view = 'overview';
  if (view === 'cooldowns' && !canAccessCooldowns(currentUser)) view = 'overview';
  if (!labels[view]) return;
  navigationRevision += 1;
  document.body.classList.remove('smuls-background-mode');
  document.body.classList.remove('als-background-mode');
  document.body.classList.remove('admission-background-mode');
  document.body.classList.remove('transfer-background-mode');
  document.body.classList.remove('moto-background-mode');
  document.body.classList.remove('pilot-background-mode');
  document.body.classList.remove('adeverinta-background-mode');
  document.body.classList.remove('parasutism-background-mode');
  if (push && window.history.state?.view !== view) window.history.pushState({ view }, '', `#${view}`);
  else if (!push && (window.history.state?.view !== view || window.location.hash !== `#${view}`)) window.history.replaceState({ view }, '', `#${view}`);
  saveActiveRoute({ view });
  renderAvailableTestsSubmenu();
  document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.view === view || (view === 'certifica-trusa' && item.id === 'available-tests-toggle')));
  document.querySelector('#page-label').textContent = labels[view];
  document.querySelector('#section-label').textContent = 'Panel Medici';
  document.querySelector('.sidebar').classList.remove('open');
  renderView(view);
  if (view === 'overview') loadOwnActivityEntries();
}
document.querySelectorAll('[data-view]').forEach(btn => btn.addEventListener('click', () => navigateTo(btn.dataset.view)));
document.querySelector('#guide-submenu')?.addEventListener('click', event => {
  const button = event.target.closest('[data-guide-section]');
  if (!button) return;
  const sections = guideSections.length ? guideSections : GUIDE_SECTIONS;
  if (!guideContentPromise) loadGuideContent();
  selectedGuideSection = sections.some(([key]) => key === button.dataset.guideSection) ? button.dataset.guideSection : 'introducere';
  if (window.history.state?.view !== 'guide') navigateTo('guide');
  else {
    viewContent.innerHTML = renderGuideView();
    renderGuideSubmenu();
  }
});
viewContent.addEventListener('click', event => {
  const retryButton = event.target.closest('[data-guide-retry]');
  if (!retryButton) return;
  guideContentPromise = null;
  guideLoadError = '';
  viewContent.innerHTML = renderGuideView();
});
const availableTestsToggle = document.querySelector('#available-tests-toggle');
const availableTestsSubmenu = document.querySelector('#available-tests-submenu');
availableTestsToggle.addEventListener('click', () => {
  const expanded = availableTestsToggle.getAttribute('aria-expanded') === 'true';
  availableTestsToggle.setAttribute('aria-expanded', String(!expanded));
  availableTestsSubmenu.hidden = expanded;
});
availableTestsSubmenu.addEventListener('click', event => {
  if (event.target.closest('[data-certifica-trusa]')) return navigateTo('certifica-trusa');
  const button = event.target.closest('[data-available-test]');
  if (button) openTest(button.dataset.availableTest);
});
window.addEventListener('popstate', event => {
  if (!currentUser) return;
  if (event.state?.view === 'test' && event.state.testName) return openTest(event.state.testName, { push: false, previousView: event.state.previousView });
  if (event.state?.view === 'activity-member') {
    const member = directoryMembers.find(item => normalizeCallsign(item.callsign) === event.state.callsign);
    return member ? openActivityMember(member, { push: false, previousView: event.state.previousView }) : navigateTo('activity', { push: false });
  }
  if (event.state?.view === 'tester-profile') {
    const member = testers.find(item => normalizeCallsign(item.callsign) === event.state.callsign) || directoryMembers.find(item => normalizeCallsign(item.callsign) === event.state.callsign);
    return member ? openTesterProfile(member, { push: false }) : navigateTo('testers', { push: false });
  }
  navigateTo(event.state?.view || 'overview', { push: false });
});
window.addEventListener('hashchange', () => {
  if (!currentUser || window.location.hash.startsWith('#test-')) return;
  const activityMemberMatch = window.location.hash.match(/^#activity-member-(.+)$/);
  if (activityMemberMatch) {
    let callsign;
    try { callsign = normalizeCallsign(decodeURIComponent(activityMemberMatch[1])); }
    catch { return navigateTo('activity', { push: false }); }
    const member = directoryMembers.find(item => normalizeCallsign(item.callsign) === callsign);
    if (member) openActivityMember(member, { push: false, previousView: 'activity' });
    else navigateTo('activity', { push: false });
    return;
  }
  const memberProfileMatch = window.location.hash.match(/^#tester-profile-(.+)$/);
  if (memberProfileMatch) {
    const callsign = decodeURIComponent(memberProfileMatch[1]);
    const member = testers.find(item => normalizeCallsign(item.callsign) === callsign) || directoryMembers.find(item => normalizeCallsign(item.callsign) === callsign);
    if (member) openTesterProfile(member, { push: false });
    else navigateTo('testers', { push: false });
    return;
  }
  const view = window.location.hash.slice(1);
  navigateTo(labels[view] ? view : 'overview', { push: false });
});
document.querySelector('.mobile-menu').onclick = () => document.querySelector('.sidebar').classList.toggle('open');
window.setInterval(() => { markPresence(); renderRows(); }, 30000);
window.setInterval(sendPresence, 5 * 60 * 1000);
window.setInterval(async () => { if (!currentUser) return; try { await loadDirectory(); await loadRemoteGrants(); } catch { /* următoarea sincronizare va reîncerca */ } }, 60*60*1000);
const profileDateFormatter = new Intl.DateTimeFormat('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Bucharest' });
const romaniaTimeFormatter = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Bucharest' });
function updateProfileDateTime() {
  const now = new Date();
  document.querySelector('#today-label').textContent = profileDateFormatter.format(now).toUpperCase();
  const localTime = document.querySelector('#local-time');
  localTime.dateTime = now.toISOString();
  localTime.textContent = romaniaTimeFormatter.format(now);
}
updateProfileDateTime();
window.setInterval(updateProfileDateTime, 1000);

// Fluxul OAuth: Discord redirecționează înapoi cu ?code=..., apoi codul este trimis server-side către API-ul Vercel.
const authScreen=document.querySelector('#auth-screen');
const appShell=document.querySelector('#app-shell');
const authError=document.querySelector('#auth-error');
const AUTH_API_ENDPOINT='/api/auth/discord';
const LOGIN_ENDPOINT='/api/auth/login';
const AUTH_STORAGE_KEY='medici-auth';
const AUTH_SCHEMA_VERSION=6;
const AUTH_TTL=30*24*60*60*1000;
// ===== BANDAL TEMPORAR PENTRU TESTARE =====
// Set to true only for a local preview; production uses Discord authentication.
const DEV_LOGIN_ENABLED=['localhost','127.0.0.1','[::1]'].includes(window.location.hostname);
const DEV_LOGIN_USER={ id:'DEV-001', discordId:'0', name:'Tester Local', displayName:'Tester Local', callsign:'M-001', callSign:'M-001', csNum:1, rank:'Medic Inspector', dept:'Departamentul Medical', functions:'TESTER', isLeadership:true, isConducere:true, accessLevel:'leadership', gradeGroup:'leadership', allowedTests:[...coreTests,...specialtyTests], eligibleSpecializations:[], grantedTests:[...coreTests,...specialtyTests], avatar:null };
// ===== SFÂRȘIT BANDAL =====
const PRESENCE_KEY='medici-presence';
function markPresence() { if (!currentUser?.discordId) return; const presence = readStored(PRESENCE_KEY, {}); presence[currentUser.discordId] = Date.now(); localStorage.setItem(PRESENCE_KEY, JSON.stringify(presence)); }
async function sendPresence() { if (!currentUser?.discordId) return; try { const response = await fetch('/api/access/requester', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ discordId: currentUser.discordId }) }); const identity = await response.json(); if (!response.ok || identity.discordId !== currentUser.discordId) return; await fetch('/api/access/presence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ discordId: identity.discordId }) }).catch(() => {}); } catch {} }
window.addEventListener('storage', event => { if (event.key === PRESENCE_KEY) { renderRows(); refreshCurrentView(); } });
function initialsFrom(name='User'){return name.split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase()}
/** @param {any} user @returns {{name:string, callsign:string}} */
function setWelcomeHeader(user){
  const callsign = normalizeCallsign(user.callsign || user.callSign);
  user.callsign = callsign;
  renderProfileData();
  return { name: user.name || user.displayName || 'Utilizator', callsign };
}
/** @param {any} user @returns {void} */
function setVisibilityPermissions(user){
  const leadership = hasLeadershipCallsign(user);
  const addBtn = document.querySelector('#add-btn');
  const removeBtn = document.querySelector('#remove-btn');
  const profileSettingsButton = document.querySelector('#profile-settings');
  const adventCalendarNav = document.querySelector('#advent-calendar-nav');
  if (adventCalendarNav) adventCalendarNav.hidden = !currentUser?.discordId;
  const callsign = callsignNumber(user?.csNum || user?.callsign || user?.callSign);
  const adminPanel = document.querySelector('#admin-panel');
  document.querySelector('#overview-view')?.classList.toggle('admin-dashboard', callsign >= 1 && callsign <= 20);
  if (addBtn) addBtn.hidden = !leadership;
  if (removeBtn) removeBtn.hidden = !leadership;
  if (profileSettingsButton) profileSettingsButton.hidden = callsign < 1 || callsign > 20;
  if (adminPanel) adminPanel.hidden = callsign < 1 || callsign > 20;
  const sectionLabel = document.querySelector('#section-label');
  if (sectionLabel) sectionLabel.textContent = 'Panel Medici';
}
/** @param {Member} user @returns {void} */
function setStats(user){
  const stat = document.querySelector('.stat-card:nth-child(2) strong');
  if (stat) stat.textContent = allowedForUser(user).length;
}
/** @param {Member} user @returns {void} */
function applyUser(user){
  currentUser = user;
  applyUserTheme(user);
  setWelcomeHeader(user); setVisibilityPermissions(user); setStats(user); renderAvailableTestsSubmenu();
}
function showAuthError(message){authError.textContent=message;authError.classList.add('show')}
async function enterApp(user) {
  const requestedRoute = routeFromLocation(window.location.hash) || validSavedRoute(readStored(activeRouteStorageKey(user), null));
  const requestedActivityCallsign = requestedRoute?.view === 'activity-member' ? requestedRoute.callsign : '';
  const requestedProfileCallsign = requestedRoute?.view === 'tester-profile' ? requestedRoute.callsign : '';
  const requestedTestName = requestedRoute?.view === 'test' ? requestedRoute.testName : '';
  const requestedView = labels[requestedRoute?.view] ? requestedRoute.view : '';
  const hasRequestedRoute = Boolean(requestedActivityCallsign || requestedProfileCallsign || requestedTestName || requestedView);
  if (!hasRequestedRoute) window.history.replaceState({ view: 'overview' }, '', `${window.location.pathname}#overview`);
  applyUser(user);
  markPresence();
  sendPresence();
  authScreen.style.display = 'none';
  appShell.classList.add('ready');
  if (requestedTestName && allowedForUser(currentUser).includes(requestedTestName)) {
    openTest(requestedTestName, { push: false, previousView: requestedRoute.previousView || 'overview' });
  } else {
    navigateTo(requestedView || 'overview', { push: false });
  }
  const initialNavigationRevision = navigationRevision;
  try {
    await fetchGlobalTestDefinitions();
    await loadDirectory();
    await loadRemoteGrants();
    if (requestedActivityCallsign && canViewAttendanceRooms(currentUser)) await loadActivityEntries();
    else await loadOwnActivityEntries();
    if (navigationRevision !== initialNavigationRevision) return;
    if (requestedActivityCallsign && canViewAttendanceRooms(currentUser)) {
      const member = directoryMembers.find(item => normalizeCallsign(item.callsign) === requestedActivityCallsign);
      if (member) openActivityMember(member, { push: false, previousView: requestedRoute.previousView || 'activity' });
      else navigateTo('activity', { push: false });
    } else if (requestedProfileCallsign) {
      const member = testers.find(item => normalizeCallsign(item.callsign) === requestedProfileCallsign) || directoryMembers.find(item => normalizeCallsign(item.callsign) === requestedProfileCallsign);
      if (member) openTesterProfile(member, { push: false, previousView: requestedRoute.previousView || 'testers' });
      else navigateTo('testers', { push: false });
    } else if (requestedTestName && allowedForUser(currentUser).includes(requestedTestName)) {
      const previousView = requestedRoute.previousView || (window.history.state?.view === 'test' ? window.history.state.previousView : 'overview');
      openTest(requestedTestName, { push: false, previousView });
    } else if (labels[requestedView]) {
      navigateTo(requestedView, { push: false });
    } else if (requestedTestName) {
      navigateTo('overview', { push: false });
    }
  } catch (error) {
    setSyncDetail('Sincronizarea a eșuat');
    console.error(error);
  }
}
const accessError = new URLSearchParams(window.location.search).get('access');
if (accessError === 'denied') showAuthError('Contul Discord nu există în lista departamentului.');
if (accessError === 'error') showAuthError('Autentificarea Discord nu a putut fi finalizată.');
async function exchangeCallbackCode(){
  const params=new URLSearchParams(window.location.search); const code=params.get('code');
  if(params.get('error')) throw new Error('Autentificarea Discord a fost anulată.');
  if(!code) return null;
  const response=await fetch(AUTH_API_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})});
  const payload=await response.json(); if(!response.ok||!payload.success||!payload.user) throw new Error(payload.error==='not_found'?'Discord ID-ul nu există în lista departamentului.':'Verificarea autentificării a eșuat.');
  const stored={version:AUTH_SCHEMA_VERSION,user:payload.user,expiresAt:Date.now()+AUTH_TTL}; localStorage.setItem(AUTH_STORAGE_KEY,JSON.stringify(stored));
  window.history.replaceState({},document.title,window.location.pathname); return payload.user;
}
function cachedUserWithinSession(cached, now = Date.now()) {
  return cached?.version === AUTH_SCHEMA_VERSION && cached?.user?.discordId && Number(cached.expiresAt) > now ? cached.user : null;
}
async function readConfirmedUser() {
  const response = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' });
  const payload = await response.json().catch(() => null);
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Verificarea sesiunii nu este disponibilă momentan.');
  if (!payload?.authorized || !payload.user?.discordId) return null;
  const user = payload.user;
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({version:AUTH_SCHEMA_VERSION,user,expiresAt:Date.now()+AUTH_TTL}));
  return user;
}
async function startSession(){
  if(DEV_LOGIN_ENABLED){ return enterApp({ ...DEV_LOGIN_USER }); }
  try{
    const callbackUser=await exchangeCallbackCode(); if(callbackUser) return enterApp(callbackUser);
    const user=await readConfirmedUser();
    if(user) return enterApp(user);
    localStorage.removeItem(AUTH_STORAGE_KEY); throw new Error('not-authorized');
  }catch(error){appShell.classList.remove('ready');const message=error.message==='not-authorized'?'Conectează-te cu Discord pentru a verifica accesul.':error.message;showAuthError(message)}
}
const discordLoginBtn = document.querySelector('#discord-login');
if (discordLoginBtn) {
  if (DEV_LOGIN_ENABLED) {
    document.querySelector('.auth-card h1').textContent = 'Intră pe site';
    document.querySelector('.auth-copy').textContent = 'Accesează site-ul fără conectare Discord.';
    document.querySelector('.auth-note').hidden = true;
    discordLoginBtn.innerHTML = 'Intră pe site <span>→</span>';
    discordLoginBtn.onclick = () => enterApp({ ...DEV_LOGIN_USER });
  } else {
    discordLoginBtn.onclick = () => { window.location.href = LOGIN_ENDPOINT; };
  }
}
startSession();
// ===== Deconectare din profil =====
function clearLocalSession() {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    fetch('/api/auth/logout', { method: 'POST', headers: { 'Sec-Fetch-Site': 'same-origin' }, credentials: 'same-origin' }).catch(() => {});
    const presence = readStored(PRESENCE_KEY, {});
    if (currentUser?.discordId) {
      delete presence[currentUser.discordId];
      localStorage.removeItem(activeRouteStorageKey(currentUser));
    }
    localStorage.setItem(PRESENCE_KEY, JSON.stringify(presence));
  } catch (error) {
    console.error('Sesiunea locală nu a putut fi ștearsă:', error);
  }
}
function signOutOfSite() {
  clearLocalSession();
  currentUser = null;
  document.body.classList.remove('eclipse-theme');
  document.body.classList.remove('christmas-theme');
  appShell.classList.remove('ready');
  viewContent.hidden = true;
  authError.classList.remove('show');
  authScreen.style.display = '';
  window.history.replaceState({}, document.title, window.location.pathname);
}
const logoutButton = document.querySelector('#logout-button');
if (logoutButton) {
  logoutButton.onclick = () => {
    if (window.confirm('Te deconectezi de pe site?')) signOutOfSite();
  };
}

// ===== Vizualizator de imagini pentru testele cu fotografii =====
/** @type {string} */
var IMAGE_VIEWER_TRIGGER_SELECTOR = '.view-panel img:not(.test-corner-logo)';
var imageViewer = document.querySelector('#image-viewer');
var imageViewerImage = document.querySelector('#image-viewer-image');
var imageViewerClose = document.querySelector('#image-viewer-close');
function openImageViewer(src, alt) {
  if (!imageViewer || !imageViewerImage || !src) return;
  imageViewerImage.src = src;
  imageViewerImage.alt = alt || 'Imagine mărită';
  imageViewer.hidden = false;
  document.body.classList.add('image-viewer-open');
}
function closeImageViewer() {
  if (!imageViewer) return;
  imageViewer.hidden = true;
  imageViewerImage.removeAttribute('src');
  document.body.classList.remove('image-viewer-open');
}
if (imageViewer) {
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const imageLink = event.target.closest('a.test-image-link');
    if (imageLink) {
      event.preventDefault();
      const innerImage = imageLink.querySelector('img');
      openImageViewer(innerImage?.currentSrc || innerImage?.src || imageLink.getAttribute('href'), innerImage?.alt || imageLink.textContent.trim());
      return;
    }
    const testImage = event.target.closest(IMAGE_VIEWER_TRIGGER_SELECTOR);
    if (!testImage || testImage.closest('[data-paste-for]')) return;
    event.preventDefault();
    openImageViewer(testImage.currentSrc || testImage.src, testImage.alt);
  }, true);
  imageViewer.addEventListener('click', event => { if (event.target === imageViewer) closeImageViewer(); });
  if (imageViewerClose) imageViewerClose.onclick = closeImageViewer;
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !imageViewer.hidden) closeImageViewer(); });
}
