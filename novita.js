'use strict';
// Novità dell'app, la più recente in cima. Le legge chi usa l'app: frasi semplici, niente termini
// tecnici. A ogni aggiornamento aggiungi qui una voce e porta VERSIONE in sw.js allo stesso numero
// ('incarico-v' + versione): dopo l'aggiornamento il telefono mostra da solo le voci nuove.
const NOVITA = [
  {
    versione: 9,
    data: '2026-12-09',
    voci: [
      "Archivio: in alto c'è «Cerca». Scrivi il nome del cliente, la partita IVA, la sede, l'anno o la data e restano solo gli incarichi che corrispondono. Da lì li apri o li duplichi per l'anno dopo o per un'altra sede.",
      "Nell'Archivio sotto il nome del cliente compare anche l'ubicazione degli impianti, così distingui gli incarichi di sedi diverse della stessa azienda.",
      "Codice fiscale uguale alla partita IVA (aziende): non viene più segnalato come sbagliato, anche se scritto con «IT» davanti.",
      "Informativa privacy (MD.003): oltre al timbro ora ci va anche la firma del cliente.",
      "Per la firma sulla privacy serve la nuova versione del modulo: l'app chiede una volta la password.",
    ],
  },
  {
    versione: 8,
    data: '2026-12-03',
    voci: [
      "Firme: tocca il riquadro della firma e si apre uno spazio più grande dove firmare col dito, poi tocca «Fatto». Scorrendo la pagina col dito non restano più segni nei riquadri.",
      "Pagamento con bonifico: oltre a «vista fattura» e «30 gg d.f.» c'è «Altro», dove scrivi i termini che vuoi (per esempio 60 gg d.f.f.m.). Nel PDF il testo va al posto delle due caselle.",
      "Per avere «Altro» serve la nuova versione del modulo: l'app chiede una volta la password.",
    ],
  },
  {
    versione: 7,
    data: '2026-12-03',
    voci: [
      "Quando apri l'app parte sempre un incarico nuovo. Quelli lasciati a metà (senza «Genera PDF») si salvano da soli e li trovi nell'Archivio, sotto «Da completare».",
      "«Genera PDF» salva l'incarico, anche se mancano firme o ci sono avvisi. Il primo salvataggio è la Rev. 0; ogni salvataggio dopo una modifica è una revisione nuova (Rev. 1, Rev. 2…). In alto vedi a che revisione sei.",
      "Se riapri un incarico salvato e lo modifichi, quando passi a un altro l'app chiede se salvare le modifiche come revisione nuova. Le revisioni vecchie restano: nell'Archivio, sotto «Revisioni», puoi rifare il PDF di ognuna.",
      "Se il telefono chiude l'app mentre modifichi un incarico salvato, le modifiche restano da parte: riaprendolo scegli se riprenderle o scartarle.",
      "Dalla Rev. 1 in poi il nome del PDF finisce con «rev1», «rev2»…",
      "Le bozze ferme da più di 30 giorni si eliminano tutte insieme con «Elimina bozze vecchie» nell'Archivio.",
      "Qualcosa non va? Nell'Archivio c'è «Segnala un problema»: scrivi cosa è successo e si apre la mail per il laboratorio, già pronta. I dati dei clienti non ci finiscono.",
    ],
  },
  {
    versione: 6,
    data: '2026-12-02',
    voci: [
      "Nel PDF, dopo l'incarico, c'è anche l'informativa privacy (MD.003) già compilata con il nome del rappresentante legale, la data e il timbro del cliente: un solo file da mandare. La firma del cliente resta solo sull'incarico.",
      "Per avere l'informativa serve la nuova versione del modulo: l'app chiede una volta la password.",
    ],
  },
  {
    versione: 5,
    data: '2026-11-30',
    voci: [
      "Timbro del cliente: il pulsante «Fotografa timbro» apre subito la fotocamera. Per usare una foto già fatta c'è «Carica timbro…».",
      "Prezzi A2 e A3: su alcuni telefoni non comparivano. Se succedeva anche a te, l'app ti chiede una volta la password del modulo e poi i prezzi tornano.",
    ],
  },
  {
    versione: 4,
    data: '2026-11-30',
    voci: [
      "Gli aggiornamenti sono obbligatori: quando il telefono è in rete e c'è una versione nuova, l'app chiede di aggiornarla prima di continuare. L'incarico aperto resta salvato.",
      "Senza rete si lavora come sempre: l'aggiornamento verrà chiesto la prima volta che l'app si apre con la rete.",
      "L'app cerca gli aggiornamenti quando la apri, non più ogni ora.",
      "Nell'Archivio c'è la sezione «Novità», con l'elenco di cosa è cambiato in ogni versione. Dopo un aggiornamento compare da sola.",
    ],
  },
  {
    versione: 3,
    data: '2026-11-30',
    voci: [
      "Prezzi suggeriti per A2 e A3: scrivi i kW e l'importo si compila con la tariffa. Puoi cambiarlo a mano; «Usa tariffa» rimette il prezzo suggerito. Vale anche per le ubicazioni dell'Allegato A.",
      "Firma ITEC: oltre che col dito, si può caricare un'immagine della firma con «Carica firma…».",
      "Timbro del cliente: con «Foto timbro…» si fotografa il timbro, poi il cliente firma sopra col dito. Si può fare anche per il delegante nell'Allegato B.",
      "Colore dell'app: nell'Archivio puoi scegliere blu, verde, bordeaux o grigio.",
    ],
  },
  {
    versione: 2,
    data: '2026-11-30',
    voci: [
      "Pulsante «Installa» per mettere l'app sulla schermata Home, con i passaggi per iPhone e Android.",
      'Nuova icona con il logo ITEC RI.MA.',
    ],
  },
  {
    versione: 1,
    data: '2026-11-30',
    voci: [
      "Prima versione: compili l'incarico DPR 462 sul telefono, anche senza rete, e generi il PDF da condividere.",
      'Il modulo è protetto da password e gli incarichi restano solo sul telefono.',
    ],
  },
];
