# Requisito 20 - L'applicazione supporta formati di documentazione diversi
- **Priorità:** media
- **Stato:** 🟢 implementato
- **Correlato:** [Req-1](./REQ-01-lettura-dei-requisiti.md), [Req-2](./REQ-02-lettura-delle-decisioni-architetturali.md), [Req-9](./REQ-09-riferimenti-incrociati.md), [Req-17](./REQ-17-cambiamenti.md)

Esistono molti modi di scrivere requisiti, decisioni e cambiamenti in markdown accanto al codice, e se ne stanno
diffondendo altri, spesso legati agli assistenti di programmazione. L'applicazione non è legata a uno solo: legge
progetti scritti in formati di documentazione diversi e li mostra con le stesse viste, la stessa notazione e gli
stessi strumenti (navigazione, ricerca, filtri, avvisi, layout, diagrammi).

I formati supportati sono descritti ciascuno dal proprio requisito: il formato architecture-centric (Requisito 21) e
OpenSpec (Requisito 22). Un formato nuovo si aggiunge con un nuovo requisito, senza cambiare il comportamento dei
formati già supportati.

---

## Requisito 20.1 - Gli elementi di ogni formato sono mostrati per ruolo
- **Priorità:** media
- **Stato:** 🟢 implementato

Formati diversi chiamano in modo diverso cose simili: un requisito, un gruppo di requisiti, una decisione, un registro
di decisioni (come un ADR), un cambiamento pianificato. L'applicazione mostra ogni elemento con la notazione del suo
ruolo, la stessa in tutti i formati, e con il nome che il suo formato gli dà, nella lingua dell'interfaccia (Requisito 18). Lo
stesso vale per i collegamenti. Filtri e colori dipendono dal ruolo, quindi funzionano allo stesso modo in tutti i
formati.

---

## Requisito 20.2 - Un progetto può usare un formato per le specifiche e uno per le decisioni architetturali
- **Priorità:** media
- **Stato:** 🟢 implementato

Molti formati per le specifiche non hanno registri di decisioni architetturali: tengono le decisioni di design dentro
ogni cambiamento, e chi vuole registrare le decisioni architetturali usa un altro formato (ad esempio gli ADR). Un
progetto può quindi usare un formato per le specifiche (requisiti, loro gruppi e cambiamenti, con le decisioni di
design che fanno parte di un cambiamento) e uno, uguale o diverso, per le decisioni architetturali; non due formati
per la stessa categoria. Il grafo, le viste d'insieme (Requisito 3) e la ricerca comprendono gli elementi di
entrambi.

Le categorie non compaiono nell'interfaccia: l'elenco dei file (Requisito 4) mostra le raccolte di ciascun formato con
i nomi che il formato dà loro (ad esempio "Requisiti" e "Piani", oppure "Specs" e "Changes"). Una categoria senza
documenti non mostra niente.

---

## Requisito 20.3 - Il formato è riconosciuto da solo, e si può scegliere
- **Priorità:** media
- **Stato:** 🟢 implementato

All'apertura di un progetto l'applicazione riconosce, per ogni categoria, il formato dei suoi documenti dai loro nomi
e, dove i nomi non bastano, dal loro contenuto, senza che l'utente debba indicarlo. I formati riconosciuti sono
visibili, e l'utente può cambiarli.
- Se il riconoscimento è certo, il progetto si apre senza domande e senza che l'applicazione scriva niente.
- Se il riconoscimento è ambiguo, perché la stessa categoria ha documenti che più formati riconoscono come propri,
  l'applicazione chiede all'utente quale formato usare prima di mostrare il progetto.
- La scelta dell'utente, all'apertura o in seguito, è salvata nel file delle impostazioni del progetto
  (Requisito 12), che vale per le aperture successive e per chiunque usi il progetto. L'utente può anche scriverlo a
  mano. Se c'è, prevale sul riconoscimento.
- Se i documenti non corrispondono più alla scelta salvata, o durante l'aggiornamento automatico (Requisito 13)
  compare un formato diverso da quello in uso, l'applicazione lo segnala con un avviso (Requisito 14) che permette di
  scegliere di nuovo, senza cambiare formato da sola.

---

## Requisito 20.4 - Gli elementi di formati diversi si possono collegare
- **Priorità:** bassa
- **Stato:** 🟢 implementato

Un documento di un formato può riferirsi a un elemento di un altro formato con un link markdown al file (e, dove il
formato lo prevede, all'ancora) dell'elemento: ad esempio una decisione architetturale che dice quale requisito
soddisfa. Il riferimento è mostrato come gli altri collegamenti (Requisito 9). Le altre forme di riferimento, come gli
identificatori scritti nel testo, valgono solo tra documenti dello stesso formato.
