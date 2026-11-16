# Requisito 10 - L'utente può consultare il contenuto di un elemento e navigare tra gli elementi collegati
- **Priorità:** alta
- **Stato:** 🟢 implementato

La proposal indica come problema la difficoltà di leggere documenti lunghi e di navigare tra gli elementi.
- Selezionando un nodo si apre un pannello di dettaglio con il testo completo dell'elemento reso in markdown,
  i suoi attributi e l'elenco delle relazioni in ingresso e in uscita, con il loro tipo.
- Ogni relazione nel pannello porta all'elemento collegato, centrandolo nella vista.
- Selezionando un nodo vengono evidenziati i nodi collegati direttamente.
- Selezionare un nodo, e aprire o chiudere il pannello, non sposta la vista: resta l'inquadratura scelta
  dall'utente. Solo se il pannello coprirebbe il nodo selezionato la vista scorre, quanto basta a mostrarlo.
- Dal pannello si può aprire la vista del documento che contiene l'elemento (Requisito 4).
