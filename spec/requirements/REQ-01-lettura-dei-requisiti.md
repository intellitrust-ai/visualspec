# Requisito 1 - L'applicazione è in grado di leggere e visualizzare graficamente un documento dei requisiti
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione deve essere in grado di leggere e individuare la struttura di un documento dei requisiti scritto in
linguaggio naturale (come esemplificato nella proposal) e deve essere in grado di visualizzare graficamente
i diversi requisiti utilizzando rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.
I requisiti possono essere scritti in un unico documento o in un file per requisito. Il formato riconosciuto è quello
definito in [format.md](../format.md), sezioni 1, 2 e 3.

---

## Requisito 1.1 - L'applicazione riconosce la struttura dei documenti dei requisiti
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione individua i requisiti secondo [format.md](../format.md), sezioni 3.1, 3.2 e 3.6.
- Nel file unico `requirements.md`, il preambolo viene mostrato come descrizione del documento e non genera nodi, e
  una sezione di livello 2 il cui titolo non è un titolo di requisito viene ignorata nel grafo e segnalata come
  avviso (Requisito 14).
- Nella cartella `requirements/` ogni file contiene un requisito e i suoi figli. Vengono segnalati come avviso: un
  file di requisito senza titolo di livello 1; un numero nel titolo di livello 1 diverso da quello nel nome del file
  (vale il numero del nome del file); un ulteriore titolo di livello 1 nel file (trattato come titolo di livello 2);
  un titolo di livello 2 che non è un titolo di requisito (ignorato nel grafo); un figlio il cui numero non inizia
  con quello del requisito principale del file (viene letto comunque, con la gerarchia ricavata dal suo numero).

---

## Requisito 1.2 - L'applicazione mostra gli attributi dei requisiti
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione legge il blocco di attributi di ogni requisito ([format.md](../format.md), sezioni 2.2 e 3.3).
- Priorità e stato vengono riconosciuti ignorando emoji e formattazione, ma sono mostrati così come sono scritti.
- Un valore non riconosciuto per priorità o stato viene mostrato così com'è e segnalato come avviso.
- Gli attributi con altri nomi vengono conservati e mostrati nel dettaglio del requisito.

---

## Requisito 1.3 - L'applicazione usa l'identificatore e la gerarchia dei requisiti
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione usa l'identificatore `Req-N` ([format.md](../format.md), sezione 3.4) per i riferimenti
(Requisito 9) e per ricordare il layout (Requisito 5.1), e ricava dalla numerazione la gerarchia dei requisiti
(Requisito 3.2).
Due requisiti con lo stesso numero, nello stesso file o in file diversi, vengono segnalati come avviso; nel grafo
viene mostrato solo il primo, cercando prima in `requirements.md`, poi nella cartella `requirements/`, poi in `analysis/` e poi in `intents/`
([format.md](../format.md), sezione 1), in ordine di nome.
