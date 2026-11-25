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
- Il nodo selezionato fa parte del luogo in cui si trova l'utente, come la vista (Requisito 4): l'indirizzo della
  pagina lo nomina, e tornando indietro si ritrovano, uno dopo l'altro, i nodi selezionati prima nella stessa vista,
  ciascuno con l'inquadratura che aveva. Togliere la selezione, o chiudere il pannello, non è un passo a cui si torna.
- Il pannello si allarga o si restringe trascinando una maniglia sul suo bordo, o con i tasti freccia; il doppio clic
  sulla maniglia torna alla larghezza iniziale. La larghezza scelta è ricordata dal browser, come quella dell'elenco
  dei file.
- Dal pannello si può aprire la vista del documento che contiene l'elemento (Requisito 4).
