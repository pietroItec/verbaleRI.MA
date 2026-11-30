"""Disegna sui PDF vuoti il rettangolo e l'id di ogni campo, per controllare a occhio la mappa.

    .venv\\Scripts\\python strumenti\\anteprima-campi.py <cartella-uscita> [--rev rev09] [--cartella privato]

Scrive un PNG per pagina in <cartella-uscita> (da non mettere nel repository).
Colori: rosso caselle, blu testi, verde date, viola firme.
"""
import argparse
import json
from pathlib import Path

import pymupdf

COLORI = {"casella": (1, 0, 0), "testo": (0, 0, 1), "data": (0, 0.6, 0), "firma": (0.8, 0, 0.8)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("uscita")
    ap.add_argument("--rev", default="rev09")
    ap.add_argument("--cartella", default=str(Path(__file__).resolve().parent.parent / "privato"))
    args = ap.parse_args()
    cart, out = Path(args.cartella), Path(args.uscita)
    out.mkdir(parents=True, exist_ok=True)

    modulo = json.loads((cart / f"modulo-{args.rev}.json").read_text(encoding="utf-8"))
    docs = {k: pymupdf.open(cart / v) for k, v in modulo["modelli"].items()}
    for sez in modulo["sezioni"]:
        for campo in sez["campi"]:
            for pos in campo["posizioni"]:
                info = modulo["pagine"][pos["pagina"]]
                pg = docs[info["modello"]][info["indice"]]
                x, y, w, h = pos["rett"]
                alto = pg.rect.height
                colore = COLORI[campo["tipo"]]
                pg.draw_rect(pymupdf.Rect(x, alto - y - h, x + w, alto - y), color=colore, width=0.5)
                pg.insert_text((x + 1, alto - y - 1), campo["id"], fontsize=4, color=colore)
    for nome, doc in docs.items():
        for i, pg in enumerate(doc):
            file = out / f"campi-{nome}-{i + 1}.png"
            pg.get_pixmap(dpi=110).save(file)
            print(file)


if __name__ == "__main__":
    main()
