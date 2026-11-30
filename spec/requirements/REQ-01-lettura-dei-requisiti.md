# Requisito 1 - L'applicazione è in grado di leggere e visualizzare graficamente un documento dei requisiti
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione deve essere in grado di leggere e individuare la struttura di un documento dei requisiti scritto in
linguaggio naturale (come esemplificato nella proposal), nel formato che il progetto usa per le specifiche
(Requisito 20.2), e deve essere in grado di visualizzare graficamente i diversi requisiti utilizzando
rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.
A seconda del formato, i requisiti possono essere scritti in un unico documento, in un file per requisito o in un
file per gruppo di requisiti. Come li scrive ciascun formato è descritto nei Requisiti 21 (architecture-centric) e 22
(OpenSpec).

---

## Requisito 1.1 - L'applicazione riconosce la struttura dei documenti dei requisiti
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione individua i requisiti di ogni documento e, se il formato li prevede, i gruppi che li raccolgono. Il
testo di un documento che non appartiene a nessun requisito (ad esempio un preambolo) viene mostrato come
descrizione del documento e non genera nodi. Le parti che il formato non riconosce come requisiti, come una sezione
con un titolo di forma diversa, vengono ignorate nel grafo e segnalate come avviso (Requisito 14). I file che il
formato non riconosce come documenti dei requisiti sono trattati come altri documenti markdown (Requisito 4.3).

---

## Requisito 1.2 - L'applicazione mostra gli attributi dei requisiti
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione mostra gli attributi di ogni requisito che il formato prevede.
- Priorità e stato, dove il formato li scrive, vengono riconosciuti ignorando emoji e formattazione, ma sono
  mostrati così come sono scritti; dove il formato li ricava (ad esempio dalla posizione del documento), sono
  mostrati come ricavati.
- Un valore non riconosciuto per priorità o stato viene mostrato così com'è e segnalato come avviso.
- Gli attributi con altri nomi vengono conservati e mostrati nel dettaglio del requisito.

---

## Requisito 1.3 - L'applicazione usa l'identificatore e la gerarchia dei requisiti
- **Priorità:** alta
- **Stato:** 🟢 implementato

Ogni requisito ha un identificatore stabile, dato o ricavato dal formato, che l'applicazione usa per i riferimenti
(Requisito 9) e per ricordare il layout (Requisito 5.1). L'applicazione ricava dal formato anche la gerarchia dei
requisiti (Requisito 3.2): ad esempio dalla numerazione, o dal gruppo che li contiene.
Due requisiti con lo stesso identificatore vengono segnalati come avviso; nel grafo viene mostrato solo il primo,
nell'ordine che il formato stabilisce.
