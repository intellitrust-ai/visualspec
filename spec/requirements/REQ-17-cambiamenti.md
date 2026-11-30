# Requisito 17 - L'applicazione legge i cambiamenti pianificati
- **Priorità:** media
- **Stato:** 🟢 implementato

Il processo descritto dalla proposal prevede, dopo l'analisi e il design, un piano di implementazione, e un piano per
ogni cambiamento successivo. L'applicazione legge i cambiamenti (piani, change, ...) nel formato che il progetto usa
per le specifiche (Requisito 20.2) e li mostra come elementi, con ciò che realizzano o modificano e le citazioni del
loro testo. Come li scrive ciascun formato è descritto nei Requisiti 21 (i piani) e 22 (le change).

I file che il formato non riconosce come cambiamenti sono trattati come altri documenti markdown (Requisito 4.3). Le
parti non conformi al formato e i cambiamenti duplicati vengono segnalati come avviso (Requisito 14); di due
cambiamenti con lo stesso identificatore nel grafo viene mostrato solo il primo, nell'ordine che il formato
stabilisce.

Gli attributi di un cambiamento, come stato e data, vengono mostrati come quelli dei registri di decisioni
(Requisito 2.3); dove il formato prevede un avanzamento (compiti completati su quelli previsti), anche questo è
mostrato.
