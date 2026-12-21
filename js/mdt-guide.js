(() => {
  const MDT_GUIDE_SECTIONS = [
    ['introducere', 'Introducere & Cuprins', 'Notă importantă și structura completă a noului MDT.'],
    ['acces-mdt', '1. Definiția & Accesarea MDT', 'Tasta DELETE, achiziția tabletei și chatul integrat.'],
    ['dashboard', '2. Interfața Principală', 'Notificări, Overview, Activitate, Hartă și Acțiuni Rapide.'],
    ['dispecerat', '3. Dispecerat & Echipaje', 'Formarea echipajelor, apeluri 112 și reguli de alocare.'],
    ['harta-live', '4. Harta Live', 'Monitorizarea echipajelor, apelurilor active și legendă.'],
    ['cautare', '5. Căutare Pacienți & Fișe', 'Sintaxă rapidă de căutare și conținutul fișei pacientului.'],
    ['fise-interventie', '6. Fișe de Intervenție', 'Teren, Consultație, Control, pași, reguli și Operație Facială.'],
    ['certificate', '7. Certificate & Port-Armă', 'Filtre, examinări, aviz port-armă și test psihologic.'],
    ['consult-farmacie', '8. Consult & Stresocalmin', 'Stetoscop, doze medicamente, gips și notă medicală.'],
    ['personal-pontaj', '9. Personal, Pontaj & Conducere', 'Norma minimă zilnică, atribuții administrative și cooldown.'],
    ['explicatii-foto', '📸 Explicații Foto', 'Capturile sunt integrate în secțiunile relevante ale ghidului.']
  ];

  const mdtScreenshot = (file, alt, caption) => `
    <figure class="mdt-guide-figure">
      <a class="mdt-guide-image-link" href="/assets/mdt-guide/${file}" aria-label="Mărește captura: ${alt}">
        <img src="/assets/mdt-guide/${file}" alt="${alt}" loading="lazy" decoding="async">
      </a>
      <figcaption>${caption}</figcaption>
    </figure>
  `;

  const SECTION_BODY = {
    introducere: `
      <div class="mdt-callout mdt-callout-warning">
        <span class="mdt-callout-ico" aria-hidden="true">⚠️</span>
        <div>
          <strong>Notă importantă</strong>
          <p>Noul MDT (Mobile Data Terminal) al medicilor a fost refăcut complet de la zero. Datele și fișele din vechiul MDT nu se transferă în cel nou, iar departamentele, certificările și callsign-urile trebuie configurate din nou pentru toți utilizatorii.</p>
        </div>
      </div>
      <div class="mdt-toc-grid">
        ${MDT_GUIDE_SECTIONS.slice(1).map(([id, title, desc]) => `
          <button type="button" class="mdt-toc-card" data-mdt-section="${id}">
            <strong>${title}</strong>
            <span>${desc}</span>
          </button>
        `).join('')}
      </div>
    `,
    'acces-mdt': `
      <div class="mdt-callout mdt-callout-info">
        <span class="mdt-callout-ico" aria-hidden="true">💻</span>
        <div>
          <strong>Ce este sistemul MDT?</strong>
          <p>MDT (Mobile Data Terminal) reprezintă terminalul informatic securizat și baza de date mobilă a spitalului, esențială pentru desfășurarea activităților medicale pe teren și la sediu.</p>
        </div>
      </div>
      <div class="mdt-card-grid">
        <article class="mdt-card">
          <h3><span class="mdt-badge">TASTĂ</span> Tasta de deschidere</h3>
          <p>Apasă tasta <strong>DELETE</strong> atunci când ești în tură (<strong>ON-DUTY</strong>) și ai tableta asupra ta.</p>
        </article>
        <article class="mdt-card">
          <h3><span class="mdt-badge">ECHIPAMENT</span> Achiziție tabletă</h3>
          <p>Tableta MDT poate fi cumpărată din magazinul de echipament al spitalului la prețul de <strong>2.500$</strong>.</p>
        </article>
        <article class="mdt-card mdt-card-wide">
          <h3><span class="mdt-badge">COMUNICARE</span> Chat intern</h3>
          <p>Comanda <code>/m</code> a fost eliminată. Chatul medicilor este acum integrat direct în MDT și mesajele apar și în chatul din joc, împreună cu numele canalului.</p>
          ${mdtScreenshot('chat.png', 'Captură MDT cu chatul spitalului, canalele și lista membrilor.', 'Chat: selectarea canalelor, mesajelor și listei membrilor.')}
        </article>
      </div>
    `,
    dashboard: `
      <p class="mdt-lead">Pe prima pagină (<strong>Dashboard</strong>) găsești o privire de ansamblu asupra activității medicale:</p>
      <div class="mdt-card-grid">
        <article class="mdt-card">
          <h3>🔔 Notificări <small>(dreapta-sus)</small></h3>
          <p>Iconița clopoțelului afișează notificările generale și apelurile recente.</p>
        </article>
        <article class="mdt-card">
          <h3>📊 Overview</h3>
          <p>Afișează numărul de apeluri active, pacienții tratați și medicii aflați <strong>ON-DUTY</strong>.</p>
        </article>
        <article class="mdt-card">
          <h3>⏱ Activitate</h3>
          <p>Poți urmări statisticile tale din ultima săptămână (ore petrecute pe pontaj, fișe completate și certificate emise).</p>
        </article>
        <article class="mdt-card">
          <h3>🗺 Harta <small>(stânga-jos)</small></h3>
          <p>Acces rapid către Harta Live. <em>Notă:</em> vizualizarea diferă în funcție de grad — medicii cu gradul <strong>100+</strong> pot vedea echipajele și codurile 5, iar medicii cu gradul <strong>sub 100</strong> văd harta cu apelurile.</p>
        </article>
        <article class="mdt-card">
          <h3>💬 Chat</h3>
          <p>Fereastra rapidă de chat; butonul de extindere deschide chatul în modul pe tot ecranul.</p>
        </article>
        <article class="mdt-card mdt-card-wide">
          <h3>⚡ Acțiuni Rapide <small>(dreapta-jos)</small></h3>
          <ul class="mdt-list">
            <li><strong>Fișă Intervenție Nouă (+):</strong> Deschide direct formularul pentru o fișă nouă.</li>
            <li><strong>Certificat Medical (+):</strong> Acces rapid la secțiunea de certificate.</li>
            <li><strong>Personal (+):</strong> Vizualizarea personalului spitalului.</li>
            <li><strong>Acțiune Rapidă (+):</strong> Deschide meniul echipajului tău, unde poți transmite cele două coduri disponibile pentru medici (<strong>Cod 5</strong> – Medic în pericol și <strong>Cod 78</strong> – Cere întăriri) și îți poți schimba statutul în <strong>Disponibil</strong> sau <strong>Pauză (ocupat)</strong>.</li>
          </ul>
        </article>
      </div>
      ${mdtScreenshot('dashboard.png', 'Captură MDT cu dashboardul, activitatea, harta, apelurile și acțiunile rapide.', 'Dashboard: overview, activitate, hartă live, apeluri și acțiuni rapide.')}
    `,
    dispecerat: `
      <p class="mdt-lead">Secțiunea <strong>Dispecer</strong> gestionează apelurile la 112 și formarea echipajelor medicale.</p>
      <div class="mdt-card-grid">
        <article class="mdt-card">
          <h3>🚑 Formarea Echipajelor</h3>
          <ul class="mdt-list">
            <li>Apasă pe textul roșu <strong>+ ECHIPAJ NOU</strong> pentru a crea un echipaj.</li>
            <li><strong>Tipuri disponibile:</strong> Ambulanță, S.M.U.L.S., I.S.U.L.S., Elicopter sau Moto. (Echipajele speciale necesită certificarea corespunzătoare).</li>
            <li><strong>Indicative (Callsign):</strong> La crearea unui echipaj, folosește indicativul afișat de sistem (ex. <code>AMB-4</code>, <code>ISU-1</code>) și lasă MDT-ul să completeze automat în funcție de unitatea aleasă.</li>
            <li>Îți poți invita colegii din lista <strong>Medici Nealocați</strong> în echipaj.</li>
          </ul>
        </article>
        <article class="mdt-card">
          <h3>📞 Gestionarea Apelurilor 112</h3>
          <ul class="mdt-list">
            <li><strong>Nepreluate:</strong> Apelurile fără echipaj alocat.</li>
            <li><strong>Active:</strong> Apelurile aflate în desfășurare.</li>
            <li><strong>Închise:</strong> Apelurile finalizate și închise.</li>
            <li><strong>Alocare:</strong> Cei cu permisiunea <em>Alocă apeluri</em> pot trimite apelul unui echipaj (gradele de <strong>100+</strong>). Echipajul îl acceptă cu tasta <strong>Y</strong> sau îl refuză cu tasta <strong>N</strong>.</li>
            <li><strong>Regulă înainte de preluare:</strong> Verifică întotdeauna pe GPS dacă apelul este aproape de locația ta, apoi preia-l și sună apelantul.</li>
            <li><strong>Legarea fișei de apel:</strong> Din detaliile apelului (partea dreaptă) poți apăsa <strong>Creează Fișă</strong> pentru ca fișa de intervenție să fie legată direct de acel apel.</li>
          </ul>
        </article>
      </div>
      <div class="mdt-callout mdt-callout-warning">
        <span class="mdt-callout-ico" aria-hidden="true">📌</span>
        <div>
          <strong>Alocarea apelurilor și grupuri</strong>
          <p>Este interzis refuzul alocării unui apel fără un motiv bine întemeiat. Dacă echipa are mai mult de doi membri și unul dintre ei trebuie să susțină o admitere, acesta părăsește echipa până la finalizarea probei și își setează statusul <strong>Ocupat</strong>. Dacă nu aveți cu cine forma un echipaj, sunteți <strong>OBLIGAȚI</strong> să formați unul chiar și singuri (rămâne obligatoriu <strong>Grup singur</strong>). Gradul <strong>600</strong> nu creează grup și rămâne la spital fără grup.</p>
        </div>
      </div>
      ${mdtScreenshot('dispecer.png', 'Captură MDT cu formarea echipajului și gestionarea apelurilor 112.', 'Dispecerat: formarea echipajelor, apeluri și legătura dintre apel și fișă.')}
    `,
    'harta-live': `
      <p class="mdt-lead">Din meniul <strong>Harta</strong> poți urmări în timp real poziția resurselor medicale:</p>
      <div class="mdt-card-grid">
        <article class="mdt-card">
          <h3>🎛 Filtre hartă</h3>
          <p>Poți bifa sau debifa opțiunile pentru <strong>Echipaje medicale</strong> și <strong>Apeluri active</strong>.</p>
        </article>
        <article class="mdt-card">
          <h3>📋 Lista din stânga</h3>
          <p>Afișează echipajele disponibile și locația lor, plus opțiunea <strong>Centrează pe mine</strong>.</p>
        </article>
        <article class="mdt-card mdt-card-wide">
          <h3>📍 Legenda hărții</h3>
          <p>Indică pozițiile pentru <strong>Echipaj</strong>, <strong>Apel</strong> și <strong>Spital</strong>.</p>
        </article>
      </div>
      ${mdtScreenshot('harta.png', 'Captură MDT cu harta live, echipajele și apelurile active.', 'Hartă Live: filtrele și pozițiile echipajelor, apelurilor și spitalului.')}
    `,
    cautare: `
      <p class="mdt-lead">Poți căuta rapid folosind fie <strong>bara de sus</strong>, fie secțiunea <strong>Căutare</strong> din meniul lateral.</p>
      <div class="mdt-card">
        <h3>🔍 Sintaxă Rapidă de Căutare</h3>
        <div class="mdt-table-wrap">
          <table class="mdt-table">
            <thead>
              <tr><th>Sintaxă</th><th>Ce caută</th><th>Exemplu</th></tr>
            </thead>
            <tbody>
              <tr><td><code>@NUME</code></td><td>Pacient după nume</td><td><code>@Popescu</code></td></tr>
              <tr><td><code>NR:10604</code></td><td>Număr de înregistrare</td><td><code>NR:10604</code></td></tr>
              <tr><td><code>F:4512</code></td><td>Fișă de intervenție</td><td><code>F:4512</code></td></tr>
              <tr><td><code>C:0912</code></td><td>Certificat medical</td><td><code>C:0912</code></td></tr>
              <tr><td><code>N:331</code></td><td>Notă medicală</td><td><code>N:331</code></td></tr>
            </tbody>
          </table>
        </div>
        <p class="mdt-note">Dacă nu găsești un pacient după nume, caută-l după numărul de telefon.</p>
      </div>
      <div class="mdt-callout mdt-callout-info">
        <span class="mdt-callout-ico" aria-hidden="true">🗂</span>
        <div>
          <strong>Ce conține Fișa Pacientului?</strong>
          <p>Alergiile, afecțiunile, tratamentul, contactele de urgență, notele medicale, cazierele active, fișele de intervenție, facturile și certificatele emise.</p>
        </div>
      </div>
      ${mdtScreenshot('cautare.png', 'Captură MDT cu căutarea pacienților și sintaxele rapide.', 'Căutare: prefixe pentru pacienți, numere de înregistrare, fișe, certificate și note.')}
    `,
    'fise-interventie': `
      <p class="mdt-lead">Fișele se întocmesc pentru trei tipuri de activitate: <span class="mdt-badge">TEREN</span> <span class="mdt-badge">CONSULTAȚIE</span> <span class="mdt-badge">CONTROL</span></p>
      <div class="mdt-card-grid">
        <article class="mdt-card">
          <h3>📝 Pași pentru completarea unei fișe</h3>
          <ol class="mdt-steps">
            <li>Selectează tipul intervenției (<strong>Teren / Consultație / Control</strong>).</li>
            <li>Adaugă Pacientul (butonul <strong>+ ADAUGĂ</strong>). Dacă sunt mai mulți pacienți la același apel, se întocmește câte o fișă separată pentru fiecare!</li>
            <li>Adaugă Colegii din echipaj (dacă ați participat mai mulți la apel).</li>
            <li>Completează <strong>Locația intervenției</strong>.</li>
            <li>Completează <strong>Triajul:</strong> tipul codului, numele persoanei și problema (ex. <em>Cod roșu – plagă împușcată</em>).</li>
            <li>Scrie <strong>Narativul:</strong> raportul detaliat al apelului.</li>
            <li>Selectează <strong>Tratamentele aplicate</strong> din catalog (filtrabile pe categorii: 1-Consult, 2-Plăgi, 3-Fracturi, 4-Arsuri etc.).</li>
            <li>Apasă <strong>Salvează Draft</strong> (dacă nu ai timp să o termini pe loc la apel) sau <strong>Trimite Fișa</strong>.</li>
          </ol>
        </article>
        <article class="mdt-card">
          <h3>⚖ Reguli Importante</h3>
          <ul class="mdt-list">
            <li><strong>Facturare automată:</strong> Suma totală se retrage automat din banii pacientului sau din contul bancar. Dacă pacientul nu are suficienți bani, rămâne dator spitalului și va plăti la următoarea conectare la server.</li>
            <li><strong>Verificarea fișelor:</strong> Fișele brancardierilor și asistentelor sunt verificate de un medic primar sau de un medic cu grad superior. Medicii cu gradul <strong>100+</strong> pot aproba și edita fișe medicale.</li>
            <li><strong>Asocierea cu apelul:</strong> Fișele trebuie create direct din apel, astfel încât să fie asociate cu acesta.</li>
            <li><strong>Salvarea ca draft:</strong> Dacă sunteți la un apel și nu aveți timp să completați fișa, o puteți salva ca draft și o puteți completa mai târziu; important este să salvați datele pacientului.</li>
            <li><strong>Mai mulți pacienți:</strong> Dacă sunt mai mulți pacienți la același apel, se va întocmi câte o fișă medicală separată pentru fiecare, cu procedurile aferente.</li>
          </ul>
        </article>
      </div>
      <div class="mdt-callout mdt-callout-info">
        <span class="mdt-callout-ico" aria-hidden="true">💉</span>
        <div>
          <strong>Evidența fișei de operație facială (Discord)</strong>
          <p>Evidența fișei de operație facială rămâne pe Discord (canalul <code>「💉」𝐎𝐩𝐞𝐫𝐚𝐭𝐢𝐞-𝐅𝐚𝐜𝐢𝐚𝐥𝐚</code>). Întocmiți o fișă de tip Consultație; nu adăugați taxe suplimentare în MDT-ul din joc.</p>
          <div class="mdt-template-box">
            <strong>Model postare Discord:</strong>
            <ul>
              <li><strong>Nume medic:</strong> (ex. Freya NDC)</li>
              <li><strong>Funcție:</strong> (ex. Medic Chirurg)</li>
              <li><strong>CNP pacient:</strong> (ex. 104232323PLR0)</li>
              <li><strong>Dovadă:</strong> Screenshot din MDT cu fișa de consultație completată (Locație: <em>Spitalul Eclipse</em>, Triaj: <em>Operatie chirurgie plastica</em>, Narativ detaliat al consultației și solicitării).</li>
            </ul>
          </div>
        </div>
      </div>
      ${mdtScreenshot('fise.png', 'Captură MDT cu formularul de fișă de intervenție și catalogul de tratamente.', 'Fișe de intervenție: completarea datelor, selectarea tratamentelor și trimiterea fișei.')}
    `,
    certificate: `
      <div class="mdt-card-grid">
        <article class="mdt-card">
          <h3>📄 Gestionarea Certificatelor</h3>
          <p>În secțiunea <strong>Certificate</strong> poți gestiona certificatele și programările:</p>
          <ul class="mdt-list">
            <li><strong>Filtre disponibile:</strong> Valabile, Programări, Respinse și Expirate.</li>
            <li>Apasă <strong>+ Examinare Nouă</strong> pentru a începe un certificat nou sau <strong>+ Programează</strong> pentru a programa un viitor consult.</li>
          </ul>
        </article>
        <article class="mdt-card">
          <h3>🛡 Avizul de Port-Armă &amp; Testul Psihologic</h3>
          <ul class="mdt-list">
            <li>Avizul de port-armă se eliberează la spital după efectuarea unui <strong>test psihologic</strong> și a unei <strong>examinări clinice</strong>.</li>
            <li><strong>Valabilitatea</strong> certificatului este de <strong>30 de zile</strong> (examenul de port-armă de la Poliție necesită aviz medical valabil).</li>
            <li>Certificatul va ajunge în posesia pacientului la acte și poate fi arătat altor persoane.</li>
            <li><strong>Evidența testelor psihologice:</strong> Rezultatele și evidența acestora se completează și se păstrează <strong>exclusiv în MDT</strong>. Nu mai este necesară completarea pe canalul <em>Evidente-medicale</em>.</li>
          </ul>
        </article>
      </div>
      ${mdtScreenshot('certificate.png', 'Captură MDT cu filtrele și lista certificatelor medicale.', 'Certificate: filtrele pentru valabile, programări, respinse și expirate.')}
    `,
    'consult-farmacie': `
      <div class="mdt-card-grid">
        <article class="mdt-card">
          <h3>🩺 Stetoscop</h3>
          <p>Consultația medicului cu stetoscopul arată acum și <strong>nivelul de stres</strong> al pacientului.</p>
        </article>
        <article class="mdt-card">
          <h3>💊 Doze medicamente</h3>
          <p>Fișa medicală indică câte doze mai are de luat pacientul din fiecare medicament.</p>
        </article>
        <article class="mdt-card mdt-card-wide">
          <h3>🦴 Gips de mână</h3>
          <p>Nu se mai vinde la magazinele de haine. Medicii îl cumpără de la <strong>Farmacie</strong> la prețul de <strong>500$</strong>.</p>
        </article>
      </div>
      <div class="mdt-callout mdt-callout-warning">
        <span class="mdt-callout-ico" aria-hidden="true">💊</span>
        <div>
          <strong>Procedură Obligatorie: Administrarea pastilei Stresocalmin</strong>
          <p>Administrarea pastilei Stresocalmin <strong>NU</strong> se trece ca fișă medicală, ci se înregistrează separat ca <strong>NOTĂ MEDICALĂ</strong> în profilul pacientului:</p>
          <div class="mdt-template-box">
            <ul>
              <li><strong>Titlu:</strong> Denumirea pastilei – <em>Stresocalmin</em>, însoțită obligatoriu de <strong>Dată și Oră</strong>.</li>
              <li><strong>Detalii:</strong> Menționează pe scurt informații relevante despre administrare și procentul de stres al pacientului.</li>
            </ul>
          </div>
        </div>
      </div>
    `,
    'personal-pontaj': `
      <div class="mdt-card-grid">
        <article class="mdt-card">
          <h3>⏱ Norma minimă zilnică de pontaj (în funcție de grad)</h3>
          <div class="mdt-table-wrap">
            <table class="mdt-table">
              <thead>
                <tr><th>Grad Medical</th><th>Minim Zilnic</th></tr>
              </thead>
              <tbody>
                <tr><td>Brancardier / Asistent / Stagiar</td><td><strong>120 minute</strong></td></tr>
                <tr><td>Rezident</td><td><strong>100 minute</strong></td></tr>
                <tr><td>Specialist / Primar</td><td><strong>80 minute</strong></td></tr>
                <tr><td>Chirurg / Inspector</td><td><strong>60 minute</strong></td></tr>
              </tbody>
            </table>
          </div>
        </article>
        <article class="mdt-card">
          <h3>🏛 Atribuții Administrative în MDT</h3>
          <ul class="mdt-list">
            <li><strong>HR și conducerea:</strong> Gestionează în MDT departamentele, certificările, callsign-urile, concediile, notele disciplinare și gradele, în funcție de rolurile din subdepartamente.</li>
            <li><strong>Directorul General:</strong> Realizează promovări, retrogradări (inclusiv când medicul este offline), angajări (persoana angajată trebuie să accepte) și concedieri. De asemenea, are acces la jurnalul complet al activității din MDT.</li>
            <li><strong>Conducere:</strong> Administrează anunțurile, permisiunile pe grade, tratamentele, departamentele și testele.</li>
            <li><strong>Poza de profil:</strong> Medicii își pot adăuga propria poză de profil direct în MDT.</li>
            <li><strong>Cooldown MDT:</strong> Perioada este de <strong>3 zile</strong>. Se pot plăti maximum <code>10.000$ pe zi</code>, pentru un total de <code>30.000$</code>.</li>
          </ul>
        </article>
      </div>
      ${mdtScreenshot('personal.png', 'Captură MDT cu pontajul și personalul medical.', 'Personal: pontaj, echipe, grade și informații despre membrii spitalului.')}
    `,
    'explicatii-foto': `
      <div class="mdt-callout mdt-callout-info">
        <span class="mdt-callout-ico" aria-hidden="true">📸</span>
        <div>
          <strong>Capturile sunt integrate în secțiunile relevante</strong>
          <p>Deschide o secțiune pentru a vedea captura și explicațiile aferente. Apasă pe orice imagine pentru a o mări.</p>
        </div>
      </div>
      <div class="mdt-toc-grid">
        <button type="button" class="mdt-toc-card" data-mdt-section="acces-mdt"><strong>Chat</strong><span>Canale, mesaje și lista membrilor.</span></button>
        <button type="button" class="mdt-toc-card" data-mdt-section="dashboard"><strong>Dashboard</strong><span>Overview, activitate și acțiuni rapide.</span></button>
        <button type="button" class="mdt-toc-card" data-mdt-section="dispecerat"><strong>Dispecerat</strong><span>Echipaje și apeluri 112.</span></button>
        <button type="button" class="mdt-toc-card" data-mdt-section="harta-live"><strong>Hartă Live</strong><span>Poziția resurselor și filtrele hărții.</span></button>
        <button type="button" class="mdt-toc-card" data-mdt-section="cautare"><strong>Căutare</strong><span>Prefixe și căutare rapidă în MDT.</span></button>
        <button type="button" class="mdt-toc-card" data-mdt-section="fise-interventie"><strong>Fișe</strong><span>Completarea unei fișe de intervenție.</span></button>
        <button type="button" class="mdt-toc-card" data-mdt-section="certificate"><strong>Certificate</strong><span>Filtre și programări.</span></button>
        <button type="button" class="mdt-toc-card" data-mdt-section="personal-pontaj"><strong>Personal</strong><span>Pontaj și evidența personalului.</span></button>
      </div>
    `
  };

  window.MDT_GUIDE_SECTIONS = MDT_GUIDE_SECTIONS;
  window.mdtGuideOverrides = {};
  window.mdtGuideOverridesLoaded = false;
  let mdtOverridesPromise = null;

  window.loadMdtGuideOverrides = async function loadMdtGuideOverrides() {
    if (window.mdtGuideOverridesLoaded) return false;
    if (mdtOverridesPromise) return mdtOverridesPromise;
    mdtOverridesPromise = (async () => {
      try {
        const response = await fetch('/api/guide?section=mdt-overrides', { credentials: 'same-origin' });
        if (!response.ok) return false;
        const payload = await response.json().catch(() => null);
        if (payload?.overrides && typeof payload.overrides === 'object') {
          window.mdtGuideOverrides = payload.overrides;
          window.mdtGuideOverridesLoaded = true;
          return Object.keys(payload.overrides).length > 0;
        }
      } catch {}
      window.mdtGuideOverridesLoaded = true;
      return false;
    })();
    return mdtOverridesPromise;
  };

  window.renderMdtGuideContent = function renderMdtGuideContent(sectionKey, { canEdit = false, tabsOpen = true } = {}) {
    const index = Math.max(0, MDT_GUIDE_SECTIONS.findIndex(([id]) => id === sectionKey));
    const [id, title, subtitle] = MDT_GUIDE_SECTIONS[index] || MDT_GUIDE_SECTIONS[0];
    const prev = index > 0 ? MDT_GUIDE_SECTIONS[index - 1] : null;
    const next = index < MDT_GUIDE_SECTIONS.length - 1 ? MDT_GUIDE_SECTIONS[index + 1] : null;
    const pills = MDT_GUIDE_SECTIONS.map(([key, label]) => `
      <button type="button" class="mdt-pill${key === id ? ' is-active' : ''}" data-mdt-section="${key}">${label}</button>
    `).join('');
    const editor = canEdit
      ? `<div class="guide-editor-toolbar">
          <button type="button" class="outline" data-mdt-edit-action="start">Editează secțiunea</button>
          <button type="button" class="primary" data-mdt-edit-action="save" hidden>Salvează modificările</button>
          <button type="button" class="outline" data-mdt-edit-action="cancel" hidden>Anulează</button>
          <span class="guide-editor-status mdt-editor-status" role="status" aria-live="polite"></span>
        </div>`
      : '';
    const pager = `
      <div class="mdt-pager">
        ${prev ? `<button type="button" class="outline" data-mdt-section="${prev[0]}">← ${prev[1]}</button>` : '<span></span>'}
        ${next ? `<button type="button" class="primary" data-mdt-section="${next[0]}">${next[1]} →</button>` : '<span></span>'}
      </div>
    `;
    const bodyHtml = window.mdtGuideOverrides?.[id] || SECTION_BODY[id] || SECTION_BODY.introducere;
    return `
      <section class="panel guide-panel mdt-guide-panel">
        <div class="panel-head">
          <div class="guide-heading">
            <p class="eyebrow"><span aria-hidden="true">💻</span> GHID MDT MEDICI · ECLIPSE MEDICAL DEPARTMENT</p>
            <h2>${title}</h2>
            <p class="muted">${subtitle}</p>
          </div>
          ${editor}
        </div>
        <div class="mdt-pills" role="tablist" aria-label="Secțiuni Ghid MDT" ${tabsOpen ? '' : 'hidden'}>${pills}</div>
        <article class="mdt-guide-body" data-mdt-active-section="${id}">
          ${bodyHtml}
        </article>
        ${pager}
      </section>
    `;
  };
})();
