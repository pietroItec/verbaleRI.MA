"""Calcola la posizione nel PDF di ogni campo del modulo e scrive il modulo completo per l'app.

    .venv\\Scripts\\python strumenti\\estrai-campi.py [--rev rev09] [--cartella privato] [--xls file.xls]

Legge da <cartella>:
  schema-<rev>.json     sezioni, campi e celle Excel di ogni campo (scritto a mano dal foglio)
  geometria-<rev>.json  bordi di colonne e righe del foglio (da esporta-modelli.ps1)
  i PDF vuoti indicati nello schema (da esporta-modelli.ps1)
e dal file Excel l'allineamento, il corpo e il grassetto della cella di ogni campo, così il testo
esce come quando si compila il foglio.
Scrive <cartella>/modulo-<rev>.json: lo schema con le sezioni ripetute espanse e, per ogni campo,
i rettangoli in coordinate pdf-lib (punti, origine in basso a sinistra).

Nessuna coordinata è scritta a mano: per ogni pagina si cerca la scala e lo spostamento che
portano le celle Excel sui segmenti dei bordi disegnati nel PDF, e ogni casella deve avere i suoi
quattro lati nel PDF, altrimenti lo script si ferma.

Un testo con "maschera" copre di bianco quello che è stampato sotto prima di scriverci (es. un
testo libero al posto di caselle stampate); "allarga" (punti) estende la maschera oltre la cella,
per coprire anche i bordi delle caselle. Un campo con "posizioni": [] non si stampa: serve solo a
mostrare altri campi nell'app (es. la casella «Altro» che apre un testo libero).

Le pagine che non vengono dal foglio Excel (senza "righe" nello schema, come l'informativa
privacy MD.003 fatta in Word) usano al posto di "cella" un "segnaposto": l'etichetta stampata
prima della riga di puntini da compilare (es. "Data" per "Data……"). Il campo prende la posizione
dei puntini; per le firme il riquadro è alto "altezza" punti, centrato sulla riga.
"""
import argparse
import bisect
import copy
import json
import re
import sys
from collections import Counter
from pathlib import Path

import pymupdf
import xlrd

TOLLERANZA = 0.6  # punti: scarto massimo tra bordo previsto e segmento nel PDF
# allineamento orizzontale delle celle .xls (xlrd) -> allineamento nell'app
ALLINEAMENTI = {0: "sinistra", 1: "sinistra", 2: "centro", 3: "destra", 4: "sinistra",
                5: "sinistra", 6: "centro", 7: "centro"}


def formato_cella(libro, foglio, cella):
    """Allineamento, corpo (pt), grassetto e colore (None se nero) della prima cella dell'intervallo."""
    c1, r1, _, _ = intervallo(cella)
    xf = libro.xf_list[foglio.cell_xf_index(r1 - 1, c1 - 1)]
    font = libro.font_list[xf.font_index]
    colore = libro.colour_map.get(font.colour_index)
    if colore in (None, (0, 0, 0)):
        colore = None
    return ALLINEAMENTI.get(xf.alignment.hor_align, "sinistra"), font.height / 20, bool(font.bold), colore


def fallisci(msg):
    sys.exit(f"estrai-campi: {msg}")


def colonna(lettere):
    n = 0
    for ch in lettere:
        n = n * 26 + (ord(ch) - 64)
    return n


def intervallo(cella):
    """'J12:X12' -> (col1, riga1, col2, riga2), indici da 1."""
    parti = cella.split(":")
    if len(parti) == 1:
        parti = parti * 2
    out = []
    for p in parti:
        m = re.fullmatch(r"([A-Z]+)(\d+)", p)
        if not m:
            fallisci(f"cella non valida: {cella}")
        out.append((colonna(m.group(1)), int(m.group(2))))
    (c1, r1), (c2, r2) = out
    return c1, r1, c2, r2


def sposta_righe(cella, delta):
    return re.sub(r"(\d+)", lambda m: str(int(m.group(1)) + delta), cella)


def espandi(schema):
    """Sostituisce le sezioni con 'ripeti' con le loro copie numerate."""
    sezioni = []
    for sez in schema["sezioni"]:
        n_volte = sez.get("ripeti")
        if not n_volte:
            sezioni.append(sez)
            continue
        for n in range(1, n_volte + 1):
            delta = (n - 1) * sez["passoRighe"]
            testo = json.dumps({k: v for k, v in sez.items() if k not in ("ripeti", "passoRighe")})
            copia = json.loads(testo.replace("{n}", str(n)))
            for campo in copia["campi"]:
                if "cella" in campo:
                    campo["cella"] = sposta_righe(campo["cella"], delta)
                for pos in campo.get("posizioni", []):
                    pos["cella"] = sposta_righe(pos["cella"], delta)
            sezioni.append(copia)
    out = copy.deepcopy(schema)
    out["sezioni"] = sezioni
    return out


def posizioni(campo, sezione):
    if "posizioni" in campo:
        return campo["posizioni"]
    pagina = campo.get("pagina", sezione.get("pagina"))
    if not pagina or "cella" not in campo:
        fallisci(f"campo {campo['id']}: manca pagina o cella")
    return [{"pagina": pagina, "cella": campo["cella"]}]


def rettangolo_excel(cella, geo):
    """Rettangolo della cella nel foglio (punti, origine in A1): x0, y0, x1, y1."""
    c1, r1, c2, r2 = intervallo(cella)
    col, rig = geo["colonne"], geo["righe"]
    return col[c1 - 1], rig[r1 - 1], col[c2], rig[r2]


PUNTINI = ".…"  # punto e puntini di sospensione (Word)


def segnaposto(pg, etichetta):
    """Riga di puntini subito dopo l'etichetta: (x0, x1, linea di base, alto, basso, corpo) in
    coordinate PyMuPDF (origine in alto). Deve essercene una sola nella pagina."""
    trovati = []
    for blocco in pg.get_text("rawdict")["blocks"]:
        for riga in blocco.get("lines", []):
            car = [(c, s["size"]) for s in riga["spans"] for c in s["chars"]]
            testo = "".join(c["c"] for c, _ in car)
            for m in re.finditer(re.escape(etichetta) + rf"\s*([{PUNTINI}]{{3,}})", testo):
                punti = car[m.start(1):m.end(1)]
                trovati.append((punti[0][0]["bbox"][0], punti[-1][0]["bbox"][2], punti[0][0]["origin"][1],
                                min(c["bbox"][1] for c, _ in punti), max(c["bbox"][3] for c, _ in punti),
                                punti[0][1]))
    if len(trovati) != 1:
        fallisci(f"segnaposto «{etichetta}»: trovato {len(trovati)} volte nel PDF invece di una")
    return trovati[0]


def rettangolo_segnaposto(campo, pos, pg):
    """Posizione di un campo di una pagina senza foglio Excel, dai puntini dopo l'etichetta."""
    x0, x1, base, alto, basso, corpo = segnaposto(pg, pos["segnaposto"])
    h = pg.rect.height
    if campo["tipo"] == "firma":
        altezza = pos.get("altezza", 40)
        centro = (alto + basso) / 2
        pos["rett"] = [round(x0, 2), round(h - centro - altezza / 2, 2), round(x1 - x0, 2), altezza]
    elif campo["tipo"] in ("testo", "data"):
        # il bordo inferiore è la linea di base dei puntini: il testo ci va sopra, come sulle righe
        pos["rett"] = [round(x0, 2), round(h - base, 2), round(x1 - x0, 2), 10]
        pos["allinea"] = pos.get("allinea", "centro")
        pos["corpo"] = pos.get("corpo", round(max(corpo, 8), 2))  # come i dati scritti su MD.001
    else:
        fallisci(f"campo {campo['id']}: segnaposto solo per testi, date e firme")


def segmenti(pagina_pdf):
    oriz, vert = [], []
    for g in pagina_pdf.get_drawings():
        for it in g["items"]:
            if it[0] != "l":
                continue
            a, b = it[1], it[2]
            if abs(a.y - b.y) < 0.2:
                oriz.append((a.y, min(a.x, b.x), max(a.x, b.x)))
            elif abs(a.x - b.x) < 0.2:
                vert.append((a.x, min(a.y, b.y), max(a.y, b.y)))
    return oriz, vert


def adatta_asse(previsti, presenti, scale, spostamento):
    """Trova scala e spostamento di un asse (pdf = spost + scala * excel).

    previsti: coordinate dei bordi delle celle dei campi (foglio Excel, relative all'origine);
    presenti: coordinate dei segmenti disegnati nel PDF. Le colonne del foglio sono tutte uguali,
    quindi lo spostamento non si può indovinare dai soli bordi: la centratura della stampa
    (spostamento(scala)) lo dà a meno di un paio di punti, e lo si cerca solo in quei ±4 pt.
    Si sceglie la coppia scala/spostamento che allinea più bordi e poi si affina coi minimi
    quadrati. Excel stampa con scale diverse in orizzontale e in verticale: un asse alla volta."""
    previsti = sorted(set(round(v, 2) for v in previsti))
    presenti = sorted(set(round(v, 1) for v in presenti))

    def vicino(x):
        i = bisect.bisect_left(presenti, x)
        return min(presenti[max(i - 1, 0):i + 1], key=lambda q: abs(q - x))

    migliore = None
    for s in scale:
        base = spostamento(s)
        for k in range(-40, 41):
            d = base + k / 10
            err = [abs(vicino(d + s * p) - (d + s * p)) for p in previsti]
            buoni = [e for e in err if e < TOLLERANZA]
            chiave = (len(buoni), -sum(buoni))
            if migliore is None or chiave > migliore[0]:
                migliore = (chiave, s, d)
    _, s, d = migliore
    # affinamento: coppie entro TOLLERANZA, retta ai minimi quadrati
    for _ in range(3):
        coppie = []
        for p in previsti:
            q = vicino(d + s * p)
            if abs(q - (d + s * p)) < TOLLERANZA:
                coppie.append((p, q))
        if len(coppie) < 4:
            fallisci("troppo pochi bordi allineati")
        n = len(coppie)
        mp = sum(p for p, _ in coppie) / n
        mq = sum(q for _, q in coppie) / n
        var = sum((p - mp) ** 2 for p, _ in coppie)
        s = sum((p - mp) * (q - mq) for p, q in coppie) / var
        d = mq - s * mp
    scarto = max(abs(q - (d + s * p)) for p, q in coppie)
    return s, d, len(coppie), len(previsti), scarto


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rev", default="rev09")
    ap.add_argument("--cartella", default=str(Path(__file__).resolve().parent.parent / "privato"))
    ap.add_argument("--xls", default=str(Path(__file__).resolve().parent.parent / "MD.001_rev09 Incarico DPR462-01.xls"))
    args = ap.parse_args()
    cart = Path(args.cartella)

    schema = espandi(json.loads((cart / f"schema-{args.rev}.json").read_text(encoding="utf-8")))
    geo = json.loads((cart / f"geometria-{args.rev}.json").read_text(encoding="utf-8-sig"))
    pdf = {nome: pymupdf.open(cart / file) for nome, file in schema["modelli"].items()}
    libro = xlrd.open_workbook(args.xls, formatting_info=True)
    foglio = libro.sheet_by_name("INCARICO")

    # Campi per pagina
    per_pagina = {pid: [] for pid in schema["pagine"]}
    ids = set()
    for sez in schema["sezioni"]:
        for campo in sez["campi"]:
            if campo["id"] in ids:
                fallisci(f"id ripetuto: {campo['id']}")
            ids.add(campo["id"])
            campo["posizioni"] = posizioni(campo, sez)
            for pos in campo["posizioni"]:
                if pos["pagina"] not in per_pagina:
                    fallisci(f"campo {campo['id']}: pagina {pos['pagina']} sconosciuta")
                per_pagina[pos["pagina"]].append((campo, pos))

    problemi = []
    for pid, info in schema["pagine"].items():
        pg = pdf[info["modello"]][info["indice"]]
        if "righe" not in info:  # pagina non stampata dal foglio Excel: posizioni dai segnaposto
            for campo, pos in per_pagina[pid]:
                if "segnaposto" not in pos:
                    fallisci(f"campo {campo['id']}: la pagina {pid} non viene dal foglio, serve un segnaposto")
                rettangolo_segnaposto(campo, pos, pg)
            print(f"{pid}: {len(per_pagina[pid])} campi dai segnaposto")
            continue
        oriz, vert = segmenti(pg)
        origine = (geo["colonne"][0], geo["righe"][info["righe"][0] - 1])
        rett = [rettangolo_excel(pos["cella"], geo) for campo, pos in per_pagina[pid]
                if campo["tipo"] != "firma" and not pos.get("maschera")]
        prev_x = [v - origine[0] for r in rett for v in (r[0], r[2])]
        prev_y = [v - origine[1] for r in rett for v in (r[1], r[3])]
        pres_x = [v[0] for v in vert] + [e for _, a, b in oriz for e in (a, b)]
        pres_y = [v[0] for v in oriz] + [e for _, a, b in vert for e in (a, b)]
        z = geo["zoom"] / 100
        ml, mt, mr, mb = geo["margini"]
        larg = geo["colonne"][41] - geo["colonne"][0]  # area di stampa A:AO
        alt = geo["righe"][info["righe"][1]] - origine[1]
        W, H = pg.rect.width, pg.rect.height
        sx, dx, nx, tx, ex = adatta_asse(prev_x, pres_x, [z + i / 2000 for i in range(-40, 121)],
                                         lambda s: ml + (W - ml - mr - s * larg) / 2)
        sy, dy, ny, ty, ey = adatta_asse(prev_y, pres_y, [z + i / 2000 for i in range(-40, 41)],
                                         lambda s: mt + (H - mt - mb - s * alt) / 2)
        print(f"{pid}: x = {dx:.2f} + {sx:.4f}*X ({nx}/{tx} bordi, scarto max {ex:.2f}); "
              f"y = {dy:.2f} + {sy:.4f}*Y ({ny}/{ty} bordi, scarto max {ey:.2f})")

        def in_pdf(r):
            x0, y0, x1, y1 = r
            return (dx + sx * (x0 - origine[0]), dy + sy * (y0 - origine[1]),
                    dx + sx * (x1 - origine[0]), dy + sy * (y1 - origine[1]))

        # Bordo trovato nel PDF vicino a quello previsto: si usa la sua posizione esatta.
        def riga_pdf(y, x0, x1):
            ok = [s[0] for s in oriz if abs(s[0] - y) < TOLLERANZA and s[1] <= x0 + 1.5 and s[2] >= x1 - 1.5]
            return min(ok, key=lambda v: abs(v - y)) if ok else None

        def colonna_pdf(x, y0, y1):
            ok = [s[0] for s in vert if abs(s[0] - x) < TOLLERANZA and s[1] <= y0 + 1.5 and s[2] >= y1 - 1.5]
            return min(ok, key=lambda v: abs(v - x)) if ok else None

        for campo, pos in per_pagina[pid]:
            x0, y0, x1, y1 = in_pdf(rettangolo_excel(pos["cella"], geo))
            if campo["tipo"] == "casella":
                lati = [riga_pdf(y0, x0, x1), riga_pdf(y1, x0, x1), colonna_pdf(x0, y0, y1), colonna_pdf(x1, y0, y1)]
                if None in lati:
                    fallisci(f"casella {campo['id']} ({pos['cella']}): lati non trovati nel PDF {lati}")
                y0, y1, x0, x1 = lati
            elif campo["tipo"] in ("testo", "data") and not pos.get("maschera"):
                sotto = riga_pdf(y1, x0, x1)
                if sotto is None:
                    problemi.append(f"{campo['id']} ({pid} {pos['cella']}): nessuna riga sotto il campo")
                else:
                    y1 = sotto
            h = pg.rect.height
            # allarga: la maschera copre anche i bordi disegnati sulle celle (es. caselle da nascondere)
            a = pos.get("allarga", 0)
            x0, y0, x1, y1 = x0 - a, y0 - a, x1 + a, y1 + a
            pos["rett"] = [round(x0, 2), round(h - y1, 2), round(x1 - x0, 2), round(y1 - y0, 2)]
            if campo["tipo"] in ("testo", "data"):
                allinea, corpo, grassetto, colore = formato_cella(libro, foglio, pos["cella"])
                pos["allinea"] = campo.get("allinea", allinea)  # lo schema può forzarlo
                pos["corpo"] = round(corpo * sy, 2)  # il foglio si stampa in scala
                if grassetto:
                    pos["grassetto"] = True
                if colore:
                    pos["colore"] = [round(v / 255, 3) for v in colore]

    for p in problemi:
        print("  nota:", p)

    for pid, info in schema["pagine"].items():
        info.pop("righe", None)
    for sez in schema["sezioni"]:
        for campo in sez["campi"]:
            campo.pop("cella", None)
            for pos in campo["posizioni"]:
                for chiave in ("cella", "segnaposto", "altezza", "allarga"):
                    pos.pop(chiave, None)

    uscita = cart / f"modulo-{args.rev}.json"
    uscita.write_text(json.dumps(schema, ensure_ascii=False, indent=1), encoding="utf-8")
    n_campi = sum(len(s["campi"]) for s in schema["sezioni"])
    print(f"Scritto {uscita} ({len(schema['sezioni'])} sezioni, {n_campi} campi)")


if __name__ == "__main__":
    main()
