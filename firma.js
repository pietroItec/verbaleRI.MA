'use strict';
// Firme. Nel form il riquadro mostra solo la firma (e il timbro sotto) e non disegna: chi scorre
// la pagina col dito passandoci sopra non lascia segni. Toccandolo si apre il dialogo per firmare
// col dito, su una tela più grande. La firma è un PNG (data URL) ritagliato sul tratto.
// Opzioni: titolo = nome del riquadro (in cima al dialogo); carica = la firma si può anche
// caricare da un'immagine; timbro = { valore, onCambia }: foto del timbro sotto la firma.
const Firma = (() => {
  const COLORE = '#14286e';
  const $ = (id) => document.getElementById(id);

  function pulsante(testo, classe = 'piccolo') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = classe;
    b.textContent = testo;
    return b;
  }

  // Pulsante che apre la scelta di un'immagine (file, galleria o fotocamera).
  // Con fotocamera = true sul telefono si apre subito la fotocamera posteriore.
  function pulsanteImmagine(testo, onFile, fotocamera = false) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (fotocamera) input.setAttribute('capture', 'environment');
    input.hidden = true;
    input.addEventListener('change', () => {
      const file = input.files[0];
      input.value = '';
      if (file) onFile(file);
    });
    const b = pulsante(testo);
    b.addEventListener('click', () => input.click());
    return { b, input };
  }

  // ---------- Dialogo per firmare ----------
  // Uno solo per tutta l'app. firma() lo apre e restituisce la firma nuova ('' = cancellata) o
  // undefined se si annulla.
  const pad = { pronto: false, ctx: null, box: null, ultimo: null, fine: null };

  function preparaDialogo() {
    if (pad.pronto) return;
    pad.pronto = true;
    const tela = $('firma-tela');
    pad.ctx = tela.getContext('2d');

    // Coordinate in pixel della tela, anche se la tela sullo schermo cambia misura (rotazione).
    const punto = (e) => {
      const r = tela.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (tela.width / r.width), y: (e.clientY - r.top) * (tela.height / r.height) };
    };
    tela.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      tela.setPointerCapture(e.pointerId);
      const ctx = pad.ctx;
      pad.ultimo = punto(e);
      ctx.beginPath();
      ctx.arc(pad.ultimo.x, pad.ultimo.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = COLORE;
      ctx.fill();
      estendi(pad.ultimo.x, pad.ultimo.y);
      $('firma-suggerimento').hidden = true;
    });
    tela.addEventListener('pointermove', (e) => {
      if (!pad.ultimo) return;
      e.preventDefault();
      const p = punto(e);
      const ctx = pad.ctx;
      ctx.beginPath();
      ctx.moveTo(pad.ultimo.x, pad.ultimo.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      estendi(p.x, p.y);
      pad.ultimo = p;
    });
    const stacca = () => { pad.ultimo = null; };
    tela.addEventListener('pointerup', stacca);
    tela.addEventListener('pointercancel', stacca);

    $('firma-fatto').addEventListener('click', () => chiudiDialogo(esporta()));
    $('firma-ricomincia').addEventListener('click', () => {
      pad.ctx.clearRect(0, 0, tela.width, tela.height);
      pad.box = null;
      $('firma-suggerimento').hidden = false;
    });
    $('firma-annulla').addEventListener('click', () => chiudiDialogo(undefined));
    $('firma-dialogo').addEventListener('cancel', (e) => { e.preventDefault(); chiudiDialogo(undefined); });
  }

  function estendi(x, y) {
    const b = pad.box;
    if (!b) pad.box = { x0: x, y0: y, x1: x, y1: y };
    else {
      b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y);
      b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y);
    }
  }

  // La firma già fatta si ridisegna al centro: si può aggiungere un tratto o ricominciare.
  function disegnaImmagine(url, dpr) {
    const tela = $('firma-tela');
    const img = new Image();
    img.onload = () => {
      const s = Math.min((tela.width * 0.9) / img.width, (tela.height * 0.9) / img.height, 1.5 * dpr);
      const w = img.width * s, h = img.height * s;
      const x = (tela.width - w) / 2, y = (tela.height - h) / 2;
      pad.ctx.drawImage(img, x, y, w, h);
      estendi(x, y);
      estendi(x + w, y + h);
    };
    img.src = url;
  }

  // Ritaglio sul tratto, con un po' di margine. Tela vuota: ''.
  function esporta() {
    if (!pad.box) return '';
    const tela = $('firma-tela');
    const pad4 = 4 * (window.devicePixelRatio || 1);
    const x0 = Math.max(0, Math.floor(pad.box.x0 - pad4)), y0 = Math.max(0, Math.floor(pad.box.y0 - pad4));
    const x1 = Math.min(tela.width, Math.ceil(pad.box.x1 + pad4)), y1 = Math.min(tela.height, Math.ceil(pad.box.y1 + pad4));
    const t = document.createElement('canvas');
    t.width = x1 - x0;
    t.height = y1 - y0;
    t.getContext('2d').drawImage(tela, x0, y0, t.width, t.height, 0, 0, t.width, t.height);
    return t.toDataURL('image/png');
  }

  function chiudiDialogo(risultato) {
    const fine = pad.fine;
    pad.fine = null;
    pad.ultimo = null;
    if ($('firma-dialogo').open) $('firma-dialogo').close();
    if (fine) fine(risultato);
  }

  function firma({ titolo, valore, timbro }) {
    preparaDialogo();
    if (pad.fine) chiudiDialogo(undefined);
    $('firma-titolo').textContent = titolo || 'Firma';
    const imgTimbro = $('firma-timbro');
    imgTimbro.hidden = !timbro;
    if (timbro) imgTimbro.src = timbro;
    else imgTimbro.removeAttribute('src');
    const sugg = $('firma-suggerimento');
    sugg.textContent = timbro ? 'Firma sopra il timbro' : 'Firma qui col dito';
    sugg.classList.toggle('con-timbro', !!timbro);
    sugg.hidden = !!valore;
    $('firma-dialogo').showModal();

    // Misure della tela solo ora che il dialogo è visibile.
    const tela = $('firma-tela');
    const dpr = window.devicePixelRatio || 1;
    const larg = tela.parentElement.clientWidth || 320;
    tela.width = Math.round(larg * dpr);
    tela.height = Math.round((larg / 2) * dpr); // più alta del riquadro: c'è più spazio per firmare
    const ctx = pad.ctx;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = COLORE;
    ctx.lineWidth = 2.4 * dpr;
    pad.box = null;
    if (valore) disegnaImmagine(valore, dpr);
    return new Promise((ok) => { pad.fine = ok; });
  }

  // ---------- Riquadro nel form ----------
  function crea(contenitore, valoreIniziale, onCambia, opzioni = {}) {
    let valore = valoreIniziale || '';
    let timbro = opzioni.timbro ? opzioni.timbro.valore || '' : '';

    const area = document.createElement('div');
    area.className = 'firma-area firma-tocca';
    area.setAttribute('role', 'button');
    area.tabIndex = 0;
    const imgTimbro = document.createElement('img');
    imgTimbro.className = 'firma-timbro';
    imgTimbro.alt = 'Timbro';
    const imgFirma = document.createElement('img');
    imgFirma.className = 'firma-immagine';
    imgFirma.alt = 'Firma';
    const suggerimento = document.createElement('span');
    suggerimento.className = 'firma-vuota';
    area.append(imgTimbro, imgFirma, suggerimento);

    const pulsanti = document.createElement('div');
    pulsanti.className = 'firma-pulsanti';
    const cancella = pulsante('Cancella firma');
    pulsanti.append(cancella);

    function cambia(url) {
      valore = url || '';
      aggiorna();
      onCambia(valore);
    }

    async function apri() {
      const url = await firma({ titolo: opzioni.titolo, valore, timbro });
      if (url !== undefined) cambia(url);
    }
    area.addEventListener('click', apri);
    area.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apri(); }
    });
    cancella.addEventListener('click', () => cambia(''));

    let fotoTimbro = null, togliTimbro = null;
    if (opzioni.timbro) {
      const usaTimbro = (fotocamera) => async (file) => {
        const url = await Immagini.scegli(file, {
          titolo: 'Foto del timbro',
          testo: 'Trascina gli angoli della cornice per lasciare dentro solo il timbro.',
          altra: 'Altra foto',
          fotocamera,
        });
        if (!url) return;
        timbro = url;
        aggiorna();
        opzioni.timbro.onCambia(url);
      };
      // Fotocamera diretta solo dove c'è un touch (telefono, tablet): sul computer sarebbe
      // un doppione di «Carica timbro…».
      const scatta = pulsanteImmagine('Fotografa timbro', usaTimbro(true), true);
      scatta.b.hidden = !matchMedia('(any-pointer: coarse)').matches;
      const carica = pulsanteImmagine('Carica timbro…', usaTimbro(false));
      fotoTimbro = scatta.b;
      togliTimbro = pulsante('Rimuovi timbro');
      togliTimbro.addEventListener('click', () => {
        timbro = '';
        aggiorna();
        opzioni.timbro.onCambia('');
      });
      pulsanti.append(scatta.b, carica.b, togliTimbro, scatta.input, carica.input);
    }

    if (opzioni.carica) {
      // la firma caricata si salva com'è, con la sua risoluzione
      const scelta = pulsanteImmagine('Carica firma…', async (file) => {
        const url = await Immagini.scegli(file, {
          titolo: 'Firma da immagine',
          testo: 'Trascina gli angoli della cornice per lasciare dentro solo la firma.',
        });
        if (url) cambia(url);
      });
      pulsanti.append(scelta.b, scelta.input);
    }
    contenitore.append(area, pulsanti);

    function aggiorna() {
      imgFirma.hidden = !valore;
      if (valore) imgFirma.src = valore;
      else imgFirma.removeAttribute('src');
      imgTimbro.hidden = !timbro;
      if (timbro) imgTimbro.src = timbro;
      else imgTimbro.removeAttribute('src');
      suggerimento.textContent = timbro ? 'Tocca per firmare sopra il timbro' : 'Tocca per firmare';
      suggerimento.hidden = !!valore;
      suggerimento.classList.toggle('con-timbro', !!timbro);
      cancella.hidden = !valore;
      area.setAttribute('aria-label', (opzioni.titolo ? opzioni.titolo + ': ' : '')
        + (valore ? 'firmato, tocca per rifare la firma' : 'tocca per firmare'));
      if (opzioni.timbro) {
        fotoTimbro.textContent = timbro ? 'Rifai foto timbro' : 'Fotografa timbro';
        togliTimbro.hidden = !timbro;
      }
    }
    aggiorna();
  }

  return { crea };
})();
