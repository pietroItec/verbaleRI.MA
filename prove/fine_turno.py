"""Hook di Claude Code: prima che Claude dica che le modifiche sono pronte, lancia le prove.

Agganciato in .claude\\settings.json (locale: .claude\\ è escluso da git) a due momenti:
- Stop: la fine del turno di Claude;
- PreToolUse su mcp__ccd_turn__wrap_up: il riquadro finale dell'app desktop, quello con «Commit».

Se non c'è niente da committare non fa niente. Altrimenti lancia prove\\esegui.py, a meno che i file
siano gli stessi dell'ultima volta (impronta in .claude\\prove-stato.json). Con prove rosse blocca
Claude con l'elenco degli errori. Con prove verdi lo ferma per fargli fare commit e push e
aspettare che GitHub Pages pubblichi (prove\\attendi_pages.py): l'ha chiesto l'utente. In entrambi
i casi una volta sola per stato dei file: se Claude non può o non deve (dati.bin da rigenerare con
la password, che scrive solo l'utente; lavoro a metà) lo spiega, e la volta dopo, con gli stessi
file, l'hook lascia passare. Un errore dell'hook non blocca mai.
"""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
STATO = RADICE / ".claude" / "prove-stato.json"
MAX_TESTO = 4000


def git(*args):
    r = subprocess.run(["git", "-C", str(RADICE), "-c", "core.quotepath=false", *args],
                       capture_output=True, check=True, timeout=30)
    return r.stdout


def file_cambiati():
    """File modificati, in staging o nuovi non ignorati (quello che un commit porterebbe)."""
    voci = git("status", "--porcelain=v1", "-z", "--untracked-files=all").decode("utf-8").split("\0")
    percorsi, i = [], 0
    while i < len(voci):
        voce = voci[i]
        i += 1
        if not voce:
            continue
        percorsi.append(voce[3:])
        if "R" in voce[:2] or "C" in voce[:2]:
            i += 1  # dopo una rinomina viene il nome vecchio
    return percorsi


def impronta(percorsi):
    """Cambia se cambia il commit, un file da committare o privato\\ (che le prove leggono)."""
    h = hashlib.sha256(git("rev-parse", "HEAD"))
    file = [RADICE / p for p in percorsi]
    privato = RADICE / "privato"
    if privato.is_dir():
        file += [f for f in privato.rglob("*") if f.is_file()]
    for f in sorted(set(file)):
        h.update(str(f.relative_to(RADICE)).encode("utf-8"))
        h.update(hashlib.sha256(f.read_bytes()).digest() if f.is_file() else b"cancellato")
    return h.hexdigest()


def leggi_stato():
    try:
        return json.loads(STATO.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def scrivi_stato(stato):
    try:
        STATO.write_text(json.dumps(stato, ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass


def rispondi(evento, blocca=None, avviso=None):
    uscita = {}
    if blocca and evento == "PreToolUse":
        uscita["hookSpecificOutput"] = {"hookEventName": "PreToolUse", "permissionDecision": "deny",
                                        "permissionDecisionReason": blocca}
    elif blocca:
        uscita.update(decision="block", reason=blocca)
    if avviso:
        uscita["systemMessage"] = avviso
    if uscita:
        print(json.dumps(uscita))


def main():
    try:
        ingresso = json.loads(sys.stdin.read() or "{}")
    except ValueError:
        ingresso = {}
    evento = ingresso.get("hook_event_name") or "Stop"

    try:
        cambiati = file_cambiati()
        if not cambiati:
            return  # niente da committare
        attuale = impronta(cambiati)
    except Exception as e:  # git assente, repository rotto...: non si blocca mai per colpa dell'hook
        rispondi(evento, avviso=f"Prove automatiche non lanciate (errore dell'hook: {e})")
        return

    stato = leggi_stato()
    if stato.get("impronta") == attuale:
        if not stato.get("ok") and not stato.get("avvisato"):
            stato["avvisato"] = True
            scrivi_stato(stato)
            rispondi(evento, avviso="Prove automatiche ancora NON superate: non fare il commit finché "
                                    "non sono verdi. " + stato.get("riassunto", ""))
        return

    try:
        r = subprocess.run([sys.executable, str(RADICE / "prove" / "esegui.py")], cwd=RADICE,
                           capture_output=True, timeout=100)
    except Exception as e:
        rispondi(evento, avviso=f"Prove automatiche non completate: {e}")
        return
    testo = (r.stdout.decode("utf-8", "replace").strip()
             or r.stderr.decode("utf-8", "replace").strip()
             or f"prove\\esegui.py è uscito con {r.returncode} senza scrivere niente").replace("\r\n", "\n")
    ok = r.returncode == 0
    riassunto = testo.splitlines()[0]
    scrivi_stato({"impronta": attuale, "ok": ok, "riassunto": riassunto, "avvisato": False})
    if ok:
        rispondi(evento, avviso=riassunto, blocca=(
            f"Prove superate ({riassunto}). L'utente ha chiesto che, con le prove verdi, sia Claude a "
            "fare commit e push su GitHub e ad avvisarlo quando la versione è online su GitHub Pages. "
            "Se il lavoro chiesto è finito: 1) commit di tutti i file cambiati, con un messaggio in "
            "italiano come i commit precedenti; 2) git push origin main, solo con l'account pietroItec; "
            "3) lancia in background «.venv\\Scripts\\python prove\\attendi_pages.py» e, quando finisce, "
            "di' all'utente se la versione è online. Se il lavoro è a metà, o l'utente ha detto di non "
            "pubblicare, non committare e spiegalo: con gli stessi file l'hook non lo chiede di nuovo."))
        return
    if len(testo) > MAX_TESTO:
        testo = testo[:MAX_TESTO] + "\n[…] (tutto con: .venv\\Scripts\\python prove\\esegui.py)"
    rispondi(evento, blocca=(
        "Le prove automatiche dell'app non sono superate:\n\n" + testo + "\n\n"
        "Correggi prima di dire che le modifiche sono pronte per il commit. Se non si può correggere "
        "da qui (per esempio dati.bin va rigenerato con la password, che scrive solo l'utente), "
        "spiegalo all'utente: con gli stessi file l'hook non blocca una seconda volta."))


if __name__ == "__main__":
    main()
