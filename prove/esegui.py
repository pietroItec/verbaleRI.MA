"""Prove automatiche dell'app degli incarichi.

    .venv\\Scripts\\python prove\\esegui.py

Controlli veloci, senza browser: privacy dei file che vanno su GitHub, VERSIONE e novità, file in
cache per l'uso senza rete, dati.bin, modulo e tariffe di privato\\, sintassi del codice.
La prima riga dell'uscita è il riassunto; esce con 1 se qualcosa non va.
Le lancia anche Claude da solo prima di dire che le modifiche sono pronte (prove\\fine_turno.py).
"""
import sys
import time
import unittest
from collections import OrderedDict
from pathlib import Path

QUI = Path(__file__).resolve().parent


def nome(test):
    return test.shortDescription() or test.id().rsplit(".", 1)[-1]


def messaggio(traccia):
    if "AssertionError: " in traccia:
        return traccia.rsplit("AssertionError: ", 1)[1].strip()
    return "\n".join(traccia.strip().splitlines()[-6:])


def lancia():
    """(tutto bene?, testo da stampare)"""
    sys.path.insert(0, str(QUI))
    suite = unittest.TestLoader().discover(str(QUI), pattern="test_*.py", top_level_dir=str(QUI))
    ris = unittest.TestResult()
    inizio = time.perf_counter()
    suite.run(ris)
    durata = time.perf_counter() - inizio

    righe = []
    for test, traccia in ris.failures + ris.errors:
        testo = messaggio(traccia).replace("\n", "\n    ")
        righe.append(f"NO  {nome(test)}\n    {testo}")
    saltate = OrderedDict()
    for test, motivo in ris.skipped:
        saltate.setdefault(motivo, []).append(nome(test))
    for motivo, prove in saltate.items():
        righe.append(f"saltate {len(prove)}: {motivo}" if len(prove) > 1 else f"saltata: {nome_breve(prove[0])}: {motivo}")

    non_superate = len(ris.failures) + len(ris.errors)
    superate = ris.testsRun - non_superate - len(ris.skipped)
    secondi = f"{durata:.1f}".replace(".", ",")
    riassunto = (f"Prove dell'app: {superate} superate, {non_superate} non superate, "
                 f"{len(ris.skipped)} saltate ({secondi} s)")
    return ris.wasSuccessful(), "\n".join([riassunto, *righe])


def nome_breve(testo):
    return testo[0].lower() + testo[1:] if testo else testo


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except (AttributeError, ValueError):
        pass
    ok, testo = lancia()
    print(testo)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
