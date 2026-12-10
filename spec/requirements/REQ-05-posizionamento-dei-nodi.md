# Requisito 5 - Il posizionamento dei nodi nella vista grafica è deciso dall'utente
- **Priorità:** alta
- **Stato:** 🟢 implementato

Il posizionamento dei nodi nella vista grafica all'inizio è automatico, ma l'utente può spostare i nodi a piacere e il
sistema deve ricordare le posizioni dei nodi decise dall'utente nella vista grafica tra un run e l'altro.
Allo stesso modo occorre ricordare il formato e gli snodi delle frecce che collegano i nodi così come il loro
punto di ancoraggio.
L'utente può selezionare più nodi e spostarli insieme. Con Shift (oppure ⌘ o Ctrl) un clic aggiunge un nodo alla
selezione o lo toglie, e un trascinamento sullo sfondo traccia un riquadro che aggiunge i nodi interamente al suo
interno; un clic senza tasti, o Esc, lascia selezionato al più un nodo. Il pannello di dettaglio resta quello del nodo
selezionato con un clic semplice (Requisito 10). Trascinando uno dei nodi selezionati si spostano tutti: le frecce tra
due nodi spostati li seguono senza cambiare forma, quelle verso gli altri nodi si adattano come quando si sposta un
nodo solo.
Il layout è ricordato separatamente per ogni vista: la vista d'insieme e la vista di ogni documento.
Per ogni vista si ricorda anche l'inquadratura, cioè lo zoom e la parte del diagramma mostrata, come l'utente l'ha
lasciata: tornando sulla vista, dall'elenco dei file o da un nodo esterno, la si ritrova uguale.
Le modifiche si salvano da sole; l'utente vede quando sono in salvataggio, quando sono salvate e se il salvataggio
non è riuscito.

---

## Requisito 5.1 - Il layout salvato resiste all'evoluzione dei documenti
- **Priorità:** alta
- **Stato:** 🟢 implementato

- Il layout è associato agli identificatori degli elementi ([format-archcentric.md](../format-archcentric.md), sezione 5), non ai titoli: cambiare il
  titolo o il testo di un elemento non ne cambia la posizione.
- Gli elementi nuovi vengono posizionati automaticamente senza spostare quelli già posizionati dall'utente.
- I dati di layout degli elementi che non esistono più vengono conservati, così un elemento rimosso temporaneamente
  ritrova la sua posizione. L'utente può eliminarli con un comando esplicito.
- L'utente può ripristinare il posizionamento automatico di una vista, scegliendo la direzione in cui si dispone:
  dall'alto in basso, da sinistra a destra o dal basso verso l'alto. La scelta è ricordata per quella vista;
  l'inquadratura salvata si perde, perché la disposizione cambia.
