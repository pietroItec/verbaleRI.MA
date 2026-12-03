"""Aspetta che GitHub Pages pubblichi l'ultimo commit (HEAD) e dice quando è online.

    .venv\\Scripts\\python prove\\attendi_pages.py [--minuti 15]

Scarica dal sito i file cambiati nell'ultimo commit e li confronta con quelli del commit: quando
sono uguali (o, se il commit li ha cancellati, spariti) la versione è online. GitHub Pages pubblica
un commit tutto insieme, quindi bastano quelli. Esce con 0 se è online, con 1 se dopo i minuti
indicati non lo è ancora. Lo lancia Claude dopo il push (vedi prove\\fine_turno.py).
"""
import argparse
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
ATTESA = 20  # secondi tra un controllo e l'altro


def git(*args, testo=True):
    r = subprocess.run(["git", "-C", str(RADICE), "-c", "core.quotepath=false", *args],
                       capture_output=True, check=True)
    return r.stdout.decode("utf-8").strip() if testo else r.stdout


def indirizzo_pages():
    """https://github.com/Proprietario/repo(.git) -> https://proprietario.github.io/repo/"""
    remoto = git("remote", "get-url", "origin")
    m = re.search(r"github\.com[:/]([^/]+)/([^/]+?)(?:\.git)?$", remoto)
    if not m:
        sys.exit(f"origin non è un repository GitHub: {remoto}")
    proprietario, repo = m.groups()
    if repo.lower() == f"{proprietario.lower()}.github.io":
        return f"https://{proprietario.lower()}.github.io/"
    return f"https://{proprietario.lower()}.github.io/{repo}/"


def scarica(url):
    """Contenuto della pagina, None se non c'è (404)."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"Cache-Control": "no-cache"}),
                                    timeout=30) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--minuti", type=float, default=15)
    args = ap.parse_args()
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except (AttributeError, ValueError):
        pass

    commit = git("rev-parse", "HEAD")
    base = indirizzo_pages()
    file = [f for f in git("diff-tree", "--no-commit-id", "--name-only", "-r", "-z", "HEAD").split("\0")
            if f and not any(parte.startswith(".") for parte in f.split("/"))]
    if not file:
        file = ["index.html"]  # commit senza file pubblicati: si controlla almeno che il sito risponda
    attesi = {}
    for f in file:
        try:
            attesi[f] = git("show", f"HEAD:{f}", testo=False)
        except subprocess.CalledProcessError:
            attesi[f] = None  # cancellato nel commit
    print(f"Aspetto che {base} pubblichi il commit {commit[:7]} ({len(file)} file da controllare)…", flush=True)

    inizio = time.monotonic()
    while True:
        diversi = []
        for f, atteso in attesi.items():
            url = base + urllib.parse.quote(f) + f"?v={commit[:12]}"  # oltre la cache del sito
            try:
                if scarica(url) != atteso:
                    diversi.append(f)
            except Exception as e:  # rete assente o errore del sito: si riprova
                diversi.append(f"{f} ({e})")
        trascorsi = time.monotonic() - inizio
        if not diversi:
            print(f"Online su GitHub Pages: {base} (commit {commit[:7]}, dopo {round(trascorsi)} s).")
            return 0
        if trascorsi > args.minuti * 60:
            print(f"Dopo {args.minuti:g} minuti il sito non ha ancora il commit {commit[:7]}: "
                  f"diversi {', '.join(diversi)}. Controlla la scheda Actions del repository su GitHub.")
            return 1
        time.sleep(ATTESA)


if __name__ == "__main__":
    sys.exit(main())
