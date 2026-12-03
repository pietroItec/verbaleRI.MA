"""Aiuti comuni alle prove: radice del repository, git, file privati del modulo, sw.js e novita.js.

Le prove non contengono niente del modulo (etichette, posizioni, tariffe): quando servono le leggono
da privato\\, che è escluso da git. Se privato\\ non c'è, quelle prove vengono saltate.
"""
import importlib.util
import json
import re
import subprocess
import unittest
from functools import lru_cache
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
PRIVATO = RADICE / "privato"

richiede_privato = unittest.skipUnless(
    PRIVATO.is_dir(),
    "manca privato\\ (rimettilo con: .venv\\Scripts\\python strumenti\\crea-pacchetto.py --decifra)")


# ---------- File del repository ----------
def leggi(percorso):
    return (RADICE / percorso).read_text(encoding="utf-8")


def git(*args):
    r = subprocess.run(["git", "-C", str(RADICE), "-c", "core.quotepath=false", *args],
                       capture_output=True, check=True)
    return r.stdout.decode("utf-8")


def _elenco(*args):
    return [p for p in git(*args, "-z").split("\0") if p]


def nell_indice():
    """File tracciati o in staging: quelli che il prossimo commit porta su GitHub."""
    return _elenco("ls-files")


def nuovi():
    """File nuovi non ignorati: un «git add .» li porterebbe su GitHub."""
    return _elenco("ls-files", "--others", "--exclude-standard")


def pubblicabili():
    return sorted(set(nell_indice()) | set(nuovi()))


def cambiati_da_head():
    return set(_elenco("diff", "--name-only", "HEAD")) | set(nuovi())


def ignorati(percorsi):
    r = subprocess.run(["git", "-C", str(RADICE), "check-ignore", "--no-index", *percorsi],
                       capture_output=True)
    return set(r.stdout.decode("utf-8").split())


def a_head(percorso):
    """Contenuto del file nell'ultimo commit, None se non c'era."""
    try:
        return git("show", f"HEAD:{percorso}")
    except subprocess.CalledProcessError:
        return None


# ---------- JavaScript (QuickJS) ----------
def js_valuta(sorgente, espressione):
    """Esegue un file JS senza DOM e restituisce espressione come dato Python (via JSON)."""
    import quickjs
    ctx = quickjs.Context()
    return json.loads(ctx.eval(sorgente + "\n;JSON.stringify(" + espressione + ")"))


def sw(testo=None):
    """VERSIONE e FILE da sw.js (o dal testo dato, ad esempio quello a HEAD)."""
    testo = leggi("sw.js") if testo is None else testo
    finto = "var self = { addEventListener() {} };\n"
    return js_valuta(finto + testo, "{ versione: VERSIONE, file: FILE }")


def novita(testo=None):
    testo = leggi("novita.js") if testo is None else testo
    return js_valuta(testo, "NOVITA")


def numero_versione(versione):
    m = re.fullmatch(r"incarico-v(\d+)", versione)
    return int(m.group(1)) if m else None


# ---------- Strumenti e modulo privato ----------
@lru_cache(maxsize=None)
def strumento(nome):
    """Carica uno script di strumenti\\ (hanno il trattino nel nome, non si importano normalmente)."""
    spec = importlib.util.spec_from_file_location(nome.replace("-", "_"), RADICE / "strumenti" / f"{nome}.py")
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


def intestazione_dati(percorso=RADICE / "dati.bin"):
    """Intestazione in chiaro di un pacchetto: (magia, versione, iterazioni, lunghezza intestazione, dimensione)."""
    dati = Path(percorso).read_bytes()
    p = 5
    lv = dati[p]
    versione = dati[p + 1:p + 1 + lv].decode("ascii", "replace")
    p += 1 + lv
    iterazioni = int.from_bytes(dati[p:p + 4], "big")
    return dati[:5], versione, iterazioni, p + 32, len(dati)


def rev_dati():
    return intestazione_dati()[1].split("-")[0]


@lru_cache(maxsize=None)
def modulo():
    """Il modulo in chiaro della revisione pubblicata in dati.bin."""
    return json.loads((PRIVATO / f"modulo-{rev_dati()}.json").read_text(encoding="utf-8"))


def tariffe():
    f = PRIVATO / "tariffe.json"
    return json.loads(f.read_text(encoding="utf-8-sig")) if f.exists() else None


def campi(mod=None):
    """id -> (campo, sezione)"""
    mod = mod or modulo()
    return {c["id"]: (c, s) for s in mod["sezioni"] for c in s["campi"]}
