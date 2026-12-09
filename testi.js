'use strict';
// Controlli e confronti sui testi scritti: codice fiscale, partita IVA e ricerca nell'archivio.
// Niente pagina né telefono, così le prove (prove/test_testi.py) li eseguono con QuickJS.
const Testi = (() => {
  // ---------- Codice fiscale e partita IVA ----------
  const DISPARI = {
    0: 1, 1: 0, 2: 5, 3: 7, 4: 9, 5: 13, 6: 15, 7: 17, 8: 19, 9: 21,
    A: 1, B: 0, C: 5, D: 7, E: 9, F: 13, G: 15, H: 17, I: 19, J: 21, K: 2, L: 4, M: 18,
    N: 20, O: 11, P: 3, Q: 6, R: 8, S: 12, T: 14, U: 16, V: 10, W: 22, X: 25, Y: 24, Z: 23,
  };

  // Senza spazi, in maiuscolo; "IT" davanti a 11 cifre (P.IVA scritta all'europea) si toglie.
  function codice(v) {
    const s = String(v || '').replace(/\s/g, '').toUpperCase();
    return /^IT\d{11}$/.test(s) ? s.slice(2) : s;
  }

  function pivaValida(v) {
    const s = codice(v);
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
    const s = codice(v);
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

  function stessoCodice(a, b) {
    const x = codice(a);
    return x !== '' && x === codice(b);
  }

  // Per le aziende il CF è spesso la partita IVA: uguale a quella non è un errore del CF (se la
  // P.IVA è sbagliata, l'avviso resta solo sulla P.IVA).
  function cfAccettabile(cf, piva) {
    return cfValido(cf) || stessoCodice(cf, piva);
  }

  // ---------- Ricerca ----------
  // Minuscole senza accenti; punti e apostrofi spariscono («S.r.l.» = «srl», «dell'Acqua» =
  // «dellacqua»), il resto della punteggiatura vale come spazio.
  function perRicerca(s) {
    let t = String(s || '');
    if (typeof t.normalize === 'function') t = t.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return t.toLowerCase()
      .replace(/[.'’`]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  // true se ogni parola cercata compare in almeno uno dei testi. Ricerca vuota: tutto.
  function trova(cerca, testi) {
    const parole = perRicerca(cerca).split(' ').filter(Boolean);
    if (!parole.length) return true;
    const dove = (testi || []).map(perRicerca).join(' | ');
    return parole.every((p) => dove.includes(p));
  }

  return { codice, pivaValida, cfValido, stessoCodice, cfAccettabile, perRicerca, trova };
})();
