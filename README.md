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

- Quando apri l'app parte sempre un **incarico nuovo**. Compila le sezioni: finché non premi
  **Genera PDF** è una **bozza**, che si salva da sola a ogni modifica e resta nell'Archivio sotto
  «Da completare».
- Le sezioni dell'**Allegato A** compaiono se spunti «più impianti con diverse ubicazioni», quelle
  dell'**Allegato B** se spunti «soggetto delegato». Nel PDF gli allegati ci sono solo in quei casi.
- **Prezzi A2/A3**: scrivendo i kW l'importo si compila con la tariffa. Si può cambiare: da quel
  momento resta il valore scritto a mano, e sotto compare la tariffa con **Usa tariffa** per
  rimetterla. Se non lo tocchi, nel PDF va il prezzo di tariffa. Vale anche per le ubicazioni
  dell'Allegato A.
- **Bonifico «Altro»**: per termini diversi da «vista fattura» e «30 gg d.f.» (es. 60 gg d.f.f.m.).
  Nel PDF il testo scritto va al posto delle due caselle.
- **Firme**: facoltative, col dito. Si tocca il riquadro e si apre lo spazio per firmare, poi
  **Fatto**: scorrendo la pagina sopra il riquadro non resta nessun segno. Se non firmi, il
  riquadro resta vuoto per timbro e firma a mano.
  - **ITEC**: oltre che col dito si può usare **Carica firma…** con un'immagine della firma (meglio
    un PNG trasparente; se ha lo sfondo bianco l'app lo toglie). Va caricata su ogni incarico.
  - **Cliente** (e delegante nell'Allegato B): **Fotografa timbro** apre subito la fotocamera
    (solo su telefono e tablet), **Carica timbro…** usa una foto già fatta; poi si firma col dito
    sopra. Nel dialogo trascina gli angoli per lasciare dentro solo il timbro; la carta
    diventa trasparente. Se la pulizia cancella parte dell'inchiostro, togli la spunta «Togli lo
    sfondo». «Cancella firma» non tocca il timbro.
- **Colore dell'app**: nell'Archivio, blu, verde, bordeaux o grigio. Vale solo per quel telefono.
- In basso, «cose da controllare» elenca PEC mancante, POD mancante con A3, CF o P.IVA sbagliati.
  Un CF uguale alla P.IVA della stessa sezione (aziende) va bene, anche con «IT» davanti: se quel
  numero è sbagliato, l'avviso compare solo sulla P.IVA. Sono solo avvisi: il PDF si genera lo stesso.
- **Informativa privacy (MD.003)**: è sempre nel PDF, come ultima pagina dopo l'incarico e gli
  allegati, così al cliente si manda un file solo. Ha già il rappresentante legale dopo «Io sottoscritto»,
  la data dell'incarico, il timbro e la firma del cliente (gli stessi dell'incarico).
  Se un dato manca, resta la riga di puntini da compilare a mano.
- **Genera PDF** → **Condividi** (Mail, WhatsApp, Salva su File, Stampa) oppure **Apri** / **Scarica**.
- **Genera PDF salva l'incarico**, anche con firme mancanti o avvisi aperti: diventa la **Rev. 0**.
  In alto, accanto al nome, si vede lo stato: «Bozza», «Rev. 1» oppure «Rev. 1 · modificato».
  - Se riapri un incarico salvato e lo cambi, le modifiche non toccano la revisione salvata. Quando
    passi a un altro (Nuovo, Apri, Duplica) l'app chiede **Salva come Rev. N** / **Non salvare** /
    **Annulla**. Anche **Genera PDF** salva le modifiche come revisione nuova; rifarlo senza
    modifiche non crea revisioni.
  - Ogni revisione resta intera (dati, firme, timbri). Dalla Rev. 1 il nome del PDF finisce con
    «rev1», «rev2»…
  - Se il telefono chiude l'app mentre modifichi un incarico salvato, le modifiche restano da
    parte: riaprendolo dall'Archivio scegli **Riprendi le modifiche** o **Scartale**.
- **Archivio**, in due gruppi:
  - **Cerca**, in alto: restano gli incarichi che contengono tutte le parole scritte, in qualsiasi
    campo (ragione sociale, CF/P.IVA, sede, ubicazione, Ref., referente…) o la data (`2025`,
    `03/12/2025`). Maiuscole, accenti e punti non contano («srl» trova «S.r.l.»). La ricerca resta
    finché l'app è aperta; la ✕ del campo la cancella. Mentre cerchi **Elimina bozze vecchie** non
    compare.
  - **Da completare**: le bozze, con quante cose restano da controllare. **Elimina bozze vecchie**
    compare se ce ne sono ferme da più di 30 giorni (chiede conferma; da sole non si cancellano).
  - **Salvati**: revisione, data e se il PDF è stato generato. In **Revisioni** c'è l'elenco di tutte
    le revisioni, ognuna col pulsante **PDF** per rifarlo così com'era.
  - Sotto il nome c'è l'ubicazione degli impianti, per distinguere le sedi della stessa azienda.
  - Per ognuno: riapri, **duplica** (nuova bozza con lo stesso cliente, data di oggi, senza firme né
    timbri: per l'offerta dell'anno dopo o per un'altra sede) o elimina (con tutte le revisioni).
- **Segnala un problema** (nell'Archivio): scrivi cosa è successo e si apre l'app di posta con la
  mail per laboratorio@itec-cert.it già pronta. Contiene versione dell'app e del modulo, telefono,
  stato dell'incarico aperto e gli ultimi 5 errori, mai i dati dei clienti. Prima di inviarla si può
  aggiungere uno screenshot. L'indirizzo è `MAIL_SEGNALAZIONI` in `app.js`.
- **Esporta copia** salva un file con tutti gli incarichi (firme comprese) da tenere al sicuro;
  **Importa copia** li rimette, anche su un altro telefono.

> Non disinstallare l'app e non cancellare i dati del sito: si perdono gli incarichi salvati.
> Prima fai **Esporta copia**.

## Aggiornamenti

Sono **obbligatori**: l'app li cerca quando la apri (o ci torni dopo almeno 10 minuti) e, se il
telefono è in rete e c'è una versione nuova, si blocca finché non si aggiorna. L'incarico aperto
resta salvato e dopo l'aggiornamento si riapre lo stesso, modifiche comprese. Senza rete si lavora come sempre con la versione che c'è.

- **App:** compare **Aggiornamento necessario** → **Aggiorna ora**.
- **Modulo:** se viene pubblicato un `dati.bin` nuovo (nuova revisione, nuove tariffe o nuova
  password) compare la richiesta della password, senza «Annulla». Prima di pubblicarlo avvisa
  tutti della password.
- **Novità:** dopo un aggiornamento compare da sola la lista di cosa è cambiato; tutta la storia è
  nell'Archivio → **Novità** → **Cosa è cambiato**.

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

### Nuova revisione dell'informativa privacy (MD.003)

L'informativa non viene dal foglio Excel: è il PDF stampato da Word, e le posizioni si trovano
dalle etichette stampate prima dei puntini («Io sottoscritto», «Data», «Timbro e firma»).

1. Da Word stampa in PDF la pagina da firmare e mettila in `privato\` (es. `MD.003_rev04.pdf`).
2. In `privato\schema-rev09.json` (o la revisione in uso) cambia il nome del file in
   `modelli` → `privacy`.
3. `.venv\Scripts\python strumenti\estrai-campi.py`: si ferma se un'etichetta seguita dai puntini
   non c'è o c'è più di una volta. Il controllo a occhio si fa con `anteprima-campi.py` come sopra.
4. `.venv\Scripts\python strumenti\crea-pacchetto.py`, poi commit e push di `dati.bin`.

### Modifiche al codice dell'app

Dopo ogni modifica a HTML, JS, CSS o icone:

1. aggiungi in cima a `novita.js` una voce con il numero successivo, scritta per chi usa l'app
   (frasi semplici, cosa cambia per loro);
2. porta `VERSIONE` in `sw.js` allo stesso numero (`incarico-v5`, `incarico-v6`…), altrimenti i
   telefoni continuano a usare la copia in cache e non vedono l'aggiornamento.

Se pubblichi solo un `dati.bin` nuovo non serve: la richiesta della password arriva da sola. Se
vuoi spiegare cosa è cambiato nel modulo, aggiungi comunque una voce in `novita.js` e aumenta
`VERSIONE`.

Se `dati.bin` comincia a contenere un dato nuovo (come le tariffe), che `cifratura.js` deve leggere
e tenere, aumenta anche `FORMATO` in `cifratura.js`. Un'app vecchia può decifrare il `dati.bin`
nuovo e salvarlo senza quel dato. Con `FORMATO` più alto, l'app aggiornata se ne accorge e chiede
di nuovo la password. È successo con le tariffe: su un iPhone i prezzi non comparivano.

Prova in locale (il pacchetto di prova `dati-prova.bin` è escluso da git):

```powershell
$env:RIMA_PROVA = "una-password-di-prova"
.venv\Scripts\python strumenti\crea-pacchetto.py --password-env RIMA_PROVA --file dati-prova.bin
.venv\Scripts\python -m http.server 9431
```

e apri `http://localhost:9431/?dati=dati-prova.bin`.

### Prove automatiche

```powershell
.venv\Scripts\python prove\esegui.py
```

Controlli veloci (un paio di secondi, senza browser) delle regole di questa pagina:

- **privacy**: niente PDF, Excel, `privato\` o pacchetti di prova tra i file che vanno su GitHub;
  `.gitignore` li esclude ancora; nessun testo del modulo (etichette, note, tariffe) né la password
  di prova nei file pubblicati;
- **aggiornamenti**: `VERSIONE` in `sw.js` uguale all'ultima voce di `novita.js`, e aumentata se è
  cambiato un file dell'app rispetto all'ultimo commit; tutti i file usati dall'app sono nella
  cache per l'uso senza rete;
- **`dati.bin`**: intestazione valida, letta da `cifratura.js` come da Python; rigenerato dopo
  l'ultima modifica di `privato\`; `cifratura.js` legge tutti i dati che contiene, e se comincia a
  tenerne uno nuovo `FORMATO` è aumentato;
- **modulo e tariffe** (da `privato\`): riferimenti tra i campi, posizioni dentro le pagine dei
  PDF, fasce delle tariffe in ordine;
- **codice**: sintassi dei JavaScript (con QuickJS), elementi di `index.html` cercati dagli
  script, sintassi degli script Python;
- **testi** (`testi.js`, con QuickJS e numeri inventati): controllo di CF e P.IVA, CF uguale alla
  P.IVA accettato, ricerca nell'archivio (accenti, punti, più parole, date).

Le prove non contengono niente del modulo: quello che serve lo leggono da `privato\` quando
partono. Senza `privato\` (altro PC) quelle prove vengono saltate e il motivo viene scritto.
Su un `.venv` creato prima delle prove serve una volta
`.venv\Scripts\python -m pip install -r strumenti\requirements.txt` (aggiunge `quickjs`).

Con Claude Code, `.claude\settings.json` (solo su questo PC: `.claude\` è escluso da git) lancia
`prove\fine_turno.py` alla fine di ogni turno di Claude e prima del riquadro finale con «Commit».
Se ci sono file da committare:

- con prove **non superate** Claude deve correggere o spiegare perché non può;
- con prove **superate** Claude fa commit e push su GitHub e poi aspetta che il sito sia
  aggiornato con `prove\attendi_pages.py`, che confronta i file pubblicati con quelli del
  commit, e dice quando la versione è online.

Con gli stessi file l'hook interviene una volta sola, poi lascia passare.

```powershell
.venv\Scripts\python prove\attendi_pages.py
```

### Prima di ogni push

```powershell
.venv\Scripts\python prove\esegui.py
git ls-files
```

Le prove devono essere tutte superate. In `git ls-files` non devono esserci `.pdf`, `.xls`,
`privato/` né `dati-prova.bin`: l'unico file del modulo pubblicato è `dati.bin`.
