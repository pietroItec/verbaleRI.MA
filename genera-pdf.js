'use strict';
// Sovrastampa del PDF vuoto del modulo con pdf-lib: testi, "X" nelle caselle e firme nelle
// posizioni calcolate da strumenti/estrai-campi.py (rettangoli [x, y, larghezza, altezza] in punti,
// origine in basso a sinistra, y = bordo inferiore cioè la riga su cui si scrive).
const GeneraPdf = (() => {
  const CORPO = 9;        // punti, come il testo del modulo
  const CORPO_MIN = 4.5;  // sotto questo il testo esce dalla riga piuttosto che sparire
  const SOSTITUZIONI = {
    '‘': "'", '’': "'", '‚': "'", '“': '"', '”': '"', '„': '"',
    '–': '-', '—': '-', '…': '...', ' ': ' ', '•': '-', '\t': ' ', '\n': ' ', '\r': ' ',
  };

  function oggiIso() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function dataItaliana(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || '');
  }

  // "1250" -> "1.250,00"; il resto resta com'è scritto.
  function importo(v) {
    const t = String(v).trim().replace(/\s/g, '');
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(t)) return String(v).trim();
    let n;
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) n = Number(t.replace(/\./g, '').replace(',', '.'));
    else n = Number(t.replace(',', '.'));
    return n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function condizione(id, valori) {
    return !id || !!valori[id];
  }

  // Indice dei campi con la sezione di appartenenza.
  function indice(modulo) {
    const campi = new Map();
    for (const sez of modulo.sezioni) for (const c of sez.campi) campi.set(c.id, { campo: c, sezione: sez });
    return campi;
  }

  function visibile(voce, valori) {
    return condizione(voce.sezione.visibileSe, valori) && condizione(voce.campo.visibileSe, valori)
      && condizione(voce.campo.dipendeDa, valori);
  }

  // Valore da stampare per un campo (stringa vuota se non va stampato).
  function valoreStampa(voce, valori) {
    const c = voce.campo;
    if (!visibile(voce, valori)) return '';
    let v = valori[c.id];
    if (c.tipo === 'casella') return v ? 'X' : '';
    if ((v === undefined || String(v).trim() === '') && c.valoreDa) v = valori[c.valoreDa];
    if (v === undefined || v === null) return '';
    v = String(v).trim();
    if (!v) return '';
    if (c.tipo === 'data') return dataItaliana(v);
    if (c.input === 'importo') return importo(v);
    if (c.input === 'maiuscolo') return v.toUpperCase();
    return v;
  }

  function pagineIncluse(modulo, valori) {
    return Object.entries(modulo.pagine).filter(([, p]) => condizione(p.seSpuntato, valori)).map(([id]) => id);
  }

  // Dalla Rev. 1 in poi il nome finisce con " - rev1", " - rev2"…; la Rev. 0 non lo porta.
  function nomeFile(modulo, valori, rev = 0) {
    const rs = String(valori.ragioneSociale || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    const data = valori.data || oggiIso();
    return [modulo.nomeFile, rs, data, rev > 0 ? 'rev' + rev : ''].filter(Boolean).join(' - ') + '.pdf';
  }

  async function genera({ modulo, modelli, valori, firme, timbri, debug, rev = 0 }) {
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const NERO = rgb(0, 0, 0);
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontGrassetto = await doc.embedFont(StandardFonts.HelveticaBold);

    const codificabile = new Map();
    const pulisci = (testo) => {
      let out = '';
      for (const ch0 of testo) {
        const ch = SOSTITUZIONI[ch0] !== undefined ? SOSTITUZIONI[ch0] : ch0;
        for (const c of ch) {
          if (!codificabile.has(c)) {
            try { font.encodeText(c); codificabile.set(c, true); } catch (e) { codificabile.set(c, false); }
          }
          out += codificabile.get(c) ? c : '?';
        }
      }
      return out;
    };

    const sorgenti = {};
    const pagine = {};
    for (const id of pagineIncluse(modulo, valori)) {
      const p = modulo.pagine[id];
      if (!sorgenti[p.modello]) sorgenti[p.modello] = await PDFDocument.load(modelli[p.modello]);
      const [pagina] = await doc.copyPages(sorgenti[p.modello], [p.indice]);
      doc.addPage(pagina);
      pagine[id] = pagina;
    }

    // Allineamento, corpo e grassetto vengono dalla cella Excel del campo (estrai-campi.py).
    const scriviTesto = (pagina, testo, pos) => {
      const [x, y, w, h] = pos.rett;
      const f = pos.grassetto ? fontGrassetto : font;
      testo = pulisci(testo);
      let corpo = Math.min(pos.corpo || CORPO, h * 0.9);
      while (corpo > CORPO_MIN && f.widthOfTextAtSize(testo, corpo) > w - 3) corpo -= 0.25;
      const tw = f.widthOfTextAtSize(testo, corpo);
      const tx = pos.allinea === 'destra' ? x + w - 1.5 - tw
        : pos.allinea === 'centro' ? x + (w - tw) / 2 : x + 1.5;
      const ty = pos.maschera ? y + (h - corpo * 0.7) / 2 : y + 2;
      const colore = pos.colore ? rgb(...pos.colore) : NERO;
      pagina.drawText(testo, { x: tx, y: ty, size: corpo, font: f, color: colore });
    };

    // Firme e timbri sono data URL PNG (con trasparenza) o JPEG (foto del timbro senza pulizia).
    const immagini = {};
    const immagine = async (chiave, url) => {
      if (!immagini[chiave]) {
        immagini[chiave] = /^data:image\/jpe?g/i.test(url) ? await doc.embedJpg(url) : await doc.embedPng(url);
      }
      return immagini[chiave];
    };
    const campi = indice(modulo);
    for (const [id, voce] of campi) {
      const c = voce.campo;
      for (const pos of c.posizioni) {
        const pagina = pagine[pos.pagina];
        if (!pagina) continue;
        const [x, y, w, h] = pos.rett;
        if (debug) {
          pagina.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.9, 0, 0), borderWidth: 0.4 });
          pagina.drawText(id, { x: x + 0.5, y: y + h - 3.5, size: 3, font, color: rgb(0.9, 0, 0) });
        }
        if (c.tipo === 'firma') {
          if (!visibile(voce, valori)) continue;
          // prima il timbro, centrato nel riquadro, poi la firma sopra
          const timbro = timbri && timbri[id];
          if (timbro) {
            const img = await immagine('timbro:' + id, timbro);
            const s = Math.min((w - 4) / img.width, (h - 4) / img.height);
            const dw = img.width * s, dh = img.height * s;
            pagina.drawImage(img, { x: x + (w - dw) / 2, y: y + (h - dh) / 2, width: dw, height: dh });
          }
          // soloTimbro (opzione dello schema): in quella posizione il timbro senza la firma col dito
          const url = !pos.soloTimbro && firme && firme[id];
          if (url) {
            const img = await immagine('firma:' + id, url);
            const s = Math.min((w - 4) / img.width, (h - 4) / img.height);
            const dw = img.width * s, dh = img.height * s;
            pagina.drawImage(img, { x: x + (w - dw) / 2, y: y + 1.5, width: dw, height: dh });
          }
          continue;
        }
        const testo = valoreStampa(voce, valori);
        if (!testo) continue; // vuoto: resta il segnaposto del modulo per scrivere a mano
        if (pos.maschera) {
          pagina.drawRectangle({ x: x + 0.3, y: y + 0.3, width: w - 0.6, height: h - 0.6, color: rgb(1, 1, 1) });
        }
        if (c.tipo === 'casella') {
          const corpo = h * 0.85;
          const tw = font.widthOfTextAtSize('X', corpo);
          pagina.drawText('X', { x: x + (w - tw) / 2, y: y + (h - corpo * 0.72) / 2, size: corpo, font, color: NERO });
        } else {
          scriviTesto(pagina, testo, pos);
        }
      }
    }

    doc.setTitle(nomeFile(modulo, valori, rev).replace(/\.pdf$/, ''));
    doc.setCreator('Incarico DPR 462 (app)');
    doc.setProducer('pdf-lib');
    doc.setCreationDate(new Date());
    doc.setModificationDate(new Date());
    return doc.save();
  }

  return { genera, indice, visibile, valoreStampa, pagineIncluse, nomeFile, oggiIso, dataItaliana, importo };
})();
