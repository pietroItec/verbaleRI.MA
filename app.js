'use strict';
// Interfaccia: sblocco del modulo, form costruito dallo schema decifrato, salvataggio sul
// telefono (IndexedDB), archivio, avvisi e generazione/condivisione del PDF.
(() => {
  const $ = (id) => document.getElementById(id);
  const parametri = new URLSearchParams(location.search);
  const LOCALE = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const DEBUG = parametri.get('debug') === '1';

  // ---------- Utilità ----------
  function h(tag, attr = {}, ...figli) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attr)) {
      if (v === false || v === null || v === undefined) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const f of figli) if (f !== null && f !== undefined && f !== false) el.append(f);
    return el;
  }

  const memoria = {
    leggi(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    scrivi(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* non indispensabile */ } },
  };

  // ---------- Ultimi errori (per «Segnala un problema») ----------
  // Il telefono tiene gli ultimi 5 errori, solo il messaggio e l'ora, e li mette nella mail di
  // segnalazione. Contano anche quelli che l'app gestisce da sola (passano da console.error).
  const ERRORI_MAX = 5;
  function annotaErrore(x) {
    const testo = x && x.message ? (x.name && x.name !== 'Error' ? x.name + ': ' : '') + x.message : String(x);
    let lista = [];
    try { lista = JSON.parse(memoria.leggi('ultimiErrori') || '[]'); } catch (e) { lista = []; }
    if (!Array.isArray(lista)) lista = [];
    lista.push({ quando: new Date().toISOString(), testo: testo.slice(0, 160) });
    memoria.scrivi('ultimiErrori', JSON.stringify(lista.slice(-ERRORI_MAX)));
  }
  function ultimiErrori() {
    try {
      const lista = JSON.parse(memoria.leggi('ultimiErrori') || '[]');
      return Array.isArray(lista) ? lista : [];
    } catch (e) { return []; }
  }
  const erroreConsole = console.error.bind(console);
  console.error = (...a) => {
    try { annotaErrore(a.find((x) => x instanceof Error) || a.join(' ')); } catch (e) { /* mai bloccare */ }
    erroreConsole(...a);
  };
  window.addEventListener('error', (e) => {
    if (/^ResizeObserver loop/.test(e.message || '')) return; // avviso innocuo del browser (riquadri firma)
    annotaErrore(e.error || `${e.message} (${String(e.filename || '').split('/').pop()}:${e.lineno})`);
  });
  window.addEventListener('unhandledrejection', (e) => annotaErrore(e.reason || 'operazione non riuscita'));

  // sessionStorage sopravvive alle ricariche (es. «Aggiorna ora») ma non alla chiusura dell'app:
  // così si distingue una ricarica, che riprende l'incarico aperto, da una riapertura, che ne
  // apre uno nuovo.
  const STESSA_SESSIONE = (() => {
    try {
      const gia = sessionStorage.getItem('aperta') === '1';
      sessionStorage.setItem('aperta', '1');
      return gia;
    } catch (e) { return false; }
  })();

  // ---------- Colore dell'app ----------
  // Preferenza del singolo telefono. Si applica subito: finché non parte avvio() è tutto nascosto.
  const COLORI = [
    { id: 'blu', nome: 'Blu', meta: '#1d3c78' },
    { id: 'verde', nome: 'Verde', meta: '#1f6b4a' },
    { id: 'bordeaux', nome: 'Bordeaux', meta: '#8a1c3a' },
    { id: 'grigio', nome: 'Grigio', meta: '#374151' },
  ];
  function applicaColore(id) {
    const c = COLORI.find((x) => x.id === id) || COLORI[0];
    if (c.id === COLORI[0].id) delete document.documentElement.dataset.colore;
    else document.documentElement.dataset.colore = c.id;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = c.meta;
    return c.id;
  }
  let colore = applicaColore(memoria.leggi('colore'));

  function costruisciColori() {
    const box = $('colori');
    const etichette = [];
    for (const c of COLORI) {
      const input = h('input', { type: 'radio', name: 'colore', value: c.id });
      input.checked = c.id === colore;
      const el = h('label', { class: 'colore' + (input.checked ? ' scelto' : '') },
        input, h('span', { class: 'campione', style: `background:${c.meta}` }), h('span', {}, c.nome));
      input.addEventListener('change', () => {
        colore = applicaColore(c.id);
        memoria.scrivi('colore', colore);
        for (const e of etichette) e.classList.toggle('scelto', e === el);
      });
      etichette.push(el);
      box.append(el);
    }
  }

  function nuovoId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function dataOra(iso) {
    try {
      return new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return iso; }
  }

  function fileDati() {
    const p = parametri.get('dati');
    return LOCALE && p && /^[\w.-]+\.bin$/.test(p) ? p : 'dati.bin';
  }

  // ---------- IndexedDB ----------
  const DB = (() => {
    let db = null;
    function apri() {
      if (db) return Promise.resolve(db);
      return new Promise((ok, ko) => {
        const r = indexedDB.open('incarico-dpr462', 1);
        r.onupgradeneeded = () => {
          r.result.createObjectStore('modulo');
          r.result.createObjectStore('incarichi', { keyPath: 'id' });
        };
        r.onsuccess = () => { db = r.result; ok(db); };
        r.onerror = () => ko(r.error);
      });
    }
    async function op(store, modo, f) {
      const d = await apri();
      return new Promise((ok, ko) => {
        const tx = d.transaction(store, modo);
        const req = f(tx.objectStore(store));
        tx.oncomplete = () => ok(req ? req.result : undefined);
        tx.onerror = () => ko(tx.error);
        tx.onabort = () => ko(tx.error);
      });
    }
    return {
      leggi: (s, k) => op(s, 'readonly', (o) => o.get(k)),
      scrivi: (s, v, k) => op(s, 'readwrite', (o) => (k === undefined ? o.put(v) : o.put(v, k))),
      cancella: (s, k) => op(s, 'readwrite', (o) => o.delete(k)),
      tutti: (s) => op(s, 'readonly', (o) => o.getAll()),
    };
  })();

  // ---------- Stato ----------
  // Un incarico è una bozza finché non si preme «Genera PDF»: le bozze si salvano da sole a ogni
  // modifica. Da lì in poi è salvato a revisioni (Rev. 0, 1, 2…): il record nell'archivio cambia
  // solo con Genera PDF o con «Salva» all'uscita, e ogni revisione vecchia resta intera.
  //
  // Record nell'archivio (store "incarichi"):
  //   { id, creato, modificato, stato: 'bozza' | 'salvato', valori, firme, timbri, prezziAuto,
  //     rev, salvato, pdf,          // solo salvato: revisione corrente, quando, ultimo PDF (o null)
  //     precedenti: [{ rev, salvato, pdf, valori, firme, timbri, prezziAuto }],
  //     modifiche: { valori, firme, timbri, prezziAuto, modificato } }  // in sospeso, non salvate
  let pacchetto = null; // { versione, modulo, modelli }
  let campi = null;     // Map id -> { campo, sezione }
  let incarico = null;  // copia di lavoro legata al form: { id, creato, modificato, stato, valori, firme, timbri, prezziAuto }
  let ufficiale = null; // per gli incarichi salvati: il record com'è nell'archivio (senza modifiche); bozze: null
  let sporco = false;
  let timer = null;
  const viste = [];     // { voce, el, input, aiuto } per aggiornare visibilità e avvisi
  const vistaSezioni = [];
  const DATI = ['valori', 'firme', 'timbri', 'prezziAuto'];
  const GIORNI_BOZZA_VECCHIA = 30;

  function dati(x) {
    const d = {};
    for (const k of DATI) d[k] = (x && x[k]) || {};
    return d;
  }
  function copia(o) {
    return typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o));
  }
  // Confronto che ignora l'ordine e i valori vuoti: una casella spuntata e poi tolta non è una modifica.
  const pieno = (v) => !(v === '' || v === false || v === null || v === undefined);
  function stessaMappa(a, b) {
    const ka = Object.keys(a || {}).filter((k) => pieno(a[k]));
    const kb = Object.keys(b || {}).filter((k) => pieno(b[k]));
    return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
  }
  const uguali = (a, b) => DATI.every((k) => stessaMappa(a[k], b[k]));
  // true se l'incarico salvato aperto ha modifiche rispetto alla sua revisione
  const modificato = () => !!ufficiale && !!incarico && !uguali(incarico, ufficiale);

  // Una bozza senza niente di scritto (al massimo la data di oggi messa dall'app) non si tiene.
  function haContenuto(d) {
    if (Object.values(d.firme || {}).some(Boolean) || Object.values(d.timbri || {}).some(Boolean)) return true;
    return Object.entries(d.valori || {}).some(([k, v]) => {
      const voce = campi && campi.get(k);
      if (voce && voce.campo.oggi) return false;
      return v === true || (typeof v === 'string' && v.trim() !== '');
    });
  }

  // Gli incarichi di prima delle revisioni non hanno stato: con un PDF generato valgono come Rev. 0.
  function normalizza(rec) {
    if (!rec.stato) {
      if (rec.pdf) Object.assign(rec, { stato: 'salvato', rev: 0, salvato: rec.modificato || rec.pdf });
      else rec.stato = 'bozza';
    }
    if (rec.stato === 'salvato') {
      if (typeof rec.rev !== 'number') rec.rev = 0;
      if (!Array.isArray(rec.precedenti)) rec.precedenti = [];
    }
    for (const k of DATI) rec[k] = rec[k] || {};
    return rec;
  }

  function nomeIncarico(inc) {
    return String((inc.valori || {}).ragioneSociale || '').trim() || '(senza ragione sociale)';
  }

  // Il duplicato tiene i dati del cliente ma non firme né timbri. È sempre una bozza.
  function nuovoIncarico(base) {
    const valori = {};
    const prezziAuto = {};
    if (base) {
      for (const [k, v] of Object.entries(base.valori || {})) {
        const voce = campi.get(k);
        if (voce && !voce.campo.nonDuplicare && !voce.campo.oggi) valori[k] = v;
      }
      for (const k of Object.keys(base.prezziAuto || {})) if (k in valori) prezziAuto[k] = true;
    }
    for (const [id, { campo }] of campi) if (campo.oggi) valori[id] = GeneraPdf.oggiIso();
    const ora = new Date().toISOString();
    return { id: nuovoId(), creato: ora, modificato: ora, stato: 'bozza', valori, firme: {}, timbri: {}, prezziAuto };
  }

  // ---------- Prezzi suggeriti (tariffa A2/A3 in base ai kW) ----------
  // La tabella arriva cifrata in dati.bin (pacchetto.tariffe). Ogni campo "…Kw" che ha accanto un
  // "…Importo" propone il prezzo di tariffa; incarico.prezziAuto segna gli importi messi dall'app,
  // che seguono i kW finché non vengono scritti a mano.
  function importoDiKw(id) {
    if (!/Kw$/.test(id)) return null;
    const imp = id.slice(0, -2) + 'Importo';
    return campi.has(imp) ? imp : null;
  }
  function kwDiImporto(id) {
    if (!/Importo$/.test(id)) return null;
    const kw = id.slice(0, -7) + 'Kw';
    return campi.has(kw) ? kw : null;
  }

  // "12,5", "12.5", "1.200" (migliaia), "20 kW" -> numero; altrimenti null.
  function numeroKw(testo) {
    let t = String(testo || '').replace(/kw/i, '').replace(/\s/g, '');
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
    else t = t.replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(t)) return null;
    const n = Number(t);
    return n > 0 ? n : null;
  }

  function tariffa(kw) {
    const fasce = pacchetto && pacchetto.tariffe && pacchetto.tariffe.fasce;
    if (kw === null || !Array.isArray(fasce)) return null;
    for (const f of fasce) {
      const dentro = typeof f.sotto === 'number' ? kw < f.sotto
        : typeof f.finoA === 'number' ? kw <= f.finoA : true;
      if (dentro) return typeof f.prezzo === 'number' ? f.prezzo : null;
    }
    return null;
  }

  const euro = (n) => n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const kwTesto = (n) => n.toLocaleString('it-IT', { maximumFractionDigits: 3 });

  // Dopo una modifica dei kW: l'importo prende la tariffa se è vuoto o se era già quello di tariffa.
  function applicaTariffa(idKw) {
    const imp = importoDiKw(idKw);
    if (!imp) return;
    const v = incarico.valori;
    const auto = incarico.prezziAuto;
    if (!auto[imp] && String(v[imp] || '').trim()) return;
    const t = tariffa(numeroKw(v[idKw]));
    if (t === null) {
      if (auto[imp]) v[imp] = '';
      delete auto[imp];
    } else {
      v[imp] = euro(t);
      auto[imp] = true;
    }
    const input = $('c-' + imp);
    if (input) input.value = v[imp] || '';
  }

  function aggiornaSuggerimento(vista) {
    const imp = vista.voce.campo.id;
    const kw = numeroKw(incarico.valori[vista.tariffa.idKw]);
    const t = tariffa(kw);
    let testo = '';
    let usa = false;
    if (t !== null) {
      if (incarico.prezziAuto[imp]) {
        testo = `Prezzo di tariffa per ${kwTesto(kw)} kW: puoi modificarlo.`;
      } else if (GeneraPdf.importo(incarico.valori[imp] || '') !== euro(t)) {
        testo = `Tariffa per ${kwTesto(kw)} kW: ${euro(t)} €`;
        usa = true;
      }
    }
    vista.tariffa.el.hidden = !testo;
    vista.tariffa.testo.textContent = testo;
    vista.tariffa.usa.hidden = !usa;
    vista.tariffa.usa.onclick = () => {
      incarico.valori[imp] = euro(t);
      incarico.prezziAuto[imp] = true;
      if (vista.input) vista.input.value = incarico.valori[imp];
      salva();
      aggiorna();
    };
  }

  // ---------- Salvataggio ----------
  // Automatico (a ogni modifica): le bozze si salvano com'è; per gli incarichi salvati la revisione
  // resta com'è e le modifiche vanno da parte, così non si perdono se il telefono chiude l'app.
  function salva() {
    sporco = true;
    incarico.modificato = new Date().toISOString();
    clearTimeout(timer);
    timer = setTimeout(salvaSubito, 300);
    mostraStato();
  }
  async function salvaSubito() {
    clearTimeout(timer);
    if (!sporco || !incarico) return;
    sporco = false;
    try {
      await scriviLavoro();
    } catch (e) {
      sporco = true;
      console.error(e);
    }
  }
  async function scriviLavoro() {
    if (!ufficiale) {
      if (haContenuto(incarico)) {
        const { id, creato, modificato } = incarico;
        await DB.scrivi('incarichi', { id, creato, modificato, stato: 'bozza', ...dati(incarico) });
        memoria.scrivi('incaricoCorrente', id);
      } else {
        await DB.cancella('incarichi', incarico.id); // bozza svuotata: non resta in archivio
      }
      return;
    }
    const rec = { ...ufficiale };
    if (modificato()) {
      rec.modifiche = { ...dati(incarico), modificato: incarico.modificato };
      rec.modificato = incarico.modificato;
    }
    await DB.scrivi('incarichi', rec);
    memoria.scrivi('incaricoCorrente', incarico.id);
  }

  // Salvataggio vero, con Genera PDF o «Salva» all'uscita. La prima volta nasce la Rev. 0; dopo una
  // modifica nasce la revisione successiva e quella di prima passa intera in «precedenti». Senza
  // modifiche resta la stessa revisione (con pdf: true se ne segna solo il nuovo PDF).
  // istantanea: i dati da salvare (per Genera PDF, quelli da cui è stato fatto il PDF).
  function prossimaRev(istantanea = incarico) {
    if (!ufficiale) return 0;
    return uguali(istantanea, ufficiale) ? ufficiale.rev : ufficiale.rev + 1;
  }
  async function salvaRevisione({ pdf, istantanea = copia(dati(incarico)) }) {
    clearTimeout(timer);
    const ora = new Date().toISOString();
    const segnaPdf = pdf ? ora : null;
    let rec;
    if (!ufficiale) {
      rec = {
        id: incarico.id, creato: incarico.creato, modificato: ora, stato: 'salvato',
        rev: 0, salvato: ora, pdf: segnaPdf, precedenti: [], ...istantanea,
      };
    } else if (!uguali(istantanea, ufficiale)) {
      const { rev, salvato } = ufficiale;
      rec = {
        ...ufficiale, ...istantanea, modificato: ora, rev: rev + 1, salvato: ora, pdf: segnaPdf,
        precedenti: [...ufficiale.precedenti, { rev, salvato, pdf: ufficiale.pdf || null, ...dati(ufficiale) }],
      };
    } else {
      rec = { ...ufficiale, modificato: ora, pdf: segnaPdf || ufficiale.pdf || null };
    }
    // ufficiale cambia prima della scrittura: un salvataggio automatico che parte nel frattempo
    // usa già la revisione nuova.
    const prima = ufficiale;
    ufficiale = rec;
    sporco = false;
    try {
      await DB.scrivi('incarichi', modificato()
        ? { ...rec, modifiche: { ...dati(incarico), modificato: incarico.modificato } }
        : rec);
    } catch (e) {
      ufficiale = prima;
      sporco = true;
      mostraStato();
      throw e;
    }
    incarico.stato = 'salvato';
    incarico.modificato = rec.modificato;
    memoria.scrivi('incaricoCorrente', incarico.id);
    mostraStato();
    return rec;
  }

  // Butta le modifiche in sospeso: nell'archivio resta la revisione salvata. Si usa solo quando si
  // passa subito a un altro incarico (o se ne apre la revisione), quindi il form non va toccato.
  async function scartaModifiche() {
    clearTimeout(timer);
    sporco = false;
    await DB.scrivi('incarichi', ufficiale);
  }

  // Prima di passare a un altro incarico. Le bozze sono già salvate; per un incarico salvato e
  // modificato si chiede se farne una revisione nuova. false = si resta qui.
  async function puoiLasciare() {
    await salvaSubito();
    if (!modificato()) return true;
    const rev = ufficiale.rev;
    const scelta = await chiedi({
      titolo: 'Salvare le modifiche?',
      testo: `Hai modificato «${nomeIncarico(incarico)}» dopo la Rev. ${rev}. Se salvi diventa la Rev. ${rev + 1}; la Rev. ${rev} resta nell'archivio.`,
      pulsanti: [
        { id: 'salva', testo: `Salva come Rev. ${rev + 1}`, classe: 'primario grande' },
        { id: 'scarta', testo: 'Non salvare', classe: 'pericolo' },
        { id: 'annulla', testo: 'Annulla' },
      ],
      predefinita: 'annulla',
    });
    if (scelta === 'annulla') return false;
    try {
      if (scelta === 'salva') await salvaRevisione({ pdf: false });
      else await scartaModifiche();
    } catch (e) {
      console.error(e);
      alert('Non sono riuscito a salvare: ' + e.message);
      return false;
    }
    return true;
  }

  // Domanda con pulsanti (sopra anche all'archivio). Restituisce l'id del pulsante scelto;
  // chiudendo senza scegliere (tasto Esc, indietro) vale «predefinita».
  function chiedi({ titolo, testo, pulsanti, predefinita }) {
    const d = $('domanda');
    $('domanda-titolo').textContent = titolo;
    $('domanda-testo').textContent = testo;
    const box = $('domanda-pulsanti');
    box.textContent = '';
    // La risposta arriva subito dal clic: l'evento close del dialog può arrivare in ritardo.
    return new Promise((ok) => {
      let fatto = false;
      const fine = (id) => { if (!fatto) { fatto = true; ok(id); } };
      for (const p of pulsanti) {
        box.append(h('button', { type: 'button', class: p.classe, onclick: () => { fine(p.id); d.close(); } }, p.testo));
      }
      d.addEventListener('close', () => fine(predefinita), { once: true });
      d.showModal();
    });
  }

  // Etichetta nell'intestazione: Bozza, Rev. N, Rev. N · modificato.
  function mostraStato() {
    const el = $('stato-incarico');
    if (!incarico) return;
    if (!ufficiale) {
      el.textContent = 'Bozza';
      el.className = 'stato';
      el.title = "Non ancora salvato con «Genera PDF». Intanto si salva da solo nell'archivio, tra «Da completare».";
    } else if (modificato()) {
      el.textContent = `Rev. ${ufficiale.rev} · modificato`;
      el.className = 'stato da-salvare';
      el.title = `Modifiche non salvate: uscendo, l'app chiede se salvarle come Rev. ${ufficiale.rev + 1}. Anche «Genera PDF» le salva.`;
    } else {
      el.textContent = `Rev. ${ufficiale.rev}`;
      el.className = 'stato salvato';
      el.title = `Salvato il ${dataOra(ufficiale.salvato)}`;
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') salvaSubito(); });
  window.addEventListener('pagehide', salvaSubito);

  // ---------- Form ----------
  function etichettaBreve(c) {
    if (!c.dipendeDa) return c.etichetta;
    const parti = c.etichetta.split(' – ');
    return parti.length > 1 ? parti.slice(1).join(' – ') : c.etichetta;
  }

  function attributiInput(c) {
    const a = { id: 'c-' + c.id, name: c.id, enterkeyhint: 'next' };
    if (c.tipo === 'data') return { ...a, type: 'date' };
    a.type = 'text';
    if (c.input === 'tel') Object.assign(a, { type: 'tel', autocomplete: 'tel', inputmode: 'tel' });
    if (c.input === 'email') Object.assign(a, { type: 'email', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' });
    if (c.input === 'numero' || c.input === 'importo') Object.assign(a, { inputmode: 'decimal' });
    if (c.input === 'maiuscolo') Object.assign(a, { autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false' });
    if (c.formato) Object.assign(a, { autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false' });
    return a;
  }

  function creaCampo(voce) {
    const c = voce.campo;
    const v = incarico.valori;
    if (c.tipo === 'casella') {
      const input = h('input', { type: 'checkbox', id: 'c-' + c.id });
      input.checked = !!v[c.id];
      input.addEventListener('change', () => {
        v[c.id] = input.checked;
        if (input.checked && c.gruppo) {
          for (const [id, altra] of campi) {
            if (id !== c.id && altra.campo.gruppo === c.gruppo && v[id]) {
              v[id] = false;
              const el = $('c-' + id);
              if (el) el.checked = false;
            }
          }
        }
        salva();
        aggiorna();
      });
      const el = h('label', { class: 'casella' + (c.gruppo ? ' esclusiva' : '') + (c.dipendeDa ? ' dipendente' : '') },
        input, h('span', {}, etichettaBreve(c)));
      return { el, input };
    }
    if (c.tipo === 'firma') {
      const el = h('div', { class: 'firma', id: 'c-' + c.id }, h('span', {}, c.etichetta));
      // carica: firma anche da immagine (ITEC); timbro: foto del timbro sotto la firma (cliente)
      Firma.crea(el, incarico.firme[c.id], (url) => {
        if (url) incarico.firme[c.id] = url;
        else delete incarico.firme[c.id];
        salva();
      }, {
        titolo: c.etichetta,
        carica: !!c.carica,
        timbro: c.timbro ? {
          valore: incarico.timbri[c.id],
          onCambia: (url) => {
            if (url) incarico.timbri[c.id] = url;
            else delete incarico.timbri[c.id];
            salva();
          },
        } : null,
      });
      return { el };
    }
    const input = h('input', attributiInput(c));
    input.value = v[c.id] || '';
    const idKw = kwDiImporto(c.id);
    input.addEventListener('input', () => {
      v[c.id] = input.value;
      if (importoDiKw(c.id)) applicaTariffa(c.id);
      if (idKw) delete incarico.prezziAuto[c.id]; // scritto a mano: non lo tocca più
      salva();
      aggiorna();
    });
    input.addEventListener('change', () => {
      if (c.input === 'maiuscolo' || c.formato) {
        input.value = input.value.toUpperCase().trim();
        v[c.id] = input.value;
        salva();
        aggiorna();
      }
    });
    const aiuto = h('span', { class: 'aiuto', hidden: true });
    const el = h('label', { class: 'campo' + (c.dipendeDa ? ' dipendente' : '') },
      h('span', {}, etichettaBreve(c)), input, aiuto);
    if (!idKw) return { el, input, aiuto };
    const testo = h('span');
    const usa = h('button', { type: 'button', class: 'piccolo' }, 'Usa tariffa');
    const tariffaEl = h('span', { class: 'suggerimento', hidden: true }, testo, usa);
    el.append(tariffaEl);
    return { el, input, aiuto, tariffa: { idKw, el: tariffaEl, testo, usa } };
  }

  function costruisciForm() {
    const form = $('form');
    form.textContent = '';
    viste.length = 0;
    vistaSezioni.length = 0;
    for (const sez of pacchetto.modulo.sezioni) {
      const el = h('section', { class: 'scheda' }, h('h2', {}, sez.titolo));
      if (sez.nota) el.append(h('p', { class: 'nota' }, sez.nota));
      let riga = null;
      for (const c of sez.campi) {
        const voce = campi.get(c.id);
        const vista = { voce, ...creaCampo(voce) };
        viste.push(vista);
        // dettaglio e importo della stessa voce affiancati
        const affiancabile = c.dipendeDa && (c.tipo === 'testo' || c.tipo === 'data');
        if (affiancabile && riga && riga.dataset.da === c.dipendeDa) {
          riga.append(vista.el);
        } else if (affiancabile) {
          riga = h('div', { class: 'riga' });
          riga.dataset.da = c.dipendeDa;
          riga.append(vista.el);
          el.append(riga);
        } else {
          riga = null;
          el.append(vista.el);
        }
      }
      vistaSezioni.push({ sez, el });
      form.append(el);
    }
    aggiorna();
  }

  // P.IVA scritta nella stessa sezione del CF (cliente, delegante): un CF uguale va bene.
  function pivaSezione(sez, v) {
    const c = sez.campi.find((x) => x.formato === 'piva');
    return c ? String(v[c.id] || '') : '';
  }

  function calcolaAvvisi(v = incarico.valori) {
    const out = [];
    for (const [id, voce] of campi) {
      const c = voce.campo;
      if ((c.tipo !== 'testo' && c.tipo !== 'data') || !GeneraPdf.visibile(voce, v)) continue;
      const valore = String(v[id] || '').trim() || (c.valoreDa ? String(v[c.valoreDa] || '').trim() : '');
      if (!valore) {
        if (c.obbligatorio || (c.obbligatorioSe && v[c.obbligatorioSe])) {
          out.push({ id, testo: c.avviso || `${c.etichetta}: da compilare.` });
        }
        continue;
      }
      if (c.formato === 'cf' && !Testi.cfAccettabile(valore, pivaSezione(voce.sezione, v))) {
        out.push({ id, testo: `${c.etichetta} (${voce.sezione.titolo}): non sembra valido, controlla i caratteri.` });
      }
      if (c.formato === 'piva' && !Testi.pivaValida(valore)) {
        out.push({ id, testo: `${c.etichetta} (${voce.sezione.titolo}): servono 11 cifre con la cifra di controllo giusta.` });
      }
    }
    return out;
  }

  function aggiorna() {
    const v = incarico.valori;
    for (const { sez, el } of vistaSezioni) el.hidden = !!sez.visibileSe && !v[sez.visibileSe];
    for (const vista of viste) {
      const c = vista.voce.campo;
      vista.el.hidden = (!!c.dipendeDa && !v[c.dipendeDa]) || (!!c.visibileSe && !v[c.visibileSe]);
      if (c.valoreDa && vista.input) {
        const sorgente = String(v[c.valoreDa] || '').trim();
        vista.input.placeholder = sorgente ? `Uguale a: ${sorgente}` : '';
      }
    }
    for (const r of document.querySelectorAll('.riga')) {
      r.hidden = [...r.children].every((x) => x.hidden);
    }

    const avvisi = calcolaAvvisi();
    const perCampo = new Map(avvisi.map((a) => [a.id, a.testo]));
    for (const vista of viste) {
      if (vista.tariffa) aggiornaSuggerimento(vista);
      if (!vista.aiuto) continue;
      const t = perCampo.get(vista.voce.campo.id);
      vista.aiuto.hidden = !t;
      vista.aiuto.textContent = t || '';
      vista.el.classList.toggle('da-controllare', !!t);
    }
    const box = $('avvisi');
    box.hidden = avvisi.length === 0;
    $('avvisi-titolo').textContent = avvisi.length === 1 ? '1 cosa da controllare' : `${avvisi.length} cose da controllare`;
    const ul = $('avvisi-elenco');
    ul.textContent = '';
    for (const a of avvisi) {
      ul.append(h('li', {
        onclick: () => {
          const input = $('c-' + a.id);
          if (input) { input.scrollIntoView({ block: 'center', behavior: 'smooth' }); input.focus({ preventScroll: true }); }
        },
      }, a.testo));
    }

    const rs = String(v.ragioneSociale || '').trim();
    $('titolo-incarico').textContent = (rs || 'Nuovo incarico') + (v.data ? ' · ' + GeneraPdf.dataItaliana(v.data) : '');
    mostraStato();
  }

  // ---------- Apertura incarichi ----------
  // Per gli incarichi salvati il form lavora su una copia: la revisione cambia solo con Genera PDF
  // o «Salva». riprendi: parte dalle modifiche in sospeso, se ci sono.
  function apriIncarico(rec, riprendi = false) {
    normalizza(rec);
    clearTimeout(timer);
    sporco = false;
    if (rec.stato === 'salvato') {
      const { modifiche, ...resto } = rec;
      ufficiale = resto;
      const base = riprendi && modifiche ? modifiche : resto;
      incarico = {
        id: rec.id, creato: rec.creato, modificato: riprendi && modifiche ? modifiche.modificato : rec.modificato,
        stato: 'salvato', ...copia(dati(base)),
      };
    } else {
      ufficiale = null;
      incarico = { ...rec, ...dati(rec) };
    }
    memoria.scrivi('incaricoCorrente', incarico.id);
    costruisciForm();
    window.scrollTo(0, 0);
  }

  // Dall'archivio. Se l'incarico ha modifiche lasciate in sospeso (es. app chiusa dal telefono
  // prima di poter chiedere), si sceglie se riprenderle o tornare alla revisione salvata.
  async function apriDaArchivio(inc) {
    if (incarico && inc.id === incarico.id) { $('archivio').close(); return; }
    if (!(await puoiLasciare())) return;
    let riprendi = false;
    if (inc.modifiche) {
      riprendi = await chiedi({
        titolo: 'Modifiche non salvate',
        testo: `«${nomeIncarico(inc)}» ha delle modifiche non salvate del ${dataOra(inc.modifiche.modificato)}, fatte dopo la Rev. ${inc.rev}. Vuoi riprenderle?`,
        pulsanti: [
          { id: 'riprendi', testo: 'Riprendi le modifiche', classe: 'primario grande' },
          { id: 'scarta', testo: `Scartale e apri la Rev. ${inc.rev}`, classe: 'pericolo' },
        ],
        predefinita: 'riprendi',
      }) === 'riprendi';
    }
    apriIncarico(inc, riprendi);
    $('archivio').close();
    if (inc.modifiche && !riprendi) {
      try { await scartaModifiche(); } catch (e) { console.error(e); }
    }
  }

  $('nuovo').addEventListener('click', async () => {
    if (!(await puoiLasciare())) return;
    apriIncarico(nuovoIncarico());
  });

  // ---------- Archivio ----------
  // Due gruppi: «Da completare» (bozze, Genera PDF mai premuto) e «Salvati» (a revisioni).
  // La ricerca filtra tutti e due e resta finché l'app è aperta (non si salva sul telefono): si
  // può aprire un incarico per guardarlo e tornare all'archivio a duplicarlo senza riscriverla.
  let elencoArchivio = [];
  let ricerca = '';

  async function mostraArchivio() {
    await salvaSubito();
    elencoArchivio = (await DB.tutti('incarichi')).map(normalizza)
      .sort((a, b) => String(b.modificato).localeCompare(String(a.modificato)));
    $('cerca-archivio').value = ricerca;
    disegnaArchivio();
    $('info-modulo').textContent = `Versione del modulo: ${pacchetto.versione}.`;
    $('info-app').textContent = `Versione dell'app: ${NOVITA[0].versione}, del ${GeneraPdf.dataItaliana(NOVITA[0].data)}.`;
  }

  // Tutto quello che è scritto nell'incarico (anche le modifiche non salvate); le date anche
  // come gg/mm/aaaa, come si leggono nel PDF.
  function testiIncarico(inc) {
    const out = [];
    for (const valori of [inc.valori, inc.modifiche && inc.modifiche.valori]) {
      for (const v of Object.values(valori || {})) {
        if (typeof v !== 'string' || !v.trim()) continue;
        out.push(v);
        if (/^\d{4}-\d{2}-\d{2}$/.test(v)) out.push(GeneraPdf.dataItaliana(v));
      }
    }
    return out;
  }

  function disegnaArchivio() {
    const box = $('archivio-elenco');
    box.textContent = '';
    const cerca = ricerca.trim();
    const tutti = cerca ? elencoArchivio.filter((x) => Testi.trova(cerca, testiIncarico(x))) : elencoArchivio;
    const bozze = tutti.filter((x) => x.stato === 'bozza');
    const salvati = tutti.filter((x) => x.stato === 'salvato');
    const esito = $('cerca-esito');
    esito.hidden = !cerca;
    esito.textContent = !cerca ? ''
      : !tutti.length ? `Nessun incarico trovato per «${cerca}».`
        : `${tutti.length === 1 ? '1 incarico trovato' : `${tutti.length} incarichi trovati`} per «${cerca}» su ${elencoArchivio.length}.`;
    if (!elencoArchivio.length) box.append(h('ul', { class: 'elenco' }, h('li', { class: 'vuoto' }, 'Nessun incarico salvato.')));

    if (bozze.length) {
      box.append(
        h('h2', { class: 'gruppo' }, `Da completare (${bozze.length})`),
        h('p', { class: 'gruppo-nota' }, "Bozze: «Genera PDF» non è ancora stato premuto. Si salvano da sole a ogni modifica."));
      const limite = Date.now() - GIORNI_BOZZA_VECCHIA * 864e5;
      const vecchie = bozze.filter((x) => Date.parse(x.modificato) < limite && !(incarico && x.id === incarico.id));
      // durante una ricerca no: sembrerebbe che elimini solo le bozze trovate
      if (vecchie.length && !cerca) {
        box.append(h('div', { class: 'gruppo-azioni' }, h('button', {
          type: 'button', class: 'pericolo piccolo',
          onclick: async () => {
            const n = vecchie.length;
            const quali = n === 1 ? 'la bozza ferma' : `le ${n} bozze ferme`;
            if (!confirm(`Eliminare ${quali} da più di ${GIORNI_BOZZA_VECCHIA} giorni? Non si può annullare.`)) return;
            for (const x of vecchie) await DB.cancella('incarichi', x.id);
            mostraArchivio();
          },
        }, `Elimina bozze vecchie (${vecchie.length})`)));
      }
      box.append(h('ul', { class: 'elenco' }, ...bozze.map(voceArchivio)));
    }

    if (salvati.length) {
      box.append(
        h('h2', { class: 'gruppo' }, `Salvati (${salvati.length})`),
        h('p', { class: 'gruppo-nota' }, 'Salvati con «Genera PDF». Ogni salvataggio dopo una modifica è una revisione nuova.'),
        h('ul', { class: 'elenco' }, ...salvati.map(voceArchivio)));
    }
  }

  $('cerca-archivio').addEventListener('input', (e) => {
    ricerca = e.target.value;
    disegnaArchivio();
  });

  // Ubicazione degli impianti, per distinguere gli incarichi di sedi diverse della stessa azienda.
  function rigaUbicazione(v) {
    const voce = campi && campi.get('ubicazione');
    const testo = String(v.ubicazione || '').trim();
    return voce && testo ? h('div', { class: 'dettagli ubicazione' }, `${voce.campo.etichetta}: ${testo}`) : null;
  }

  function voceArchivio(inc) {
    const v = inc.valori;
    const nome = nomeIncarico(inc);
    const dettagli = [];
    if (v.data) dettagli.push('Data ' + GeneraPdf.dataItaliana(v.data));
    if (inc.stato === 'bozza') {
      dettagli.push('modificata ' + dataOra(inc.modificato));
      const n = calcolaAvvisi(v).length;
      if (n) dettagli.push(n === 1 ? '1 cosa da controllare' : `${n} cose da controllare`);
    } else {
      dettagli.push(`Rev. ${inc.rev} del ${dataOra(inc.salvato)}`);
      dettagli.push(inc.pdf ? 'PDF generato' : 'PDF non generato');
    }
    const revisioni = inc.stato === 'salvato' ? inc.precedenti.length + 1 : 0;
    return h('li', { class: incarico && inc.id === incarico.id ? 'corrente' : '' },
      h('div', { class: 'nome' }, nome),
      rigaUbicazione(v),
      h('div', { class: 'dettagli' }, dettagli.join(' · ')),
      inc.modifiche ? h('div', { class: 'attenzione' }, `Modifiche non salvate del ${dataOra(inc.modifiche.modificato)}`) : null,
      h('div', { class: 'pulsanti' },
        h('button', { type: 'button', onclick: () => apriDaArchivio(inc) }, 'Apri'),
        h('button', {
          type: 'button',
          onclick: async () => {
            if (!(await puoiLasciare())) return;
            // riletto: se era l'incarico aperto, potrebbe essere appena diventato una revisione nuova
            const base = normalizza((await DB.leggi('incarichi', inc.id)) || inc);
            apriIncarico(nuovoIncarico(base));
            sporco = true;
            await salvaSubito();
            $('archivio').close();
          },
        }, 'Duplica'),
        h('button', {
          type: 'button', class: 'pericolo',
          onclick: async () => {
            const tutte = revisioni > 1 ? ` con tutte le sue ${revisioni} revisioni` : '';
            if (!confirm(`Eliminare l'incarico "${nome}"${tutte}? Non si può annullare.`)) return;
            await DB.cancella('incarichi', inc.id);
            if (incarico && inc.id === incarico.id) apriIncarico(nuovoIncarico());
            mostraArchivio();
          },
        }, 'Elimina')),
      revisioni > 1 ? elencoRevisioni(inc) : null);
  }

  // Tutte le revisioni di un incarico salvato, la più recente in cima, ognuna col suo PDF.
  function elencoRevisioni(inc) {
    const tutte = [
      { rev: inc.rev, salvato: inc.salvato, pdf: inc.pdf, ...dati(inc), attuale: true },
      ...[...inc.precedenti].reverse(),
    ];
    return h('details', { class: 'revisioni' },
      h('summary', {}, `Revisioni (${tutte.length})`),
      h('ul', {}, ...tutte.map((r) => {
        const btn = h('button', { type: 'button', class: 'piccolo' }, 'PDF');
        btn.addEventListener('click', () => pdfRevisione(r, btn));
        return h('li', {},
          h('span', {}, `Rev. ${r.rev}${r.attuale ? ' (attuale)' : ''} · salvata ${dataOra(r.salvato)}`
            + (r.pdf ? '' : ' · PDF non generato')),
          btn);
      })));
  }

  // Rifà il PDF di una revisione così com'era (col modulo attuale).
  async function pdfRevisione(r, btn) {
    const testo = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Preparo…';
    try {
      const bytes = await generaPdf(r, r.rev);
      mostraRisultato(bytes, GeneraPdf.nomeFile(pacchetto.modulo, r.valori, r.rev),
        `PDF della Rev. ${r.rev}, salvata il ${dataOra(r.salvato)}.`);
    } catch (e) {
      console.error(e);
      alert('Non sono riuscito a generare il PDF: ' + e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = testo;
    }
  }

  $('apri-archivio').addEventListener('click', async () => {
    await mostraArchivio();
    $('archivio').showModal();
  });
  $('chiudi-archivio').addEventListener('click', () => $('archivio').close());

  function offriFile(blob, nome) {
    const file = new File([blob], nome, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: nome }).catch((e) => {
        if (e.name !== 'AbortError') scarica(blob, nome);
      });
    }
    scarica(blob, nome);
    return Promise.resolve();
  }
  function scarica(blob, nome) {
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: nome });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  $('esporta').addEventListener('click', async () => {
    await salvaSubito();
    const tutti = await DB.tutti('incarichi');
    const contenuto = { tipo: 'incarichi-dpr462', esportato: new Date().toISOString(), incarichi: tutti };
    const blob = new Blob([JSON.stringify(contenuto)], { type: 'application/json' });
    offriFile(blob, `copia-incarichi-${GeneraPdf.oggiIso()}.json`);
  });

  $('importa').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const contenuto = JSON.parse(await file.text());
      if (contenuto.tipo !== 'incarichi-dpr462' || !Array.isArray(contenuto.incarichi)) throw new Error('non è una copia degli incarichi');
      let n = 0;
      for (const inc of contenuto.incarichi) {
        if (!inc || !inc.id || typeof inc.valori !== 'object') continue;
        const esistente = await DB.leggi('incarichi', inc.id);
        if (!esistente || String(inc.modificato) > String(esistente.modificato)) {
          await DB.scrivi('incarichi', inc);
          n++;
        }
      }
      alert(`Importati ${n} incarichi.`);
      mostraArchivio();
    } catch (err) {
      alert('Importazione non riuscita: ' + err.message);
    }
  });

  $('dimentica').addEventListener('click', async () => {
    if (!confirm('Togliere il modulo da questo telefono? Per riaverlo servirà di nuovo la password. Gli incarichi salvati restano.')) return;
    await salvaSubito();
    await DB.cancella('modulo', 'corrente');
    location.reload();
  });

  // ---------- Generazione PDF ----------
  let urlPdf = null;
  // d: { valori, firme, timbri } (l'incarico aperto o una revisione); rev finisce nel titolo del PDF.
  function generaPdf(d = incarico, rev = 0) {
    return GeneraPdf.genera({
      modulo: pacchetto.modulo, modelli: pacchetto.modelli,
      valori: d.valori, firme: d.firme, timbri: d.timbri, debug: DEBUG, rev,
    });
  }

  // nota: riga sotto il nome del file; errore: avviso in evidenza (es. salvataggio non riuscito).
  function mostraRisultato(bytes, nome, nota = '', errore = '') {
    const blob = new Blob([bytes], { type: 'application/pdf' });
    if (urlPdf) URL.revokeObjectURL(urlPdf);
    urlPdf = URL.createObjectURL(blob);
    $('risultato-nome').textContent = nome;
    $('risultato-nota').textContent = nota;
    $('risultato-nota').hidden = !nota;
    $('risultato-errore').textContent = errore;
    $('risultato-errore').hidden = !errore;
    $('apri-pdf').href = urlPdf;
    $('scarica-pdf').href = urlPdf;
    $('scarica-pdf').download = nome;
    const file = new File([blob], nome, { type: 'application/pdf' });
    const puoCondividere = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    $('condividi').hidden = !puoCondividere;
    $('condividi').onclick = () => navigator.share({ files: [file], title: nome }).catch((e) => {
      if (e.name !== 'AbortError') alert('Condivisione non riuscita: ' + e.message);
    });
    $('risultato').showModal();
  }

  // Genera PDF salva l'incarico: il PDF si fa da un'istantanea dei dati e quella stessa istantanea
  // diventa la revisione, anche se mentre si prepara il PDF si tocca il form.
  $('genera').addEventListener('click', async () => {
    const btn = $('genera');
    btn.disabled = true;
    btn.textContent = 'Preparo il PDF…';
    try {
      await salvaSubito();
      const istantanea = copia(dati(incarico));
      const rev = prossimaRev(istantanea);
      let bytes;
      try {
        bytes = await generaPdf(istantanea, rev);
      } catch (e) {
        console.error(e);
        alert('Non sono riuscito a generare il PDF: ' + e.message);
        return;
      }
      let nota = '';
      let errore = '';
      try {
        const rec = await salvaRevisione({ pdf: true, istantanea });
        nota = `Salvato nell'archivio: Rev. ${rec.rev}.`;
      } catch (e) {
        console.error(e);
        errore = `Il PDF è pronto ma l'incarico NON è stato salvato nell'archivio (${e.message}). Condividi il PDF, poi riprova «Genera PDF».`;
      }
      mostraRisultato(bytes, GeneraPdf.nomeFile(pacchetto.modulo, istantanea.valori, rev), nota, errore);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Genera PDF';
    }
  });
  $('chiudi-risultato').addEventListener('click', () => $('risultato').close());

  // ---------- Sblocco del modulo ----------
  async function scaricaDati() {
    let r;
    try {
      r = await fetch(fileDati(), { cache: 'no-cache' });
    } catch (e) {
      throw new Error('rete');
    }
    if (!r.ok) throw new Error('rete');
    return r.arrayBuffer();
  }

  function mostraSblocco(aggiornamento) {
    chiudiDialoghi();
    $('app').hidden = true;
    $('sblocco').hidden = false;
    $('sblocco-testo').textContent = aggiornamento
      ? "È uscita una nuova versione del modulo: per continuare inserisci la password. L'incarico aperto è già salvato."
      : "Inserisci la password del modulo. Serve solo la prima volta su questo telefono, poi l'app funziona anche senza rete.";
    $('password').value = '';
    $('password').focus();
  }
  $('sblocco-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('sblocco-errore');
    const btn = $('sblocca');
    err.hidden = true;
    btn.disabled = true;
    btn.textContent = 'Controllo…';
    try {
      const buf = await scaricaDati();
      const p = await Cifratura.decifra(buf, $('password').value);
      await DB.scrivi('modulo', p, 'corrente');
      $('password').value = '';
      await apriApp(p);
      novitaDopoAggiornamento(true);
    } catch (ex) {
      err.textContent = ex.message === 'password' ? 'Password errata.'
        : ex.message === 'rete' ? 'Non riesco a scaricare il modulo: la prima volta serve la connessione.'
          : ex.message === 'formato' ? 'Il file del modulo non è valido.'
            : 'Errore: ' + ex.message;
      err.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sblocca';
    }
  });

  // ---------- Aggiornamenti obbligatori ----------
  // Se il telefono è in rete e trova una versione nuova dell'app o del modulo, l'app si blocca
  // finché non si aggiorna (prima l'app, poi il modulo). Senza rete non può saperlo e si continua
  // con quella che c'è. Si controlla all'apertura e quando l'app torna in primo piano dopo
  // qualche minuto: su iPhone l'app installata quasi mai si riavvia davvero.
  const RIENTRO = 10 * 60 * 1000;
  let registrazione = null;

  function chiudiDialoghi() {
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
  }
  const bloccata = () => !$('obbligo').hidden || !$('sblocco').hidden;

  async function obbligaAggiornamentoApp() {
    await salvaSubito();
    chiudiDialoghi();
    $('app').hidden = true;
    $('sblocco').hidden = true;
    $('obbligo').hidden = false;
  }

  // true se ha bloccato l'app per far scaricare il modulo nuovo. Lo chiede anche se il modulo
  // salvato è della versione giusta ma incompleto (decifrato da un'app vecchia: es. senza tariffe,
  // e allora i prezzi non compaiono). Senza rete si continua con quello che c'è.
  async function controllaNuovoModulo() {
    if (navigator.onLine === false || !pacchetto) return false;
    let t;
    try {
      t = Cifratura.leggiIntestazione(await scaricaDati());
    } catch (e) {
      return false; // offline o file assente: si usa quello salvato
    }
    const aggiornato = t.versione === pacchetto.versione && Cifratura.completo(pacchetto);
    if (aggiornato || !$('obbligo').hidden) return false;
    await salvaSubito();
    mostraSblocco(true);
    return true;
  }

  let nascostaDa = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { nascostaDa = Date.now(); return; }
    if (!nascostaDa || Date.now() - nascostaDa < RIENTRO) return;
    nascostaDa = 0;
    if (registrazione) registrazione.update().catch(() => {});
    if ($('sblocco').hidden) controllaNuovoModulo();
  });

  // ---------- Novità ----------
  // Elenco in novita.js. Dopo un aggiornamento compare da solo con le voci non ancora viste.
  function segnaNovitaViste() {
    memoria.scrivi('novitaViste', String(NOVITA[0].versione));
  }
  function mostraNovita(soloNuove) {
    const viste = Number(memoria.leggi('novitaViste')) || 0;
    const lista = soloNuove ? NOVITA.filter((n) => n.versione > viste) : NOVITA;
    if (!lista.length) return;
    $('novita-titolo').textContent = soloNuove ? "Cosa c'è di nuovo" : "Novità dell'app";
    const box = $('novita-elenco');
    box.textContent = '';
    for (const n of lista) {
      box.append(h('section', {},
        h('h3', {}, `Versione ${n.versione} · ${GeneraPdf.dataItaliana(n.data)}`),
        h('ul', {}, ...n.voci.map((v) => h('li', {}, v)))));
    }
    $('novita').showModal();
    box.scrollTop = 0;
  }
  // Prima installazione: niente elenco. Telefoni che avevano già l'app prima che esistessero le
  // novità: si parte dalla versione 3, uscita senza note.
  function novitaDopoAggiornamento(giaInUso) {
    if (memoria.leggi('novitaViste') === null) {
      if (!giaInUso) { segnaNovitaViste(); return; }
      memoria.scrivi('novitaViste', '2');
    }
    if (!bloccata() && Number(memoria.leggi('novitaViste')) < NOVITA[0].versione) mostraNovita(true);
  }
  $('apri-novita').addEventListener('click', () => mostraNovita(false));

  // ---------- Segnala un problema ----------
  // Prepara una mail (mailto) col testo scritto e i dati tecnici: versioni, telefono, stato
  // dell'incarico aperto e ultimi errori. Mai i dati dei clienti. La invia chi la scrive, dalla
  // sua app di posta, dove può aggiungere uno screenshot.
  const MAIL_SEGNALAZIONI = 'laboratorio@itec-cert.it';
  $('segnala-mail').textContent = MAIL_SEGNALAZIONI;

  function testoSegnalazione() {
    const descrizione = $('segnala-testo').value.trim();
    const errori = ultimiErrori();
    return [
      descrizione || '(Scrivi qui cosa è successo e cosa stavi facendo.)',
      '',
      '--- Dati tecnici (senza dati dei clienti) ---',
      `App: versione ${NOVITA[0].versione} del ${GeneraPdf.dataItaliana(NOVITA[0].data)}`,
      `Modulo: ${pacchetto ? pacchetto.versione : 'non sbloccato'}`,
      `Incarico aperto: ${incarico ? $('stato-incarico').textContent : 'nessuno'}`,
      `Installata: ${installata() ? 'sì' : 'no, aperta nel browser'} · In rete: ${navigator.onLine === false ? 'no' : 'sì'}`,
      `Schermo: ${screen.width}×${screen.height}`,
      `Telefono e browser: ${navigator.userAgent}`,
      `Inviata: ${dataOra(new Date().toISOString())}`,
      'Ultimi errori:',
      ...(errori.length ? errori.map((x) => `- ${dataOra(x.quando)}: ${x.testo}`) : ['- nessuno']),
    ].join('\r\n');
  }
  function linkSegnalazione() {
    const oggetto = `Incarico 462 - segnalazione problema (app v${NOVITA[0].versione})`;
    return `mailto:${MAIL_SEGNALAZIONI}?subject=${encodeURIComponent(oggetto)}&body=${encodeURIComponent(testoSegnalazione())}`;
  }

  $('apri-segnala').addEventListener('click', () => {
    $('segnala-testo').value = '';
    $('segnala-invia').href = linkSegnalazione();
    $('segnala').showModal();
  });
  // Il link si aggiorna prima di aprirsi: un vero <a> si apre bene anche nell'app installata su iPhone.
  $('segnala-invia').addEventListener('click', () => { $('segnala-invia').href = linkSegnalazione(); });
  $('chiudi-segnala').addEventListener('click', () => $('segnala').close());
  $('chiudi-novita').addEventListener('click', () => { segnaNovitaViste(); $('novita').close(); });
  $('novita').addEventListener('cancel', segnaNovitaViste);

  async function apriApp(p) {
    pacchetto = p;
    campi = GeneraPdf.indice(p.modulo);
    $('sblocco').hidden = true;
    $('app').hidden = false;
    // Password chiesta di nuovo per un modulo nuovo, con l'app aperta: si resta sull'incarico.
    if (incarico) { costruisciForm(); return; }
    // Ricarica (es. dopo «Aggiorna ora»): si riprende l'incarico di prima, modifiche comprese.
    // App riaperta: si parte da un incarico nuovo; quelli lasciati a metà sono nell'archivio.
    let inc = null;
    const id = memoria.leggi('incaricoCorrente');
    if (STESSA_SESSIONE && id) { try { inc = await DB.leggi('incarichi', id); } catch (e) { inc = null; } }
    apriIncarico(inc || nuovoIncarico(), true);
  }

  // ---------- Service worker ----------
  function registraSW() {
    if (!('serviceWorker' in navigator)) return;
    let ricarica = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (ricarica) location.reload();
    });
    // La registrazione controlla da sola se sul sito c'è una versione nuova; se sì la scarica e,
    // pronta, l'app si blocca finché non si preme "Aggiorna ora".
    navigator.serviceWorker.register('sw.js').then((reg) => {
      registrazione = reg;
      if (reg.waiting && navigator.serviceWorker.controller) obbligaAggiornamentoApp();
      reg.addEventListener('updatefound', () => {
        const nuovo = reg.installing;
        if (!nuovo) return;
        nuovo.addEventListener('statechange', () => {
          if (nuovo.state === 'installed' && navigator.serviceWorker.controller) obbligaAggiornamentoApp();
        });
      });
      $('aggiorna-app').addEventListener('click', async () => {
        const btn = $('aggiorna-app');
        btn.disabled = true;
        btn.textContent = 'Aggiorno…';
        await salvaSubito();
        ricarica = true;
        if (reg.waiting) reg.waiting.postMessage('salta');
        else location.reload();
      });
    }).catch((e) => console.warn('service worker non registrato', e));
  }

  // ---------- Installazione sul telefono ----------
  // Né iPhone né Android propongono da soli l'installazione in modo evidente: un avviso la
  // suggerisce finché l'app non viene aperta dall'icona. Dove il browser lo permette (Chrome su
  // Android) il pulsante apre la richiesta di sistema, altrimenti mostra i passaggi da fare a mano.
  const UA = navigator.userAgent;
  const IOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  const ANDROID = /Android/.test(UA);
  const INDIRIZZO = new URL('./', location.href).href;
  const ICONA_CONDIVIDI = '<svg class="icona" viewBox="0 0 24 24" role="img" aria-label="Condividi">'
    + '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" '
    + 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  let richiestaInstallazione = null;

  function installata() {
    return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  }
  function aggiornaInstallazione() {
    const si = installata();
    $('avviso-installa').hidden = si || memoria.leggi('installaNonOra') === '1';
    $('installa-sezione').hidden = si;
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    richiestaInstallazione = e;
  });
  window.addEventListener('appinstalled', () => {
    richiestaInstallazione = null;
    memoria.scrivi('installaNonOra', '1');
    aggiornaInstallazione();
  });
  const modoApp = matchMedia('(display-mode: standalone)');
  if (modoApp.addEventListener) modoApp.addEventListener('change', aggiornaInstallazione);

  // Testi statici (nessun dato inserito dall'utente): si possono usare come HTML.
  function istruzioniInstallazione() {
    if (IOS && !/Safari\//.test(UA)) {
      return {
        passi: [
          "Questa pagina è aperta dentro un'altra app, che non permette di installarla.",
          "Tocca <b>Copia indirizzo</b> qui sotto, apri <b>Safari</b>, incolla l'indirizzo e vai.",
          'In Safari tocca <b>Installa</b> nell\'avviso in alto e segui i passaggi.',
        ],
      };
    }
    if (IOS) {
      const altroBrowser = /CriOS|FxiOS|EdgiOS/.test(UA);
      return {
        passi: [
          altroBrowser
            ? `Tocca il pulsante <b>Condividi</b> ${ICONA_CONDIVIDI} in alto a destra, nella barra dell'indirizzo.`
            : `Tocca il pulsante <b>Condividi</b> ${ICONA_CONDIVIDI}. Sugli iPhone aggiornati è nel menu <b>⋯</b> in basso a destra; sui più vecchi è direttamente nella barra in basso.`,
          'Scorri e tocca <b>Aggiungi alla schermata Home</b>.',
          "Lascia attivo <b>Apri come app web</b>, se c'è, e tocca <b>Aggiungi</b>.",
          "Apri l'app dall'icona <b>Incarico 462</b> e scrivi di nuovo la password: l'app installata non vede lo sblocco fatto nel browser.",
        ],
        nota: "Non trovi «Aggiungi alla schermata Home»? Allora la pagina è aperta dentro un'altra app (Mail, WhatsApp…): copia l'indirizzo e aprilo in Safari.",
      };
    }
    if (ANDROID) {
      return {
        passi: [
          'Apri il menu <b>⋮</b> in alto a destra di Chrome.',
          'Tocca <b>Installa app</b>, oppure <b>Aggiungi a schermata Home</b> e poi <b>Installa</b>.',
          "L'icona <b>Incarico 462</b> compare tra le app: da lì si apre anche senza rete.",
        ],
        nota: "Non vedi il menu ⋮? La pagina è aperta dentro un'altra app (WhatsApp, Gmail…): scegli «Apri in Chrome» oppure copia l'indirizzo e aprilo in Chrome. Con Samsung Internet: menu ≡ → «Aggiungi pagina a» → «Schermata Home».",
      };
    }
    return {
      passi: [
        'Apri questo indirizzo dal telefono: su iPhone con <b>Safari</b>, su Android con <b>Chrome</b>.',
        "Poi tocca <b>Installa</b> nell'avviso in alto.",
      ],
    };
  }

  function mostraIstruzioni() {
    const { passi, nota } = istruzioniInstallazione();
    const box = $('installa-passi');
    box.innerHTML = '<ol>' + passi.map((p) => '<li>' + p + '</li>').join('') + '</ol>'
      + (nota ? '<p class="nota">' + nota + '</p>' : '');
    box.append(h('p', { class: 'nome-file' }, INDIRIZZO));
    const copia = $('copia-indirizzo');
    copia.hidden = !(navigator.clipboard && navigator.clipboard.writeText);
    copia.textContent = 'Copia indirizzo';
    $('installa').showModal();
  }

  async function installa() {
    const richiesta = richiestaInstallazione;
    if (!richiesta) { mostraIstruzioni(); return; }
    richiestaInstallazione = null; // si può usare una volta sola
    try {
      await richiesta.prompt();
      const scelta = await richiesta.userChoice;
      if (scelta.outcome === 'accepted') {
        memoria.scrivi('installaNonOra', '1');
        aggiornaInstallazione();
      }
    } catch (e) {
      mostraIstruzioni();
    }
  }

  $('installa-ora').addEventListener('click', installa);
  $('installa-archivio').addEventListener('click', () => { $('archivio').close(); installa(); });
  $('installa-non-ora').addEventListener('click', () => {
    memoria.scrivi('installaNonOra', '1');
    aggiornaInstallazione();
  });
  $('chiudi-installa').addEventListener('click', () => $('installa').close());
  $('copia-indirizzo').addEventListener('click', async () => {
    const copia = $('copia-indirizzo');
    try {
      await navigator.clipboard.writeText(INDIRIZZO);
      copia.textContent = 'Indirizzo copiato';
    } catch (e) {
      copia.textContent = "Non riesco a copiarlo: tieni premuto l'indirizzo";
    }
  });

  // ---------- Prove in locale ----------
  if (LOCALE) {
    window.__prova = {
      imposta(valori, firme, timbri) {
        incarico.valori = { ...valori };
        incarico.firme = { ...(firme || {}) };
        incarico.timbri = { ...(timbri || {}) };
        incarico.prezziAuto = {};
        salva();
        costruisciForm();
      },
      genera: generaPdf,
      stato: () => incarico,
      ufficiale: () => ufficiale,
      modificato,
      record: (id) => DB.leggi('incarichi', id || incarico.id),
      scriviRecord: (rec) => DB.scrivi('incarichi', rec),
      tariffa: (testo) => tariffa(numeroKw(testo)),
      salvaSubito,
      salvaRevisione,
    };
  }

  // ---------- Avvio ----------
  async function avvio() {
    costruisciColori();
    registraSW();
    aggiornaInstallazione();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    let salvato = null;
    try { salvato = await DB.leggi('modulo', 'corrente'); } catch (e) { salvato = null; }
    if (salvato) {
      await apriApp(salvato);
      if (!(await controllaNuovoModulo())) novitaDopoAggiornamento(true);
    } else {
      mostraSblocco(false);
      novitaDopoAggiornamento(false);
    }
  }
  avvio();
})();
