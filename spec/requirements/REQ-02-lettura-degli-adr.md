# Requisito 2 - L'applicazione è in grado di leggere e visualizzare graficamente uno o più documenti ADR
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione deve essere in grado di leggere e individuare la struttura di uno o più documenti ADR scritti in
linguaggio naturale (come esemplificato nella proposal) e deve essere in grado di visualizzare graficamente
i diversi ADR utilizzando rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.
Gli ADR possono essere scritti in un file per ADR o tutti in un unico documento. Se un ADR contiene più decisioni verrà usata una rappresentazione grafica per ogni decisione
(vedi Requisiti 3.1 e 4). Il formato riconosciuto è quello definito in [format.md](../format.md), sezioni 2 e 4.

---

## Requisito 2.1 - L'applicazione riconosce la struttura degli ADR
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione individua titolo, identificatore e sezioni di ogni ADR secondo [format.md](../format.md),
sezioni 1, 4.1, 4.3 e 4.5. I file della cartella `decisions/` il cui nome non inizia con un numero di ADR non
sono ADR e non producono avvisi: sono trattati come altri documenti markdown (Requisito 4.3). Vengono segnalati come
avviso (Requisito 14):
- un file di ADR senza titolo di livello 1;
- un numero nel titolo diverso da quello nel nome del file (vale il numero del nome del file);
- un ulteriore titolo di livello 1 in un file di ADR, che viene trattato come titolo di livello 2;
- in `decisions.md`, un titolo di livello 2 che non è il titolo di un ADR con il suo numero, che viene ignorato nel
  grafo;
- due ADR con lo stesso numero, nella stessa forma o in forme diverse: nel grafo viene mostrato solo il primo,
  cercando prima in `decisions.md`, poi nella cartella `decisions/`, poi in `design/` e poi in `adr/`
  ([format.md](../format.md), sezione 1), in ordine di nome.

Le sezioni con altri nomi vengono conservate e mostrate nel dettaglio dell'ADR.

---

## Requisito 2.2 - L'applicazione riconosce le decisioni di un ADR nei formati previsti
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione individua le decisioni di ogni ADR e i loro identificatori, addendum compresi, in tutti i formati
di [format.md](../format.md), sezioni 4.4 e 4.5. Identificatori di decisione duplicati vengono segnalati come avviso; viene
mostrata solo la prima decisione con quell'identificatore. Un elenco numerato della sezione delle decisioni che non
riprende la numerazione dell'elenco precedente viene segnalato come avviso, e le sue voci non sono decisioni. Un ADR senza decisioni riconoscibili viene mostrato senza
decisioni, senza avvisi.

---

## Requisito 2.3 - L'applicazione mostra gli attributi degli ADR
- **Priorità:** media
- **Stato:** 🟢 implementato

L'applicazione legge il blocco di attributi di ogni ADR ([format.md](../format.md), sezione 4.2) con le stesse regole
del Requisito 1.2 per lo stato e per gli attributi con altri nomi.
