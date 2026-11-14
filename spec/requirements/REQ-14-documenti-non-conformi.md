# Requisito 14 - I documenti non conformi non bloccano l'applicazione
- **Priorità:** alta
- **Stato:** 🟢 implementato

La lettura dei documenti è tollerante: le parti non conformi al formato vengono ignorate o interpretate nel modo più
ragionevole, e non impediscono di visualizzare il resto.
Ogni anomalia (sezione non riconosciuta, identificatore duplicato, riferimento non risolto, sezione mancante, ecc.)
è riportata in un elenco di avvisi con il file e la riga di origine. Dall'avviso si arriva all'elemento coinvolto.
