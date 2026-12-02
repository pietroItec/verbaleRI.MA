'use strict';
// Novità dell'app, la più recente in cima. Le legge chi usa l'app: frasi semplici, niente termini
// tecnici. A ogni aggiornamento aggiungi qui una voce e porta VERSIONE in sw.js allo stesso numero
// ('incarico-v' + versione): dopo l'aggiornamento il telefono mostra da solo le voci nuove.
const NOVITA = [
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
