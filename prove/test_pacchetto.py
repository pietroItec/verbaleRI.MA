"""dati.bin: formato, allineamento con privato\\ e con quello che cifratura.js sa leggere."""
import contextlib
import io
import json
import os
import re
import secrets
import tempfile
import unittest
from argparse import Namespace
from pathlib import Path

from comune import (PRIVATO, RADICE, a_head, intestazione_dati, js_valuta, leggi, rev_dati,
                    richiede_privato, strumento)


def formato(testo):
    m = re.search(r"const FORMATO = (\d+);", testo)
    return int(m.group(1)) if m else None


def chiavi_restituite(testo):
    """Chiavi dell'oggetto che Cifratura.decifra restituisce (quello che si salva sul telefono)."""
    m = re.search(r"return\s*\{\s*formato:\s*FORMATO\s*,(.*?)\};", testo, re.S)
    return {re.match(r"\s*(\w+)", p).group(1) for p in m.group(1).split(",") if p.strip()} if m else None


class Pacchetto(unittest.TestCase):
    longMessage = False

    def test_intestazione_dati_bin(self):
        """dati.bin ha un'intestazione valida (RIMA1, versione revNN-xxxxxxxxxx, almeno 600000 iterazioni)"""
        magia, versione, iterazioni, fine, dimensione = intestazione_dati()
        self.assertEqual(magia, b"RIMA1", "dati.bin non comincia con RIMA1: non è un pacchetto del modulo")
        self.assertRegex(versione, r"^rev\d+-[0-9a-f]{10}$", f"Versione di dati.bin strana: '{versione}'")
        self.assertGreaterEqual(iterazioni, 600_000, f"dati.bin ha solo {iterazioni} iterazioni PBKDF2: "
                                "è un pacchetto di prova? Rigeneralo con crea-pacchetto.py.")
        self.assertGreater(dimensione, fine + 1000, "dati.bin è quasi vuoto")

    def test_magia_uguale_in_js_e_python(self):
        """cifratura.js e crea-pacchetto.py usano la stessa intestazione"""
        js = re.search(r"const MAGIA = '([^']+)'", leggi("cifratura.js")).group(1)
        self.assertEqual(js, strumento("crea-pacchetto").MAGIA.decode(),
                         "MAGIA diversa tra cifratura.js e crea-pacchetto.py: l'app non riconoscerebbe dati.bin")

    def test_intestazione_letta_come_in_python(self):
        """cifratura.js legge l'intestazione di dati.bin come crea-pacchetto.py"""
        _, versione, iterazioni, fine, _ = intestazione_dati()
        primi = list((RADICE / "dati.bin").read_bytes()[:fine + 16])
        letto = js_valuta(leggi("cifratura.js"),
                          f"Cifratura.leggiIntestazione(new Uint8Array({primi}).buffer)")
        self.assertEqual((letto["versione"], letto["iterazioni"], letto["fine"]), (versione, iterazioni, fine),
                         "cifratura.js legge l'intestazione di dati.bin in modo diverso da Python")
        errore = js_valuta(leggi("cifratura.js"),
                           "(() => { try { Cifratura.leggiIntestazione(new Uint8Array(50).buffer); return ''; }"
                           " catch (e) { return e.message; } })()")
        self.assertEqual(errore, "formato", "Un file che non è un pacchetto deve dare l'errore 'formato'")

    def test_pacchetto_completo(self):
        """Un pacchetto salvato da un'app vecchia (FORMATO più basso) chiede di nuovo la password"""
        f = formato(leggi("cifratura.js"))
        self.assertIsNotNone(f, "Non trovo 'const FORMATO = N;' in cifratura.js")
        esiti = js_valuta(leggi("cifratura.js"),
                          f"[Cifratura.completo({{ formato: {f} }}), Cifratura.completo({{ formato: {f - 1} }}),"
                          " Cifratura.completo({})]")
        self.assertEqual(esiti, [True, False, False],
                         "Cifratura.completo non riconosce più i pacchetti salvati da un'app vecchia")

    def test_formato_aumentato_se_cambiano_i_dati(self):
        """Se cifratura.js comincia a tenere un dato nuovo di dati.bin, FORMATO è aumentato"""
        testo_head = a_head("cifratura.js")
        if testo_head is None:
            self.skipTest("cifratura.js non c'è nell'ultimo commit")
        ora, prima = chiavi_restituite(leggi("cifratura.js")), chiavi_restituite(testo_head)
        self.assertIsNotNone(ora, "Non trovo in cifratura.js il 'return { formato: FORMATO, … }' di decifra()")
        if prima is None or ora == prima:
            return
        self.assertGreater(formato(leggi("cifratura.js")), formato(testo_head),
                           f"Cifratura.decifra ora tiene {sorted(ora)} (prima {sorted(prima)}) ma FORMATO non è "
                           "aumentato: i telefoni con il pacchetto vecchio non chiederebbero la password e "
                           "resterebbero senza il dato nuovo (com'è successo con le tariffe).")

    @richiede_privato
    def test_cifratura_legge_tutti_i_dati(self):
        """cifratura.js legge tutto quello che crea-pacchetto.py mette in dati.bin"""
        chiaro, _ = strumento("crea-pacchetto").contenuto(PRIVATO, rev_dati())
        chiavi = set(json.loads(chiaro)) - {"sorgenti"}  # sorgenti: solo per --decifra
        lette = set(re.findall(r"\bcontenuto\.(\w+)", leggi("cifratura.js")))
        mancanti = sorted(chiavi - lette)
        self.assertFalse(mancanti, f"dati.bin contiene {', '.join(mancanti)} ma cifratura.js non lo legge: "
                         "aggiungilo all'oggetto restituito da decifra() e aumenta FORMATO.")

    @richiede_privato
    def test_dati_bin_aggiornato(self):
        """dati.bin è stato rigenerato dopo l'ultima modifica di privato\\"""
        rev = rev_dati()
        if not (PRIVATO / f"modulo-{rev}.json").exists():
            self.fail(f"dati.bin è della {rev} ma in privato\\ non c'è modulo-{rev}.json")
        _, attesa = strumento("crea-pacchetto").contenuto(PRIVATO, rev)
        _, versione, *_ = intestazione_dati()
        self.assertEqual(versione, attesa,
                         f"privato\\ è cambiato dopo l'ultimo dati.bin (dati.bin: {versione}, privato\\: {attesa}). "
                         "Rigeneralo con «.venv\\Scripts\\python strumenti\\crea-pacchetto.py»: la password la "
                         "scrive solo chi mantiene l'app.")

    def test_andata_e_ritorno(self):
        """crea-pacchetto.py cifra e decifra un modulo finto senza perdere niente"""
        cp = strumento("crea-pacchetto")
        variabile = "RIMA_PROVE_PASSWORD"
        iterazioni = cp.ITERAZIONI
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            sorg, dest, pacchetto = tmp / "sorg", tmp / "dest", tmp / "prova.bin"
            sorg.mkdir()
            file = {
                "modulo-rev99.json": json.dumps({"versione": "rev99", "modelli": {"principale": "finto.pdf"},
                                                 "pagine": {}, "sezioni": []}),
                "schema-rev99.json": "{}",
                "geometria-rev99.json": "{}",
                "tariffe.json": json.dumps({"fasce": [{"prezzo": 1}]}),
            }
            for nome, testo in file.items():
                (sorg / nome).write_text(testo, encoding="utf-8")
            (sorg / "finto.pdf").write_bytes(secrets.token_bytes(2000))
            os.environ[variabile] = secrets.token_urlsafe(16)
            cp.ITERAZIONI = 1000  # solo per fare presto: la cifratura è la stessa
            try:
                with contextlib.redirect_stdout(io.StringIO()):
                    cp.cifra(Namespace(cartella=str(sorg), rev="rev99", file=str(pacchetto), password_env=variabile))
                    cp.decifra(Namespace(cartella=str(dest), file=str(pacchetto), password_env=variabile))
                os.environ[variabile] = "password-sbagliata"
                with contextlib.redirect_stdout(io.StringIO()), self.assertRaises(SystemExit):
                    cp.decifra(Namespace(cartella=str(tmp / "no"), file=str(pacchetto), password_env=variabile))
            finally:
                cp.ITERAZIONI = iterazioni
                os.environ.pop(variabile, None)
            self.assertEqual(intestazione_dati(pacchetto)[1], cp.contenuto(sorg, "rev99")[1])
            self.assertEqual((dest / "finto.pdf").read_bytes(), (sorg / "finto.pdf").read_bytes())
            for nome in file:
                self.assertEqual(json.loads((dest / nome).read_text(encoding="utf-8")),
                                 json.loads(file[nome]), f"{nome} cambiato dopo cifra e decifra")
