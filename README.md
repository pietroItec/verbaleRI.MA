# Incarico DPR 462

App per telefono (iPhone e Android) che compila l'incarico per le verifiche DPR 462/01 e
produce il PDF, anche senza rete. Si installa dal browser come app (PWA), non serve nessuno store.

Il modulo (PDF, testi, posizioni dei campi e tariffe) è **cifrato** nel file `dati.bin`: online c'è solo
codice generico e un file illeggibile senza password. I dati dei clienti restano sul telefono e
non vengono inviati da nessuna parte.

Indirizzo: <https://pietroitec.github.io/verbaleRI.MA/>

## Installazione sul telefono

1. Con la rete, apri l'indirizzo con **Safari** (iPhone) o **Chrome** (Android).
2. Scrivi la password del modulo e premi **Sblocca**: serve solo la prima volta.
3. Installa l'app. Finché non è installata, in alto compare l'avviso **Installa**, che apre la
   richiesta di installazione (Android) o mostra i passaggi per il tuo telefono:
   - **iPhone:** pulsante Condividi (sugli iPhone aggiornati è nel menu **⋯** in basso a destra) →
     **Aggiungi alla schermata Home** → **Aggiungi**.
   - **Android:** menu ⋮ → **Installa app** (o «Aggiungi a schermata Home»).
   - Se il link è stato aperto dentro un'altra app (Mail, WhatsApp…) l'installazione non c'è:
     apri l'indirizzo direttamente in Safari o Chrome.
4. **Solo iPhone:** apri l'app dall'icona nuova e scrivi di nuovo la password. L'app installata
   non vede quello che hai fatto in Safari.
5. Da qui funziona anche in modalità aereo.

## Come si usa

- Compila le sezioni: tutto si salva da solo a ogni modifica.
- Le sezioni dell'**Allegato A** compaiono se spunti «più impianti con diverse ubicazioni», quelle
  dell'**Allegato B** se spunti «soggetto delegato». Nel PDF gli allegati ci sono solo in quei casi.
- **Prezzi A2/A3**: scrivendo i kW l'importo si compila con la tariffa. Si può cambiare: da quel
  momento resta il valore scritto a mano, e sotto compare la tariffa con **Usa tariffa** per
  rimetterla. Se non lo tocchi, nel PDF va il prezzo di tariffa. Vale anche per le ubicazioni
  dell'Allegato A.
- **Firme**: facoltative, col dito. Se non firmi, il riquadro resta vuoto per timbro e firma a mano.
  - **ITEC**: oltre che col dito si può usare **Carica firma…** con un'immagine della firma (meglio
    un PNG trasparente; se ha lo sfondo bianco l'app lo toglie). Va caricata su ogni incarico.
  - **Cliente** (e delegante nell'Allegato B): **Foto timbro…** fotografa il timbro, poi si firma
    col dito sopra. Nel dialogo trascina gli angoli per lasciare dentro solo il timbro; la carta
    diventa trasparente. Se la pulizia cancella parte dell'inchiostro, togli la spunta «Togli lo
    sfondo». «Cancella firma» non tocca il timbro.
- **Colore dell'app**: nell'Archivio, blu, verde, bordeaux o grigio. Vale solo per quel telefono.
- In basso, «cose da controllare» elenca PEC mancante, POD mancante con A3, CF o P.IVA sbagliati.
  Sono solo avvisi: il PDF si genera lo stesso.
- **Genera PDF** → **Condividi** (Mail, WhatsApp, Salva su File, Stampa) oppure **Apri** / **Scarica**.
- **Archivio**: riapri, **duplica** (stesso cliente, data di oggi, senza firme né timbri) o elimina gli incarichi.
- **Esporta copia** salva un file con tutti gli incarichi (firme comprese) da tenere al sicuro;
  **Importa copia** li rimette, anche su un altro telefono.

> Non disinstallare l'app e non cancellare i dati del sito: si perdono gli incarichi salvati.
> Prima fai **Esporta copia**.

## Aggiornamenti

- **App:** quando è online, se c'è una versione nuova compare **Aggiorna l'app**.
- **Modulo:** se viene pubblicato un `dati.bin` nuovo (nuova revisione o nuova password), compare
  **È disponibile una nuova versione del modulo**: premi **Aggiorna** e scrivi la password. Finché
  non lo fai resta in uso il modulo di prima.

## Per chi mantiene l'app (da PC Windows)

Serve Python 3.12 e, per esportare i modelli, Excel. Una volta sola:

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r strumenti\requirements.txt
```

Il file Excel del modulo va nella cartella principale (è escluso da git, come tutti i PDF e la
cartella `privato\`).

### Cambiare la password

```powershell
.venv\Scripts\python strumenti\crea-pacchetto.py
```

Chiede la nuova password due volte (almeno 12 caratteri; meglio una frase di 4 o più parole,
perché `dati.bin` è pubblico) e riscrive `dati.bin`. Poi commit e push. La password non va mai
scritta nel repository.

Se `privato\` non c'è (per esempio su un altro PC), si ricrea da `dati.bin`:

```powershell
.venv\Scripts\python strumenti\crea-pacchetto.py --decifra
```

### Cambiare le tariffe A2/A3

Le tariffe sono in `privato\tariffe.json` (cifrate dentro `dati.bin`, mai in chiaro su GitHub):
una fascia per riga, `sotto` = limite escluso, `finoA` = limite compreso, l'ultima senza limite vale
"oltre". Dopo la modifica:

```powershell
.venv\Scripts\python strumenti\crea-pacchetto.py
```

poi commit e push di `dati.bin`. Sui telefoni compare «nuova versione del modulo» e va riscritta la
password. Gli importi già scritti a mano negli incarichi salvati non cambiano.

### Nuova revisione del modulo

1. `powershell -ExecutionPolicy Bypass -File strumenti\esporta-modelli.ps1 -Xls "<file nuovo>.xls" -Rev rev10`
   esporta da Excel i PDF vuoti e la geometria del foglio in `privato\`.
2. Copia `privato\schema-rev09.json` in `schema-rev10.json` e correggi celle, etichette e campi
   che sono cambiati (nomi dei file in `modelli`).
3. `.venv\Scripts\python strumenti\estrai-campi.py --rev rev10 --xls "<file nuovo>.xls"`: calcola
   le posizioni dei campi; si ferma se una casella non coincide col PDF.
4. `.venv\Scripts\python strumenti\anteprima-campi.py <cartella temporanea> --rev rev10`: disegna
   i campi sui PDF per controllarli a occhio (o apri l'app con `?debug=1`).
5. `.venv\Scripts\python strumenti\crea-pacchetto.py --rev rev10`, poi commit e push.

### Modifiche al codice dell'app

Dopo ogni modifica a HTML, JS, CSS o icone aumenta `VERSIONE` in `sw.js`, altrimenti i telefoni
continuano a usare la copia in cache.

Prova in locale (il pacchetto di prova `dati-prova.bin` è escluso da git):

```powershell
$env:RIMA_PROVA = "una-password-di-prova"
.venv\Scripts\python strumenti\crea-pacchetto.py --password-env RIMA_PROVA --file dati-prova.bin
.venv\Scripts\python -m http.server 9431
```

e apri `http://localhost:9431/?dati=dati-prova.bin`.

### Prima di ogni push

```powershell
git ls-files
```

Non devono esserci `.pdf`, `.xls`, `privato/` né `dati-prova.bin`: l'unico file del modulo
pubblicato è `dati.bin`.
