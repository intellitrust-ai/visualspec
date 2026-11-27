# ADR 013 - Il formato architecture-centric è un adattatore come gli altri

- **Stato:** ✅ accettato
- **Data:** 2026-11-27
- **Soddisfa:** [Req-21](../requirements/REQ-21-formato-architecture-centric.md)
- **Correlato:** [Req-1](../requirements/REQ-01-lettura-dei-requisiti.md), [Req-2](../requirements/REQ-02-lettura-delle-decisioni-architetturali.md), [Req-9](../requirements/REQ-09-riferimenti-incrociati.md), [Req-17](../requirements/REQ-17-cambiamenti.md)
- **Presuppone:** [ADR-1](./ADR-001-posizionamento-nodi-tramite-annotazioni.md), [ADR-6](./ADR-006-lettura-dei-documenti.md), [ADR-12](./ADR-012-formati-di-documentazione.md)

## Contesto

Il formato architecture-centric è quello di [format-archcentric.md](../format-archcentric.md), il primo che
l'applicazione ha letto. La sua lettura è provata sui documenti di `spec/` (ADR-006 D5) e usata da progetti con un file
di layout. ADR-012 introduce gli adattatori, la struttura comune e la descrizione del formato: questo formato deve
essere un adattatore come gli altri, e chi lo usa deve trovare gli stessi elementi, gli stessi identificatori e il
layout che aveva salvato (Requisito 21).

Da decidere: quali tipi ha e come si dispongono nella struttura comune, quali file rivendica, come si riconosce, e cosa
resta delle sue viste.

## Decisioni

### D1. La lettura sta dietro l'interfaccia, con le sue regole

La lettura, la risoluzione e le regole del formato (gerarchia per numero, espansione di `Req-N.*`, ADR superati) sono
l'adattatore `architecture-centric`. Lo snapshot di `spec/` (`fixtures.test.ts`) è la sua prova di non regressione. Le
parti che servono anche ad altri formati (attributi, sezioni per nome, forme delle decisioni di format-archcentric.md,
sezione 4.4) stanno nel kit comune (ADR-012 D1).

### D2. Tipi e struttura

| Tipo | Nel dizionario (it / en) | Contiene | Legame dei contenuti |
|---|---|---|---|
| `requirement` | requisito / requirement | requisiti (la gerarchia `Req-N.x`) | autonomo |
| `adr` | ADR / ADR | decisioni | parte |
| `decision` | decisione / decision | niente | |
| `plan` | piano / plan | niente | |

- Una decisione esterna si mostra sul suo ADR, come ogni parte (ADR-012 D5). Nelle viste in cui un piano è interno, i
  requisiti di un sottoalbero `Req-N.*` si mostrano su `Req-N`, dove il piano li ha dichiarati.
- I tipi di relazione sono i tipi noti di format-archcentric.md (sezione 6.3), con un identificatore inglese qualunque
  sinonimo si scriva (`Correlato` e `Related` sono `related`, `Presuppone` e `Depends on` sono `depends-on`, e così
  via), l'etichetta nel dizionario del formato e un accento ciascuno. Un nome non riconosciuto è un tipo a sé, testo
  dell'autore (ADR-012 D3): si mostra come è scritto, con l'accento di `related`. La gerarchia dei requisiti e le decisioni di un ADR sono contenimento, i
  riferimenti nel testo citazioni (ADR-012 D2).
- Gli stati sono quelli di format-archcentric.md (sezione 2.4), con un identificatore inglese, il nome nel dizionario
  del formato e il tono corrispondente (`proposto` e `proposed` sono `proposed`, `superato` e `superseded` sono
  `superseded`, e così via). Un ADR sostituito da un altro (sezione 6.3) ha lo stato
  `superato` qualunque stato sia scritto.
- La priorità di un requisito (sezione 3.3) è un attributo filtrabile; data, branch e gli altri attributi scritti si
  mostrano nel dettaglio.
- Gli avvisi del formato (numeri non corrispondenti, elenchi non continui, valori non riconosciuti, ...) hanno i loro
  testi nel dizionario del formato.

### D3. File rivendicati

I file di format-archcentric.md (sezione 1), con i sinonimi delle cartelle: `requirements.md`, `decisions.md`, i file
`REQ-N-*.md` in `requirements/`, gli ADR (`ADR-NNN-*.md` e `NNNN-*.md`) in `decisions/`, i file `PLAN-N-*.md` in
`plans/`. In ciascuna delle tre cartelle i file possono stare anche in sottocartelle, a qualunque profondità, per
raccogliere gli elementi per tema: `decisions/sicurezza/ADR-007-autenticazione.md`. Una sottocartella non cambia
l'identificatore: i numeri restano unici nell'intero progetto, e due elementi con lo stesso numero sono duplicati.

La cartella del formato è la cartella delle specifiche di format-archcentric.md (sezione 1): `spec/`, oppure la
cartella del progetto.

### D4. Riconoscimento

Il riconoscimento (ADR-012 D4) guarda i file della D3 nella cartella delle specifiche:
- **certo**: un file `REQ-N-*.md`, `PLAN-N-*.md` o `ADR-NNN-*.md`; un `requirements.md` con almeno un titolo di
  requisito (format-archcentric.md, sezione 3.2); un `decisions.md` con almeno un titolo di ADR (sezione 4.5); un file
  `NNNN-*.md` con il blocco di attributi dopo il titolo (sezione 4.2);
- **possibile**: file `NNNN-*.md` senza blocco di attributi.

Il blocco di attributi `- **Nome:** valore` è il segno che distingue un ADR di questo formato da uno MADR (front matter
YAML) o nello stile di Nygard (stato in una sezione `## Status`). Un progetto che usava l'applicazione prima del
Requisito 20 ha solo questo adattatore come candidata, certa o possibile, e si apre com'era, senza domande.

### D5. Identificatori e viste

Gli identificatori degli elementi (`Req-N`, `ADR-NNN`, `ADR-NNN/Dn`, `PLAN-N`, format-archcentric.md, sezione 5) non
cambiano, e nemmeno quelli delle viste degli elementi (`Req-N`, `ADR-NNN`, `PLAN-N`) e della vista d'insieme (`all`):
il layout salvato per queste viste resta valido (ADR-001). Le viste sono quelle dei contenitori (ADR-012 D5):

| Vista di prima | Ora |
|---|---|
| tutti i requisiti (`requirements`) | la vista della cartella `requirements/` (`dir:requirements`), o del documento `requirements.md` |
| tutti gli ADR (`decisions`) | la vista della cartella `decisions/`, o del documento `decisions.md`; una sottocartella ha la sua |
| tutti i piani (`plans`) | la vista della cartella `plans/` |
| un file di requisito (`Req-N`) | la vista dell'elemento `Req-N`, con i suoi discendenti |
| un ADR, un piano | la vista dell'elemento |

Il layout salvato per `requirements`, `decisions` e `plans` non si migra.

### D6. Riferimenti

L'adattatore riconosce i riferimenti come dice format-archcentric.md (sezione 6): link riconosciuti dal nome del
file, identificatori nel testo, relazioni tipizzate, sottoalberi `Req-N.*`.

## Conseguenze

- I Requisiti 1, 2, 9 e 17 restano validi così come sono: descrivono la lettura di questo formato. Il Requisito 21 e
  format-archcentric.md (sezione 1) comprendono le sottocartelle della D3.
- Il formato resta com'è: non si allarga per leggere gli ADR di MADR o nello stile di Nygard, che avranno, se
  serviranno, i propri adattatori (ADR-012 D4).
