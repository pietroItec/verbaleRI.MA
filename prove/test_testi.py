"""testi.js: codice fiscale e partita IVA, ricerca nell'archivio. Solo numeri e nomi inventati."""
import json
import unittest

from comune import js_valuta, leggi


def con_controllo(dieci):
    """P.IVA inventata: 10 cifre + cifra di controllo calcolata qui, indipendente da testi.js."""
    somma = 0
    for i, c in enumerate(dieci):
        d = int(c)
        if i % 2 == 1:
            d *= 2
            if d > 9:
                d -= 9
        somma += d
    return dieci + str((10 - somma % 10) % 10)


def sbagliata(piva):
    """La stessa P.IVA con la cifra di controllo sbagliata."""
    return piva[:-1] + str((int(piva[-1]) + 1) % 10)


PIVA = con_controllo("0123456789")
CF_PERSONA = "RSSMRA85T10A562S"  # esempio classico, cifra di controllo giusta


def testi(espressione):
    return js_valuta(leggi("testi.js"), espressione)


def chiama(funzione, *argomenti):
    return testi(f"Testi.{funzione}({', '.join(json.dumps(a) for a in argomenti)})")


class CodiceFiscale(unittest.TestCase):
    longMessage = False

    def test_partita_iva(self):
        """P.IVA: giusta anche con «IT» e spazi, sbagliata se la cifra di controllo non torna"""
        for v in (PIVA, "IT" + PIVA, "it " + PIVA[:5] + " " + PIVA[5:]):
            self.assertTrue(chiama("pivaValida", v), f"P.IVA giusta segnalata come sbagliata: '{v}'")
        for v in (sbagliata(PIVA), PIVA[:-1], PIVA + "0", ""):
            self.assertFalse(chiama("pivaValida", v), f"P.IVA sbagliata accettata: '{v}'")

    def test_cf_uguale_alla_partita_iva(self):
        """Un CF uguale alla P.IVA (aziende) va bene, anche scritto con «IT» davanti"""
        for cf in (PIVA, "IT" + PIVA, "it" + PIVA):
            self.assertTrue(chiama("cfValido", cf), f"CF numerico giusto segnalato come sbagliato: '{cf}'")
            self.assertTrue(chiama("cfAccettabile", cf, PIVA), f"CF '{cf}' uguale alla P.IVA segnalato")
            self.assertTrue(chiama("cfAccettabile", cf, "IT" + PIVA), f"CF '{cf}' uguale alla P.IVA con IT segnalato")

    def test_un_solo_avviso_se_il_numero_e_sbagliato(self):
        """CF uguale a una P.IVA sbagliata: l'avviso resta solo sulla P.IVA"""
        errata = sbagliata(PIVA)
        self.assertFalse(chiama("pivaValida", errata))
        self.assertTrue(chiama("cfAccettabile", errata, errata),
                        "Con CF = P.IVA sbagliata l'avviso comparirebbe due volte")
        self.assertFalse(chiama("cfAccettabile", errata, PIVA),
                         "Un CF numerico sbagliato e diverso dalla P.IVA deve restare segnalato")
        self.assertFalse(chiama("cfAccettabile", "", ""), "CF e P.IVA vuoti non sono «uguali»")

    def test_cf_delle_persone(self):
        """CF di 16 caratteri: giusto anche in minuscolo e con spazi, sbagliato con la lettera di controllo diversa"""
        for cf in (CF_PERSONA, CF_PERSONA.lower(), CF_PERSONA[:6] + " " + CF_PERSONA[6:]):
            self.assertTrue(chiama("cfValido", cf), f"CF giusto segnalato come sbagliato: '{cf}'")
        errato = CF_PERSONA[:-1] + ("A" if CF_PERSONA[-1] != "A" else "B")
        self.assertFalse(chiama("cfValido", errato), f"CF sbagliato accettato: '{errato}'")
        self.assertFalse(chiama("cfAccettabile", errato, PIVA))


class Ricerca(unittest.TestCase):
    longMessage = False

    INCARICO = ["Caffè Bàrbieri S.r.l.", "Via dell'Acqua 3, Torino", PIVA, "2025-03-12", "12/03/2025"]

    def trova(self, cerca, campi=None):
        return chiama("trova", cerca, self.INCARICO if campi is None else campi)

    def test_maiuscole_accenti_punti(self):
        """Maiuscole, accenti, punti e apostrofi non contano"""
        for cerca in ("caffe", "BARBIERI", "srl", "s.r.l.", "S.R.L", "acqua", "dell'acqua", "dellacqua"):
            self.assertTrue(self.trova(cerca), f"«{cerca}» non trova l'incarico")

    def test_piu_parole(self):
        """Con più parole devono esserci tutte, anche in campi diversi"""
        self.assertTrue(self.trova("barbieri torino"))
        self.assertTrue(self.trova("torino 2025"))
        self.assertFalse(self.trova("barbieri milano"), "trova anche se manca una parola")

    def test_numeri_e_date(self):
        """P.IVA (anche un pezzo), anno e data gg/mm/aaaa"""
        for cerca in (PIVA, PIVA[:5], "2025", "12/03/2025", "2025-03-12"):
            self.assertTrue(self.trova(cerca), f"«{cerca}» non trova l'incarico")
        self.assertFalse(self.trova("2024"))

    def test_ricerca_vuota(self):
        """Ricerca vuota (o solo spazi e punteggiatura): resta tutto"""
        for cerca in ("", "   ", " . "):
            self.assertTrue(self.trova(cerca), f"la ricerca «{cerca}» nasconde gli incarichi")
        self.assertTrue(self.trova("", []))
        self.assertFalse(self.trova("rossi", []))


if __name__ == "__main__":
    unittest.main()
