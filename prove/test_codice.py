"""Codice: sintassi dei JavaScript, elementi di index.html usati dagli script, script Python."""
import re
import unittest
from collections import Counter

from comune import RADICE, leggi, sw


def file_js():
    """I JavaScript dell'app (non quelli di terze parti in vendor/)."""
    return [f for f in sw()["file"] if f.endswith(".js") and not f.startswith("vendor/")] + ["sw.js"]


class Codice(unittest.TestCase):
    longMessage = False

    def test_sintassi_javascript(self):
        """Tutti i file JavaScript dell'app si leggono senza errori di sintassi"""
        import quickjs
        errori = []
        for nome in file_js():
            ctx = quickjs.Context()
            try:
                # dentro una funzione mai chiamata: si controlla la sintassi senza eseguire niente
                ctx.eval("0 && function () {\n" + leggi(nome) + "\n}")
            except Exception as e:
                testo = str(e).strip().splitlines()
                riga = re.search(r"<input>:(\d+)", str(e))
                dove = f" (riga {int(riga.group(1)) - 1})" if riga else ""
                errori.append(f"{nome}{dove}: {testo[0] if testo else e}")
        self.assertFalse(errori, "Errori di sintassi (l'app non partirebbe sui telefoni):\n  " + "\n  ".join(errori))

    def test_elementi_della_pagina_esistono(self):
        """Ogni elemento cercato per id dagli script esiste in index.html, e nessun id è doppio"""
        html = leggi("index.html")
        id_html = re.findall(r'\bid="([^"]+)"', html)
        doppi = sorted(k for k, n in Counter(id_html).items() if n > 1)
        self.assertFalse(doppi, "id ripetuti in index.html: " + ", ".join(doppi))
        mancanti = []
        for nome in file_js():
            usati = set(re.findall(r"""\$\(\s*['"]([\w-]+)['"]\s*\)""", leggi(nome)))
            usati |= set(re.findall(r"""getElementById\(\s*['"]([\w-]+)['"]\s*\)""", leggi(nome)))
            mancanti += [f"{nome}: {i}" for i in sorted(usati - set(id_html))]
        self.assertFalse(mancanti, "Elementi cercati dagli script ma assenti in index.html "
                         "(all'avvio l'app si fermerebbe con un errore):\n  " + "\n  ".join(mancanti))

    def test_script_python(self):
        """Gli script Python di strumenti\\ e prove\\ si leggono senza errori di sintassi"""
        errori = []
        for f in sorted((RADICE / "strumenti").glob("*.py")) + sorted((RADICE / "prove").glob("*.py")):
            try:
                compile(f.read_text(encoding="utf-8"), str(f), "exec")
            except SyntaxError as e:
                errori.append(f"{f.relative_to(RADICE)} (riga {e.lineno}): {e.msg}")
        self.assertFalse(errori, "Errori di sintassi:\n  " + "\n  ".join(errori))
