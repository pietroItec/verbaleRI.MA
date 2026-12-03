"""Aggiornamenti: VERSIONE di sw.js, novità e file in cache per l'uso senza rete."""
import json
import re
import unittest
from datetime import date

from comune import RADICE, a_head, cambiati_da_head, leggi, novita, numero_versione, pubblicabili, sw


class Versioni(unittest.TestCase):
    longMessage = False

    def test_versione_uguale_alle_novita(self):
        """VERSIONE in sw.js ha lo stesso numero dell'ultima voce di novita.js"""
        v = sw()["versione"]
        n = novita()[0]["versione"]
        self.assertEqual(v, f"incarico-v{n}",
                         f"sw.js ha VERSIONE = '{v}' ma l'ultima voce di novita.js è la {n}: "
                         f"porta VERSIONE a 'incarico-v{n}'.")

    def test_novita_in_ordine(self):
        """novita.js: la più recente in cima, numeri decrescenti, date valide, voci non vuote"""
        voci = novita()
        self.assertTrue(voci, "novita.js è vuoto")
        prima = None
        for n in voci:
            self.assertIsInstance(n.get("versione"), int, f"Voce di novita.js senza numero di versione: {n}")
            try:
                giorno = date.fromisoformat(n.get("data", ""))
            except ValueError:
                self.fail(f"novita.js, versione {n['versione']}: data '{n.get('data')}' non nel formato AAAA-MM-GG")
            testi = n.get("voci")
            self.assertTrue(isinstance(testi, list) and testi and all(isinstance(t, str) and t.strip() for t in testi),
                            f"novita.js, versione {n['versione']}: servono delle voci (frasi non vuote)")
            if prima:
                self.assertLess(n["versione"], prima["versione"],
                                f"novita.js: la versione {n['versione']} sta sotto la {prima['versione']}, "
                                "le voci vanno dalla più recente alla più vecchia")
                self.assertLessEqual(giorno, date.fromisoformat(prima["data"]),
                                     f"novita.js: la versione {n['versione']} ha una data più recente della {prima['versione']}")
            prima = n

    def test_versione_aumentata_se_cambia_l_app(self):
        """Se cambia un file dell'app (in cache sul telefono), VERSIONE e novità sono aumentate"""
        testo_head = a_head("sw.js")
        if testo_head is None:
            self.skipTest("sw.js non c'è nell'ultimo commit")
        file_app = {f for f in sw()["file"] if f != "./"} | {"sw.js"}
        cambiati = sorted(cambiati_da_head() & file_app)
        if not cambiati:
            return
        prima = numero_versione(sw(testo_head)["versione"])
        ora = numero_versione(sw()["versione"])
        if prima is None or ora is None:
            self.fail("VERSIONE in sw.js non ha la forma 'incarico-vN' (ora o nell'ultimo commit)")
        self.assertGreater(ora, prima,
                        f"Sono cambiati {', '.join(cambiati)} ma VERSIONE in sw.js è ancora 'incarico-v{ora}' "
                        f"(nell'ultimo commit: v{prima}). Aggiungi in cima a novita.js la voce {prima + 1} "
                        f"(frasi semplici per chi usa l'app) e porta VERSIONE a 'incarico-v{prima + 1}', "
                        "altrimenti i telefoni restano con la copia vecchia.")
        n_prima = novita(a_head("novita.js"))[0]["versione"] if a_head("novita.js") else 0
        self.assertGreater(novita()[0]["versione"], n_prima,
                           "VERSIONE è aumentata ma in novita.js manca la voce nuova.")

    def test_file_in_cache_esistono(self):
        """Ogni file della lista FILE di sw.js esiste e va su GitHub"""
        file = [f for f in sw()["file"] if f != "./"]
        mancanti = [f for f in file if not (RADICE / f).is_file()]
        self.assertFalse(mancanti, "sw.js mette in cache file che non ci sono: " + ", ".join(mancanti))
        online = set(pubblicabili())
        fuori = [f for f in file if f not in online]
        self.assertFalse(fuori, "File in cache ma esclusi da git (online non ci sarebbero): " + ", ".join(fuori))

    def test_file_usati_sono_in_cache(self):
        """Script, stili, icone e manifest usati dall'app sono nella lista FILE di sw.js (servono senza rete)"""
        usati = set()
        html = leggi("index.html")
        for tag in re.findall(r"<(?:script|link|img)\b[^>]*>", html):
            m = re.search(r'\b(?:src|href)="([^"]+)"', tag)
            if m and not re.match(r"^(?:[a-z]+:|//|#)", m.group(1)):
                usati.add(m.group(1))
        manifest = json.loads(leggi("manifest.webmanifest"))
        usati |= {i["src"] for i in manifest.get("icons", [])}
        usati |= {p.name for p in RADICE.glob("*.js") if p.name != "sw.js"}
        mancanti = sorted(usati - set(sw()["file"]))
        self.assertFalse(mancanti, "Mancano nella lista FILE di sw.js (senza rete l'app non li trova): "
                         + ", ".join(mancanti))
