'use strict';
// Immagini per i riquadri firma: la firma ITEC caricata da file e la foto del timbro del cliente.
// L'immagine viene ridotta, ripulita (la carta diventa trasparente) e ritagliata in un dialogo con
// una cornice regolabile. Resta tutto sul telefono.
const Immagini = (() => {
  const LATO_LAVORO = 1200; // px, lato lungo durante l'elaborazione
  const LATO_USCITA = 900;  // px, lato lungo dell'immagine salvata
  const MIN_CORNICE = 24;   // px dell'immagine

  const $ = (id) => document.getElementById(id);

  function tela(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function caricaImmagine(file) {
    return new Promise((ok, ko) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); ok(img); };
      img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('immagine')); };
      img.src = url;
    });
  }

  // L'orientamento della foto (EXIF) lo applicano già i browser quando disegnano l'immagine.
  function riduci(sorgente, lato) {
    const w0 = sorgente.naturalWidth || sorgente.width;
    const h0 = sorgente.naturalHeight || sorgente.height;
    const s = Math.min(1, lato / Math.max(w0, h0));
    const c = tela(Math.max(1, Math.round(w0 * s)), Math.max(1, Math.round(h0 * s)));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sorgente, 0, 0, c.width, c.height);
    return c;
  }

  function haTrasparenza(c) {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const limite = (d.length / 4) * 0.01;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250 && ++n > limite) return true;
    return false;
  }

  const luce = (d, i) => (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;

  // La carta diventa trasparente e resta l'inchiostro. Il colore della carta si stima per zone,
  // perché nelle foto la luce non è mai uniforme: per ogni cella di una griglia la media dei pixel
  // più chiari (sopra il 90° percentile), poi interpolata pixel per pixel.
  function togliSfondo(sorg) {
    const w = sorg.width, h = sorg.height;
    const dati = sorg.getContext('2d').getImageData(0, 0, w, h);
    const d = dati.data;
    const cella = Math.max(16, Math.round(Math.max(w, h) / 12));
    const nx = Math.ceil(w / cella), ny = Math.ceil(h / cella);
    const carta = new Float32Array(nx * ny * 3);
    const ist = new Uint32Array(256);
    for (let cy = 0; cy < ny; cy++) {
      for (let cx = 0; cx < nx; cx++) {
        const x0 = cx * cella, y0 = cy * cella;
        const x1 = Math.min(w, x0 + cella), y1 = Math.min(h, y0 + cella);
        ist.fill(0);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) ist[luce(d, (y * w + x) * 4)]++;
        const obiettivo = (x1 - x0) * (y1 - y0) * 0.1;
        let soglia = 255;
        for (let l = 255, acc = 0; l >= 0; l--) {
          acc += ist[l];
          if (acc >= obiettivo) { soglia = l; break; }
        }
        let r = 0, g = 0, b = 0, m = 0;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const i = (y * w + x) * 4;
            if (luce(d, i) >= soglia) { r += d[i]; g += d[i + 1]; b += d[i + 2]; m++; }
          }
        }
        const k = (cy * nx + cx) * 3;
        carta[k] = r / m; carta[k + 1] = g / m; carta[k + 2] = b / m;
      }
    }

    const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
    for (let y = 0; y < h; y++) {
      let fy = (y + 0.5) / cella - 0.5;
      fy = fy < 0 ? 0 : fy > ny - 1 ? ny - 1 : fy;
      const iy = Math.floor(fy), ty = fy - iy, iy1 = Math.min(iy + 1, ny - 1);
      for (let x = 0; x < w; x++) {
        let fx = (x + 0.5) / cella - 0.5;
        fx = fx < 0 ? 0 : fx > nx - 1 ? nx - 1 : fx;
        const ix = Math.floor(fx), tx = fx - ix, ix1 = Math.min(ix + 1, nx - 1);
        const a00 = (iy * nx + ix) * 3, a01 = (iy * nx + ix1) * 3;
        const a10 = (iy1 * nx + ix) * 3, a11 = (iy1 * nx + ix1) * 3;
        const w00 = (1 - tx) * (1 - ty), w01 = tx * (1 - ty), w10 = (1 - tx) * ty, w11 = tx * ty;
        const pr = Math.max(1, carta[a00] * w00 + carta[a01] * w01 + carta[a10] * w10 + carta[a11] * w11);
        const pg = Math.max(1, carta[a00 + 1] * w00 + carta[a01 + 1] * w01 + carta[a10 + 1] * w10 + carta[a11 + 1] * w11);
        const pb = Math.max(1, carta[a00 + 2] * w00 + carta[a01 + 2] * w01 + carta[a10 + 2] * w10 + carta[a11 + 2] * w11);
        const i = (y * w + x) * 4;
        const lp = (pr * 77 + pg * 150 + pb * 29) / 256;
        const s = 1 - luce(d, i) / lp; // 0 = carta, 1 = nero
        let a = (s - 0.1) / 0.25;
        a = a < 0 ? 0 : a > 1 ? 1 : a;
        // colore riportato su carta bianca e un po' più pieno
        d[i] = clamp((d[i] / pr) * 255 * 0.85);
        d[i + 1] = clamp((d[i + 1] / pg) * 255 * 0.85);
        d[i + 2] = clamp((d[i + 2] / pb) * 255 * 0.85);
        d[i + 3] = Math.round(a * d[i + 3]);
      }
    }
    const out = tela(w, h);
    out.getContext('2d').putImageData(dati, 0, 0);
    return out;
  }

  // Ingombro dell'inchiostro (pixel non trasparenti). Righe e colonne con pochissimi pixel
  // (puntini isolati) non contano. Restituisce null se non trova niente.
  function ingombro(c) {
    const w = c.width, h = c.height;
    const d = c.getContext('2d').getImageData(0, 0, w, h).data;
    const righe = new Uint32Array(h), colonne = new Uint32Array(w);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 128) { righe[y]++; colonne[x]++; }
      }
    }
    const primo = (v, soglia) => v.findIndex((n) => n > soglia);
    const ultimo = (v, soglia) => { for (let i = v.length - 1; i >= 0; i--) if (v[i] > soglia) return i; return -1; };
    const sr = Math.max(2, w * 0.004), sc = Math.max(2, h * 0.004);
    const y0 = primo(righe, sr), y1 = ultimo(righe, sr), x0 = primo(colonne, sc), x1 = ultimo(colonne, sc);
    if (y0 < 0 || x0 < 0) return null;
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  // Ritaglio proposto: la macchia d'inchiostro principale. Si lavora su blocchi di qualche pixel,
  // allargati per unire le lettere vicine; le macchie che toccano il bordo della foto (bordo del
  // foglio, tavolo, dita) si scartano se ce n'è una interna abbastanza grande.
  function zonaPrincipale(c) {
    const w = c.width, h = c.height;
    const d = c.getContext('2d').getImageData(0, 0, w, h).data;
    const b = Math.max(4, Math.round(Math.max(w, h) / 150));
    const gw = Math.ceil(w / b), gh = Math.ceil(h / b);
    const conta = new Uint16Array(gw * gh);
    for (let y = 0; y < h; y++) {
      const riga = Math.floor(y / b) * gw;
      for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 128) conta[riga + Math.floor(x / b)]++;
    }
    const pieno = new Uint8Array(gw * gh);
    for (let i = 0; i < pieno.length; i++) pieno[i] = conta[i] >= b ? 1 : 0;
    const R = 2; // allargamento in blocchi
    const largo = new Uint8Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        if (!pieno[gy * gw + gx]) continue;
        for (let yy = Math.max(0, gy - R); yy <= Math.min(gh - 1, gy + R); yy++) {
          for (let xx = Math.max(0, gx - R); xx <= Math.min(gw - 1, gx + R); xx++) largo[yy * gw + xx] = 1;
        }
      }
    }
    const etichetta = new Int32Array(gw * gh).fill(-1);
    const macchie = [];
    const coda = new Int32Array(gw * gh);
    for (let i = 0; i < largo.length; i++) {
      if (!largo[i] || etichetta[i] >= 0) continue;
      const m = { massa: 0, x0: gw, y0: gh, x1: -1, y1: -1, bordo: false };
      let testa = 0, fondo = 0;
      coda[fondo++] = i;
      etichetta[i] = macchie.length;
      while (testa < fondo) {
        const k = coda[testa++];
        const gx = k % gw, gy = (k - gx) / gw;
        if (pieno[k]) {
          m.massa++;
          m.x0 = Math.min(m.x0, gx); m.x1 = Math.max(m.x1, gx);
          m.y0 = Math.min(m.y0, gy); m.y1 = Math.max(m.y1, gy);
          if (gx === 0 || gy === 0 || gx === gw - 1 || gy === gh - 1) m.bordo = true;
        }
        for (let yy = gy - 1; yy <= gy + 1; yy++) {
          for (let xx = gx - 1; xx <= gx + 1; xx++) {
            if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
            const j = yy * gw + xx;
            if (largo[j] && etichetta[j] < 0) { etichetta[j] = macchie.length; coda[fondo++] = j; }
          }
        }
      }
      if (m.massa) macchie.push(m);
    }
    if (!macchie.length) return null;
    const massima = Math.max(...macchie.map((m) => m.massa));
    const interne = macchie.filter((m) => !m.bordo && m.massa >= massima * 0.2);
    const scelta = (interne.length ? interne : macchie).reduce((a, m) => (m.massa > a.massa ? m : a));
    const x = scelta.x0 * b, y = scelta.y0 * b;
    return { x, y, w: Math.min(w, (scelta.x1 + 1) * b) - x, h: Math.min(h, (scelta.y1 + 1) * b) - y };
  }

  function conMargine(r, w, h, frazione) {
    const m = Math.round(Math.max(r.w, r.h) * frazione);
    const x = Math.max(0, r.x - m), y = Math.max(0, r.y - m);
    return { x, y, w: Math.min(w, r.x + r.w + m) - x, h: Math.min(h, r.y + r.h + m) - y };
  }

  function taglia(sorg, r) {
    const c = tela(Math.max(1, Math.round(r.w)), Math.max(1, Math.round(r.h)));
    c.getContext('2d').drawImage(sorg, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    return c;
  }

  // Ritaglio finale: con lo sfondo tolto si stringe anche sull'inchiostro, così nel PDF il timbro
  // o la firma riempiono il riquadro.
  function esporta(sorg, r, trasparente) {
    let c = taglia(sorg, r);
    if (trasparente) {
      const r2 = ingombro(c);
      if (r2) c = taglia(c, conMargine(r2, c.width, c.height, 0.02));
    }
    c = riduci(c, LATO_USCITA);
    return trasparente ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.85);
  }

  // Prepara le due versioni (originale e ripulita) e il ritaglio proposto.
  async function prepara(file) {
    const originale = riduci(await caricaImmagine(file), LATO_LAVORO);
    const giaTrasparente = haTrasparenza(originale);
    const pulita = giaTrasparente ? originale : togliSfondo(originale);
    const r = zonaPrincipale(pulita);
    const ritaglio = r ? conMargine(r, pulita.width, pulita.height, 0.04)
      : { x: 0, y: 0, w: pulita.width, h: pulita.height };
    return { originale, pulita, giaTrasparente, ritaglio };
  }

  // ---------- Dialogo di ritaglio ----------
  let stato = null; // { prep, ritaglio, fine, opzioni }

  function sorgenteAttuale() {
    return stato.prep.giaTrasparente || $('ritaglio-sfondo').checked ? stato.prep.pulita : stato.prep.originale;
  }

  function disegna() {
    const src = sorgenteAttuale();
    const c = $('ritaglio-tela');
    c.width = src.width;
    c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    posizionaCornice();
  }

  function scala() {
    const c = $('ritaglio-tela');
    return c.clientWidth / c.width || 1;
  }

  function posizionaCornice() {
    if (!stato || !stato.ritaglio) return; // dialogo già chiuso
    const s = scala();
    const r = stato.ritaglio;
    const f = $('ritaglio-cornice');
    f.style.left = r.x * s + 'px';
    f.style.top = r.y * s + 'px';
    f.style.width = r.w * s + 'px';
    f.style.height = r.h * s + 'px';
  }

  const ILLEGGIBILE = 'Non riesco a leggere questa immagine: prova con una foto JPEG o PNG.';

  // Alla prima immagine un errore chiude tutto; con il dialogo già aperto resta quella di prima.
  // Il calcolo blocca la pagina per un momento: prima si mostra "Preparo l'immagine…".
  function attesa(si) {
    $('ritaglio-attesa').hidden = !si;
    $('ritaglio-area').hidden = si;
    $('ritaglio-usa').disabled = si;
  }

  async function mostra(file) {
    $('ritaglio-errore').hidden = true;
    attesa(true);
    if (!$('ritaglio').open) $('ritaglio').showModal();
    await new Promise((r) => setTimeout(r, 50));
    let prep;
    try {
      prep = await prepara(file);
    } catch (e) {
      if (!stato || !stato.prep) throw e;
      attesa(false);
      $('ritaglio-errore').textContent = ILLEGGIBILE;
      $('ritaglio-errore').hidden = false;
      return;
    }
    if (!stato) return;
    stato.prep = prep;
    stato.ritaglio = { ...prep.ritaglio };
    $('ritaglio-sfondo-riga').hidden = prep.giaTrasparente;
    $('ritaglio-sfondo').checked = true;
    attesa(false);
    disegna();
    requestAnimationFrame(posizionaCornice);
  }

  // Trascinamento: dalle maniglie si spostano gli angoli, dall'interno tutta la cornice.
  function preparaTrascinamento() {
    const area = $('ritaglio-area');
    let presa = null;
    area.addEventListener('pointerdown', (e) => {
      const angolo = e.target.dataset && e.target.dataset.angolo;
      if (!angolo && e.target !== $('ritaglio-cornice')) return;
      e.preventDefault();
      area.setPointerCapture(e.pointerId);
      presa = { angolo: angolo || 'tutto', x: e.clientX, y: e.clientY, r: { ...stato.ritaglio } };
    });
    area.addEventListener('pointermove', (e) => {
      if (!presa) return;
      e.preventDefault();
      const s = scala();
      const dx = (e.clientX - presa.x) / s, dy = (e.clientY - presa.y) / s;
      const W = $('ritaglio-tela').width, H = $('ritaglio-tela').height;
      const r0 = presa.r;
      let x0 = r0.x, y0 = r0.y, x1 = r0.x + r0.w, y1 = r0.y + r0.h;
      if (presa.angolo === 'tutto') {
        const mx = Math.min(Math.max(dx, -x0), W - x1), my = Math.min(Math.max(dy, -y0), H - y1);
        x0 += mx; x1 += mx; y0 += my; y1 += my;
      } else {
        if (presa.angolo.includes('o')) x0 = Math.min(Math.max(0, x0 + dx), x1 - MIN_CORNICE);
        if (presa.angolo.includes('e')) x1 = Math.max(Math.min(W, x1 + dx), x0 + MIN_CORNICE);
        if (presa.angolo.includes('n')) y0 = Math.min(Math.max(0, y0 + dy), y1 - MIN_CORNICE);
        if (presa.angolo.includes('s')) y1 = Math.max(Math.min(H, y1 + dy), y0 + MIN_CORNICE);
      }
      stato.ritaglio = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      posizionaCornice();
    });
    const fine = () => { presa = null; };
    area.addEventListener('pointerup', fine);
    area.addEventListener('pointercancel', fine);
  }

  function chiudi(risultato) {
    const s = stato;
    stato = null;
    if ($('ritaglio').open) $('ritaglio').close();
    if (s) s.fine(risultato);
  }

  let pronto = false;
  function inizializza() {
    if (pronto) return;
    pronto = true;
    preparaTrascinamento();
    $('ritaglio-sfondo').addEventListener('change', disegna);
    $('ritaglio-usa').addEventListener('click', () => {
      if (!stato || !stato.prep) return;
      const trasparente = stato.prep.giaTrasparente || $('ritaglio-sfondo').checked;
      chiudi(esporta(sorgenteAttuale(), stato.ritaglio, trasparente));
    });
    $('ritaglio-annulla').addEventListener('click', () => chiudi(null));
    $('ritaglio').addEventListener('cancel', (e) => { e.preventDefault(); chiudi(null); });
    $('ritaglio-altra').addEventListener('click', () => $('ritaglio-file').click());
    $('ritaglio-file').addEventListener('change', (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (file && stato) mostra(file);
    });
    new ResizeObserver(posizionaCornice).observe($('ritaglio-tela'));
  }

  // Apre il dialogo per l'immagine scelta: restituisce il data URL ritagliato, o null se annullato.
  function scegli(file, opzioni = {}) {
    inizializza();
    if (stato) chiudi(null);
    $('ritaglio-titolo').textContent = opzioni.titolo || 'Ritaglia';
    $('ritaglio-testo').textContent = opzioni.testo || 'Trascina gli angoli della cornice per lasciare dentro solo quello che serve.';
    $('ritaglio-altra').textContent = opzioni.altra || 'Altra immagine';
    // «Altra foto» riapre la stessa scelta: la fotocamera se si era partiti da lì.
    if (opzioni.fotocamera) $('ritaglio-file').setAttribute('capture', 'environment');
    else $('ritaglio-file').removeAttribute('capture');
    return new Promise((fine) => {
      stato = { prep: null, ritaglio: null, fine, opzioni };
      mostra(file).catch((e) => {
        console.error(e);
        alert(ILLEGGIBILE);
        chiudi(null);
      });
    });
  }

  return { scegli, prepara, esporta };
})();
