"""Cifra il modulo (PDF vuoti + campi + schema + tariffe) in dati.bin, l'unico file del modulo che va online.

    .venv\\Scripts\\python strumenti\\crea-pacchetto.py                 crea dati.bin (chiede la password)
    .venv\\Scripts\\python strumenti\\crea-pacchetto.py --decifra       rimette i sorgenti in privato\\

Opzioni: --rev rev09, --cartella privato, --file dati.bin, --password-env NOME (solo per le prove:
legge la password dalla variabile d'ambiente NOME invece di chiederla).

Le tariffe A2/A3 (prezzi suggeriti in base ai kW) stanno in privato\\tariffe.json: se il file c'è
finiscono cifrate in dati.bin insieme al modulo.

Formato di dati.bin (lo legge cifratura.js):
  "RIMA1" | 1 byte lunghezza versione | versione (ASCII) | 4 byte iterazioni (big endian) |
  16 byte sale | 12 byte IV | testo cifrato AES-256-GCM con tag in coda.
L'intestazione (tutto prima del testo cifrato) è dato autenticato: non si può alterare.
La chiave viene da PBKDF2-HMAC-SHA256 con le iterazioni indicate.
La versione è <rev>-<impronta del contenuto>: cambia solo se cambia il modulo, e allora i telefoni
chiedono la password per prendere quello nuovo.
"""
import argparse
import base64
import getpass
import hashlib
import json
import os
import struct
import sys
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

MAGIA = b"RIMA1"
ITERAZIONI = 600_000
MIN_LUNGHEZZA = 12
RADICE = Path(__file__).resolve().parent.parent


def chiave(password, sale, iterazioni):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), sale, iterazioni, dklen=32)


def chiedi_password(env, conferma):
    if env:
        pw = os.environ.get(env)
        if not pw:
            sys.exit(f"variabile d'ambiente {env} vuota")
        return pw
    pw = getpass.getpass("Password del modulo: ")
    if conferma:
        if len(pw) < MIN_LUNGHEZZA:
            sys.exit(f"Password troppo corta: almeno {MIN_LUNGHEZZA} caratteri (meglio una frase di 4 o più parole).")
        if getpass.getpass("Ripeti la password: ") != pw:
            sys.exit("Le due password non coincidono.")
    return pw


def contenuto(cartella, rev):
    """Testo in chiaro del pacchetto e sua versione. Lo usano anche le prove (prove/test_pacchetto.py)
    per controllare che dati.bin sia stato rigenerato dopo l'ultima modifica di privato\\."""
    cart = Path(cartella)
    modulo = json.loads((cart / f"modulo-{rev}.json").read_text(encoding="utf-8"))
    dati = {
        "modulo": modulo,
        "modelli": {nome: base64.b64encode((cart / file).read_bytes()).decode("ascii")
                    for nome, file in modulo["modelli"].items()},
        "sorgenti": {f.name: f.read_text(encoding="utf-8-sig")
                     for f in (cart / f"schema-{rev}.json", cart / f"geometria-{rev}.json")},
    }
    tariffe = cart / "tariffe.json"
    if tariffe.exists():
        dati["tariffe"] = json.loads(tariffe.read_text(encoding="utf-8-sig"))
    chiaro = json.dumps(dati, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    versione = f"{rev}-{hashlib.sha256(chiaro).hexdigest()[:10]}"
    return chiaro, versione


def cifra(args):
    if not (Path(args.cartella) / "tariffe.json").exists():
        print("Nota: privato\\tariffe.json non c'è, il pacchetto non avrà prezzi suggeriti.")
    chiaro, versione = contenuto(args.cartella, args.rev)
    versione = versione.encode("ascii")

    password = chiedi_password(args.password_env, conferma=True)
    sale, iv = os.urandom(16), os.urandom(12)
    intestazione = MAGIA + bytes([len(versione)]) + versione + struct.pack(">I", ITERAZIONI) + sale + iv
    cifrato = AESGCM(chiave(password, sale, ITERAZIONI)).encrypt(iv, chiaro, intestazione)

    uscita = Path(args.file)
    uscita.write_bytes(intestazione + cifrato)
    print(f"Scritto {uscita} ({uscita.stat().st_size // 1024} KB), versione {versione.decode()}")


def decifra(args):
    dati = Path(args.file).read_bytes()
    if not dati.startswith(MAGIA):
        sys.exit("Non è un pacchetto del modulo.")
    p = len(MAGIA)
    lv = dati[p]
    versione = dati[p + 1:p + 1 + lv].decode("ascii")
    p += 1 + lv
    (iterazioni,) = struct.unpack(">I", dati[p:p + 4])
    sale, iv = dati[p + 4:p + 20], dati[p + 20:p + 32]
    intestazione, cifrato = dati[:p + 32], dati[p + 32:]
    password = chiedi_password(args.password_env, conferma=False)
    try:
        chiaro = AESGCM(chiave(password, sale, iterazioni)).decrypt(iv, cifrato, intestazione)
    except Exception:
        sys.exit("Password errata o file danneggiato.")
    contenuto = json.loads(chiaro)
    cart = Path(args.cartella)
    cart.mkdir(parents=True, exist_ok=True)
    modulo = contenuto["modulo"]
    rev = modulo["versione"]
    (cart / f"modulo-{rev}.json").write_text(json.dumps(modulo, ensure_ascii=False, indent=1), encoding="utf-8")
    for nome, file in modulo["modelli"].items():
        (cart / file).write_bytes(base64.b64decode(contenuto["modelli"][nome]))
    for nome, testo in contenuto.get("sorgenti", {}).items():
        (cart / nome).write_text(testo, encoding="utf-8")
    if "tariffe" in contenuto:
        (cart / "tariffe.json").write_text(json.dumps(contenuto["tariffe"], ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Versione {versione}: sorgenti rimessi in {cart}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--decifra", action="store_true")
    ap.add_argument("--rev", default="rev09")
    ap.add_argument("--cartella", default=str(RADICE / "privato"))
    ap.add_argument("--file", default=str(RADICE / "dati.bin"))
    ap.add_argument("--password-env")
    args = ap.parse_args()
    (decifra if args.decifra else cifra)(args)


if __name__ == "__main__":
    main()
