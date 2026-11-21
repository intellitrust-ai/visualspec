# Requisito 2 - L'applicazione è in grado di leggere e visualizzare graficamente le decisioni architetturali
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione deve essere in grado di leggere e individuare la struttura dei documenti delle decisioni
architetturali scritti in linguaggio naturale (come esemplificato nella proposal), nel formato che il progetto usa per
questa categoria (Requisito 20.2), e deve essere in grado di visualizzare graficamente i diversi registri di
decisioni utilizzando rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.
A seconda del formato, i registri possono essere scritti in un file ciascuno o più in uno stesso documento. Se un
registro contiene più decisioni verrà usata una rappresentazione grafica per ogni decisione (vedi Requisiti 3.1 e 4).
Come il formato architecture-centric scrive le decisioni architetturali, con gli ADR, è descritto nel Requisito 21.

---

## Requisito 2.1 - L'applicazione riconosce la struttura dei registri di decisioni
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione individua di ogni registro di decisioni ciò che il suo formato prevede: titolo, identificatore,
sezioni (ad esempio contesto, opzioni considerate, decisioni, conseguenze). Le sezioni non sono elementi: vengono
conservate e mostrate nel dettaglio del registro, comprese quelle che il formato non riconosce.
I file che il formato non riconosce come registri sono trattati come altri documenti markdown (Requisito 4.3). Le
parti non conformi al formato e i registri duplicati vengono segnalati come avviso (Requisito 14); di due registri
con lo stesso identificatore nel grafo viene mostrato solo il primo, nell'ordine che il formato stabilisce.

---

## Requisito 2.2 - L'applicazione riconosce le decisioni di un registro
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione individua le decisioni di ogni registro e i loro identificatori, in tutte le forme che il formato
prevede, comprese le decisioni aggiunte in seguito (ad esempio negli addendum). Identificatori di decisione
duplicati vengono segnalati come avviso; viene mostrata solo la prima decisione con quell'identificatore. Un registro
senza decisioni riconoscibili viene mostrato senza decisioni, senza avvisi.

---

## Requisito 2.3 - L'applicazione mostra gli attributi dei registri di decisioni
- **Priorità:** media
- **Stato:** 🟢 implementato

L'applicazione mostra gli attributi di ogni registro che il suo formato prevede, come stato e data, riconoscendo i
valori noti (lo stato è ricondotto ai valori comuni a tutti i formati, Requisito 20.1); gli attributi con altri nomi vengono mostrati così come sono scritti.
