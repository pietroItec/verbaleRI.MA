"""Modulo e tariffe (da privato\\): riferimenti tra i campi, posizioni dentro le pagine dei PDF."""
import re
import unittest
from collections import Counter

from comune import PRIVATO, campi, leggi, modulo, richiede_privato, tariffe

TIPI = {"testo", "casella", "firma", "data"}
INPUT = {None, "tel", "email", "numero", "importo", "maiuscolo"}
FORMATI = {None, "cf", "piva"}
ALLINEA = {None, "sinistra", "centro", "destra"}
TOLLERANZA = 1.0  # punti


@richiede_privato
class Modulo(unittest.TestCase):
    longMessage = False

    def test_campi(self):
        """Ogni campo ha id unico, tipo noto e una posizione (se no è una casella che apre altri campi)"""
        mod = modulo()
        ids = [c["id"] for s in mod["sezioni"] for c in s["campi"]]
        doppi = sorted(k for k, n in Counter(ids).items() if n > 1)
        self.assertFalse(doppi, "id di campo ripetuti: " + ", ".join(doppi))
        tutti = campi()
        comandano = {c.get(k) for c, _ in tutti.values() for k in ("dipendeDa", "visibileSe", "obbligatorioSe")}
        errori = []
        for c, _ in tutti.values():
            if c.get("tipo") not in TIPI:
                errori.append(f"{c['id']}: tipo '{c.get('tipo')}'")
            if c.get("input") not in INPUT:
                errori.append(f"{c['id']}: input '{c.get('input')}'")
            if c.get("formato") not in FORMATI:
                errori.append(f"{c['id']}: formato '{c.get('formato')}'")
            if not isinstance(c.get("posizioni"), list):
                errori.append(f"{c['id']}: manca l'elenco «posizioni»")
            elif not c["posizioni"] and not (c["tipo"] == "casella" and c["id"] in comandano):
                errori.append(f"{c['id']}: nessuna posizione nel PDF (senza posizione può stare solo "
                              "una casella che mostra altri campi)")
        self.assertFalse(errori, "Campi non validi:\n  " + "\n  ".join(errori))

    def test_riferimenti(self):
        """dipendeDa, visibileSe, obbligatorioSe, seSpuntato e valoreDa puntano a campi che esistono"""
        mod = modulo()
        tutti = campi()
        caselle = {i for i, (c, _) in tutti.items() if c["tipo"] == "casella"}
        errori = []
        for i, (c, _) in tutti.items():
            for chiave in ("dipendeDa", "visibileSe", "obbligatorioSe"):
                if c.get(chiave) and c[chiave] not in caselle:
                    errori.append(f"{i}.{chiave} = '{c[chiave]}' non è una casella del modulo")
            if c.get("valoreDa") and c["valoreDa"] not in tutti:
                errori.append(f"{i}.valoreDa = '{c['valoreDa']}' non è un campo del modulo")
        for s in mod["sezioni"]:
            if s.get("visibileSe") and s["visibileSe"] not in caselle:
                errori.append(f"sezione {s['id']}: visibileSe = '{s['visibileSe']}' non è una casella")
            if s.get("pagina") and s["pagina"] not in mod["pagine"]:
                errori.append(f"sezione {s['id']}: pagina '{s['pagina']}' non è in «pagine»")
        for pid, p in mod["pagine"].items():
            if p.get("seSpuntato") and p["seSpuntato"] not in caselle:
                errori.append(f"pagina {pid}: seSpuntato = '{p['seSpuntato']}' non è una casella")
        self.assertFalse(errori, "Riferimenti sbagliati nel modulo:\n  " + "\n  ".join(errori))

    def test_gruppi_e_firme(self):
        """I gruppi (scelta esclusiva) sono di caselle; soloTimbro è su firme con timbro"""
        errori = []
        gruppi = Counter()
        for i, (c, _) in campi().items():
            if c.get("gruppo"):
                gruppi[c["gruppo"]] += 1
                if c["tipo"] != "casella":
                    errori.append(f"{i}: gruppo '{c['gruppo']}' su un campo che non è una casella")
            for pos in c["posizioni"]:
                if pos.get("soloTimbro") and not (c["tipo"] == "firma" and c.get("timbro")):
                    errori.append(f"{i}: soloTimbro su un campo che non è una firma con timbro")
        errori += [f"gruppo '{g}' con una sola casella" for g, n in gruppi.items() if n < 2]
        self.assertFalse(errori, "\n  ".join(errori))

    def test_posizioni_dentro_le_pagine(self):
        """Ogni posizione sta su una pagina che esiste, dentro i bordi del PDF vuoto"""
        import pymupdf
        mod = modulo()
        errori = []
        misure = {}  # id pagina -> (larghezza, altezza)
        for nome, file in mod["modelli"].items():
            if not (PRIVATO / file).exists():
                errori.append(f"modello '{nome}': manca privato\\{file}")
        for pid, p in mod["pagine"].items():
            file = mod["modelli"].get(p["modello"])
            if not file or not (PRIVATO / file).exists():
                errori.append(f"pagina {pid}: modello '{p['modello']}' non disponibile")
                continue
            with pymupdf.open(PRIVATO / file) as doc:
                if not 0 <= p["indice"] < doc.page_count:
                    errori.append(f"pagina {pid}: indice {p['indice']} ma {file} ha {doc.page_count} pagine")
                    continue
                r = doc[p["indice"]].mediabox
                misure[pid] = (r.width, r.height)
        for i, (c, _) in campi().items():
            for pos in c["posizioni"]:
                pid = pos.get("pagina")
                if pid not in mod["pagine"]:
                    errori.append(f"{i}: pagina '{pid}' non è in «pagine»")
                    continue
                if pos.get("allinea") not in ALLINEA:
                    errori.append(f"{i}: allinea '{pos.get('allinea')}'")
                rett = pos.get("rett")
                if not (isinstance(rett, list) and len(rett) == 4 and all(isinstance(n, (int, float)) for n in rett)):
                    errori.append(f"{i} ({pid}): rett non valido")
                    continue
                x, y, w, h = rett
                if w <= 0 or h <= 0:
                    errori.append(f"{i} ({pid}): larghezza o altezza non positiva")
                if pid in misure:
                    W, H = misure[pid]
                    if x < -TOLLERANZA or y < -TOLLERANZA or x + w > W + TOLLERANZA or y + h > H + TOLLERANZA:
                        errori.append(f"{i} ({pid}): fuori dalla pagina")
        self.assertFalse(errori, "Posizioni sbagliate:\n  " + "\n  ".join(errori))

    def test_campi_usati_dal_codice(self):
        """I campi che il codice usa per nome (ragione sociale, data…) esistono nel modulo"""
        usati = set()
        for nome in ("app.js", "genera-pdf.js"):
            usati |= set(re.findall(r"\b(?:valori|v)\.([A-Za-z_]\w*)\b(?!\s*\()", leggi(nome)))
        mancanti = sorted(usati - set(campi()))
        self.assertFalse(mancanti, "Il codice usa campi che il modulo non ha più: " + ", ".join(mancanti))


@richiede_privato
class Tariffe(unittest.TestCase):
    longMessage = False

    def test_fasce(self):
        """tariffe.json: fasce crescenti, prezzi positivi, solo l'ultima senza limite"""
        t = tariffe()
        if t is None:
            self.skipTest("privato\\tariffe.json non c'è: niente prezzi suggeriti")
        fasce = t.get("fasce")
        self.assertTrue(isinstance(fasce, list) and fasce, "tariffe.json: manca l'elenco «fasce»")
        errori = []
        limite_prima = None
        for n, f in enumerate(fasce, 1):
            limiti = [k for k in ("sotto", "finoA") if k in f]
            ultima = n == len(fasce)
            if not isinstance(f.get("prezzo"), (int, float)) or f["prezzo"] <= 0:
                errori.append(f"fascia {n}: prezzo mancante o non positivo")
            if ultima:
                if limiti:
                    errori.append("l'ultima fascia non deve avere limite (vale per «oltre»)")
                continue
            if len(limiti) != 1 or not isinstance(f[limiti[0]], (int, float)):
                errori.append(f"fascia {n}: serve uno solo tra «sotto» e «finoA», numerico")
                continue
            limite = f[limiti[0]]
            if limite_prima is not None and limite <= limite_prima:
                errori.append(f"fascia {n}: limite {limite} non più alto della fascia prima ({limite_prima})")
            limite_prima = limite
        self.assertFalse(errori, "tariffe.json:\n  " + "\n  ".join(errori))

    def test_campi_kw_e_importo(self):
        """Ogni campo dei kW ha accanto il suo importo, dove l'app mette il prezzo di tariffa"""
        tutti = campi()
        kw = [i for i in tutti if i.endswith("Kw")]
        self.assertTrue(kw, "Nel modulo non c'è nessun campo …Kw: i prezzi suggeriti non comparirebbero mai")
        errori = []
        for i in kw:
            imp = i[:-2] + "Importo"
            if imp not in tutti:
                errori.append(f"{i}: manca {imp}")
            elif tutti[imp][0].get("input") != "importo":
                errori.append(f"{imp}: input non è 'importo'")
        self.assertFalse(errori, "\n  ".join(errori))
