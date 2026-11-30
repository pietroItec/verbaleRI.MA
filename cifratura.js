'use strict';
// Lettura e decifratura del pacchetto del modulo (dati.bin).
// Il formato è descritto in strumenti/crea-pacchetto.py: intestazione in chiaro (anche dato
// autenticato) + testo cifrato AES-256-GCM, chiave da PBKDF2-SHA256.
const Cifratura = (() => {
  const MAGIA = 'RIMA1';
  // Cosa tiene il pacchetto salvato sul telefono. Va aumentato quando decifra() comincia a tenere
  // un dato nuovo di dati.bin: il telefono con un pacchetto più vecchio richiede la password (senza
  // password dati.bin non si può decifrare di nuovo). 2 = con le tariffe.
  // Serve perché un'app vecchia può decifrare un dati.bin nuovo e perdere i dati che non conosce:
  // il pacchetto salvato ha la versione giusta ma gli mancano dei pezzi.
  const FORMATO = 2;

  function leggiIntestazione(buf) {
    const b = new Uint8Array(buf);
    if (b.length < 40 || String.fromCharCode(...b.subarray(0, 5)) !== MAGIA) {
      throw new Error('formato');
    }
    let p = 5;
    const lv = b[p];
    const versione = String.fromCharCode(...b.subarray(p + 1, p + 1 + lv));
    p += 1 + lv;
    const iterazioni = ((b[p] << 24) >>> 0) + (b[p + 1] << 16) + (b[p + 2] << 8) + b[p + 3];
    const sale = b.slice(p + 4, p + 20);
    const iv = b.slice(p + 20, p + 32);
    return { versione, iterazioni, sale, iv, fine: p + 32 };
  }

  async function decifra(buf, password) {
    const t = leggiIntestazione(buf);
    const base = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const chiave = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: t.sale, iterations: t.iterazioni, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const b = new Uint8Array(buf);
    let chiaro;
    try {
      chiaro = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: t.iv, additionalData: b.slice(0, t.fine) }, chiave, b.slice(t.fine));
    } catch (e) {
      throw new Error('password');
    }
    const contenuto = JSON.parse(new TextDecoder().decode(chiaro));
    const modelli = {};
    for (const [nome, b64] of Object.entries(contenuto.modelli)) {
      const s = atob(b64);
      const u = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      modelli[nome] = u;
    }
    return { formato: FORMATO, versione: t.versione, modulo: contenuto.modulo, modelli, tariffe: contenuto.tariffe || null };
  }

  // Pacchetti salvati prima di "formato": senza tariffe vengono da un'app vecchia (formato 1).
  function completo(p) {
    return (p.formato || ('tariffe' in p ? 2 : 1)) >= FORMATO;
  }

  return { leggiIntestazione, decifra, completo };
})();
