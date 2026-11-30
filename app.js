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

  // ---------- Controlli formali (CF e P.IVA) ----------
  const DISPARI = {
    0: 1, 1: 0, 2: 5, 3: 7, 4: 9, 5: 13, 6: 15, 7: 17, 8: 19, 9: 21,
    A: 1, B: 0, C: 5, D: 7, E: 9, F: 13, G: 15, H: 17, I: 19, J: 21, K: 2, L: 4, M: 18,
    N: 20, O: 11, P: 3, Q: 6, R: 8, S: 12, T: 14, U: 16, V: 10, W: 22, X: 25, Y: 24, Z: 23,
  };
  function pivaValida(v) {
    const s = v.replace(/\s/g, '').replace(/^IT/i, '');
    if (!/^\d{11}$/.test(s)) return false;
    let somma = 0;
    for (let i = 0; i < 10; i++) {
      let d = Number(s[i]);
      if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
      somma += d;
    }
    return (10 - (somma % 10)) % 10 === Number(s[10]);
  }
  function cfValido(v) {
    const s = v.replace(/\s/g, '').toUpperCase();
    if (/^\d{11}$/.test(s)) return pivaValida(s); // CF numerico delle società
    if (!/^[A-Z0-9]{16}$/.test(s)) return false;
    let somma = 0;
    for (let i = 0; i < 15; i++) {
      const c = s[i];
      if (i % 2 === 0) somma += DISPARI[c];
      else somma += /\d/.test(c) ? Number(c) : c.charCodeAt(0) - 65;
    }
    return String.fromCharCode(65 + (somma % 26)) === s[15];
  }

  // ---------- Stato ----------
  let pacchetto = null; // { versione, modulo, modelli }
  let campi = null;     // Map id -> { campo, sezione }
  let incarico = null;  // { id, creato, modificato, valori, firme, timbri, prezziAuto, pdf }
  let sporco = false;
  let timer = null;
  const viste = [];     // { voce, el, input, aiuto } per aggiornare visibilità e avvisi
  const vistaSezioni = [];

  // Il duplicato tiene i dati del cliente ma non firme né timbri.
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
    return { id: nuovoId(), creato: ora, modificato: ora, valori, firme: {}, timbri: {}, prezziAuto };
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

  function salva() {
    sporco = true;
    incarico.modificato = new Date().toISOString();
    clearTimeout(timer);
    timer = setTimeout(salvaSubito, 300);
  }
  async function salvaSubito() {
    clearTimeout(timer);
    if (!sporco || !incarico) return;
    sporco = false;
    try {
      await DB.scrivi('incarichi', incarico);
      memoria.scrivi('incaricoCorrente', incarico.id);
    } catch (e) {
      sporco = true;
      console.error(e);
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

  function calcolaAvvisi() {
    const v = incarico.valori;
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
      if (c.formato === 'cf' && !cfValido(valore)) {
        out.push({ id, testo: `${c.etichetta} (${voce.sezione.titolo}): non sembra valido, controlla i caratteri.` });
      }
      if (c.formato === 'piva' && !pivaValida(valore)) {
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
  }

  // ---------- Apertura incarichi ----------
  function apriIncarico(inc) {
    incarico = inc;
    incarico.valori = incarico.valori || {};
    incarico.firme = incarico.firme || {};
    incarico.timbri = incarico.timbri || {};
    incarico.prezziAuto = incarico.prezziAuto || {};
    sporco = false;
    memoria.scrivi('incaricoCorrente', incarico.id);
    costruisciForm();
    window.scrollTo(0, 0);
  }

  $('nuovo').addEventListener('click', async () => {
    await salvaSubito();
    apriIncarico(nuovoIncarico());
  });

  // ---------- Archivio ----------
  async function mostraArchivio() {
    await salvaSubito();
    const ul = $('archivio-elenco');
    ul.textContent = '';
    const tutti = (await DB.tutti('incarichi')).sort((a, b) => String(b.modificato).localeCompare(String(a.modificato)));
    if (!tutti.length) ul.append(h('li', { class: 'vuoto' }, 'Nessun incarico salvato.'));
    for (const inc of tutti) {
      const v = inc.valori || {};
      const nome = String(v.ragioneSociale || '').trim() || '(senza ragione sociale)';
      const dettagli = [
        v.data ? 'Data ' + GeneraPdf.dataItaliana(v.data) : null,
        'modificato ' + dataOra(inc.modificato),
        inc.pdf ? 'PDF generato' : null,
      ].filter(Boolean).join(' · ');
      ul.append(h('li', { class: incarico && inc.id === incarico.id ? 'corrente' : '' },
        h('div', { class: 'nome' }, nome),
        h('div', { class: 'dettagli' }, dettagli),
        h('div', { class: 'pulsanti' },
          h('button', { type: 'button', onclick: () => { apriIncarico(inc); $('archivio').close(); } }, 'Apri'),
          h('button', {
            type: 'button',
            onclick: async () => {
              const copia = nuovoIncarico(inc);
              apriIncarico(copia);
              sporco = true;
              await salvaSubito();
              $('archivio').close();
            },
          }, 'Duplica'),
          h('button', {
            type: 'button', class: 'pericolo',
            onclick: async () => {
              if (!confirm(`Eliminare l'incarico "${nome}"? Non si può annullare.`)) return;
              await DB.cancella('incarichi', inc.id);
              if (incarico && inc.id === incarico.id) apriIncarico(nuovoIncarico());
              mostraArchivio();
            },
          }, 'Elimina'))));
    }
    $('info-modulo').textContent = `Versione del modulo: ${pacchetto.versione}.`;
    $('info-app').textContent = `Versione dell'app: ${NOVITA[0].versione}, del ${GeneraPdf.dataItaliana(NOVITA[0].data)}.`;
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
    const dati = { tipo: 'incarichi-dpr462', esportato: new Date().toISOString(), incarichi: tutti };
    const blob = new Blob([JSON.stringify(dati)], { type: 'application/json' });
    offriFile(blob, `copia-incarichi-${GeneraPdf.oggiIso()}.json`);
  });

  $('importa').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dati = JSON.parse(await file.text());
      if (dati.tipo !== 'incarichi-dpr462' || !Array.isArray(dati.incarichi)) throw new Error('non è una copia degli incarichi');
      let n = 0;
      for (const inc of dati.incarichi) {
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
  async function generaPdf() {
    await salvaSubito();
    return GeneraPdf.genera({
      modulo: pacchetto.modulo, modelli: pacchetto.modelli,
      valori: incarico.valori, firme: incarico.firme, timbri: incarico.timbri, debug: DEBUG,
    });
  }

  $('genera').addEventListener('click', async () => {
    const btn = $('genera');
    btn.disabled = true;
    btn.textContent = 'Preparo il PDF…';
    try {
      const bytes = await generaPdf();
      const nome = GeneraPdf.nomeFile(pacchetto.modulo, incarico.valori);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      if (urlPdf) URL.revokeObjectURL(urlPdf);
      urlPdf = URL.createObjectURL(blob);
      $('risultato-nome').textContent = nome;
      $('apri-pdf').href = urlPdf;
      $('scarica-pdf').href = urlPdf;
      $('scarica-pdf').download = nome;
      const file = new File([blob], nome, { type: 'application/pdf' });
      const puoCondividere = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      $('condividi').hidden = !puoCondividere;
      $('condividi').onclick = () => navigator.share({ files: [file], title: nome }).catch((e) => {
        if (e.name !== 'AbortError') alert('Condivisione non riuscita: ' + e.message);
      });
      incarico.pdf = new Date().toISOString();
      salva();
      $('risultato').showModal();
    } catch (e) {
      console.error(e);
      alert('Non sono riuscito a generare il PDF: ' + e.message);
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
  $('chiudi-novita').addEventListener('click', () => { segnaNovitaViste(); $('novita').close(); });
  $('novita').addEventListener('cancel', segnaNovitaViste);

  async function apriApp(p) {
    pacchetto = p;
    campi = GeneraPdf.indice(p.modulo);
    $('sblocco').hidden = true;
    $('app').hidden = false;
    const id = memoria.leggi('incaricoCorrente');
    let inc = null;
    if (id) { try { inc = await DB.leggi('incarichi', id); } catch (e) { inc = null; } }
    apriIncarico(inc || nuovoIncarico());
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
      tariffa: (testo) => tariffa(numeroKw(testo)),
      salvaSubito,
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
