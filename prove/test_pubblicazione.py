"""Privacy: il modulo in chiaro non deve mai finire su GitHub (che pubblica tutto su Pages)."""
import re
import unittest
from fnmatch import fnmatch

from comune import PRIVATO, RADICE, ignorati, modulo, pubblicabili, richiede_privato, tariffe

VIETATI = ["*.pdf", "*.xls", "*.xlsx", "*.xlsm", "*.bin", "privato/*", "*password*"]
PERMESSI = {"dati.bin"}
MIN_LUNGHEZZA = 25  # le stringhe più corte («Data», «Firma») possono comparire anche nel codice
BINARI = {".png", ".bin"}


def testo_pubblicabile():
    """(percorso, testo) di ogni file di testo che può finire su GitHub."""
    for p in pubblicabili():
        f = RADICE / p
        if f.suffix.lower() in BINARI or not f.is_file():
            continue
        yield p, " ".join(f.read_bytes().decode("utf-8", "ignore").split())


class Pubblicazione(unittest.TestCase):
    longMessage = False

    def test_nessun_file_del_modulo_in_git(self):
        """Nessun PDF, Excel, privato\\ o pacchetto di prova tra i file che vanno su GitHub"""
        trovati = [p for p in pubblicabili()
                   if p not in PERMESSI and any(fnmatch(p.lower(), v) for v in VIETATI)]
        self.assertFalse(trovati, "Questi file non devono andare su GitHub: " + ", ".join(trovati)
                         + ". Toglili con «git rm --cached <file>» e controlla .gitignore.")

    def test_gitignore_protegge_il_modulo(self):
        """.gitignore esclude ancora PDF, Excel, privato\\ e pacchetti di prova, ma non dati.bin"""
        prove = ["privato/x.json", "modulo.pdf", "modulo.xls", "modulo.xlsx", "dati-prova.bin", "altro.bin"]
        esclusi = ignorati(prove + ["dati.bin"])
        mancanti = [p for p in prove if p not in esclusi]
        self.assertFalse(mancanti, ".gitignore non esclude più: " + ", ".join(mancanti))
        self.assertNotIn("dati.bin", esclusi, ".gitignore esclude dati.bin: l'app online non avrebbe il modulo.")

    def test_nessun_pdf_o_excel_nascosto(self):
        """Nessun file che sia in realtà un PDF o un Excel, anche con un altro nome o in base64"""
        trovati = []
        for p in pubblicabili():
            f = RADICE / p
            if not f.is_file() or p in PERMESSI:
                continue
            dati = f.read_bytes()
            if dati.startswith(b"%PDF-") or dati.startswith(bytes.fromhex("D0CF11E0A1B11AE1")):
                trovati.append(p)
            elif re.search(rb"JVBERi0[A-Za-z0-9+/]{200}", dati):  # "%PDF-" in base64
                trovati.append(p + " (PDF in base64)")
        self.assertFalse(trovati, "Sembrano PDF o file Excel: " + ", ".join(trovati))

    @richiede_privato
    def test_testi_del_modulo_non_pubblicati(self):
        """Etichette, titoli, note e tariffe del modulo non compaiono nei file pubblicati"""
        mod = modulo()
        frasi = {mod.get("titolo", ""), mod.get("sottotitolo", "")}
        for s in mod["sezioni"]:
            frasi |= {s.get("titolo", ""), s.get("nota", "")}
            for c in s["campi"]:
                frasi |= {c.get("etichetta", ""), c.get("avviso", "")}
        t = tariffe()
        if t:
            frasi.add(t.get("nota", ""))
        frasi = {" ".join(f.split()) for f in frasi}
        frasi = {f for f in frasi if len(f) >= MIN_LUNGHEZZA}
        self.assertTrue(frasi, "Nessuna frase del modulo da cercare: privato\\ è vuoto?")
        trovati = []
        for p, testo in testo_pubblicabile():
            n = sum(1 for f in frasi if f in testo)
            if n:
                trovati.append(f"{p} ({n} {'frase' if n == 1 else 'frasi'})")
        self.assertFalse(trovati, "Testi del modulo in file che vanno online: " + ", ".join(trovati)
                         + ". Devono stare solo cifrati in dati.bin.")

    @richiede_privato
    def test_password_di_prova_non_pubblicata(self):
        """La password di prova di privato\\ non compare nei file pubblicati"""
        f = PRIVATO / "password-prova.txt"
        if not f.exists():
            self.skipTest("privato\\password-prova.txt non c'è")
        password = f.read_text(encoding="utf-8-sig").strip()
        self.assertGreaterEqual(len(password), 6, "privato\\password-prova.txt è vuoto o quasi")
        trovati = [p for p, testo in testo_pubblicabile() if password in testo]
        self.assertFalse(trovati, "La password di prova è scritta in: " + ", ".join(trovati))
