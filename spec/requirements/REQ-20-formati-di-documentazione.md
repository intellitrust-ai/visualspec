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

## Requisito 20.1 - Gli elementi di ogni formato sono mostrati per la loro struttura, con i termini del formato
- **Priorità:** media
- **Stato:** 🟢 implementato

Formati diversi chiamano in modo diverso cose simili, e organizzano i documenti in modo diverso: requisiti numerati
in gerarchia, ADR con le loro decisioni e piani; oppure capability con i loro requisiti e change con le loro decisioni
di design. L'applicazione non riconduce i concetti di un formato a quelli di un altro: conosce solo la struttura,
uguale in tutti i formati.
- Un progetto è fatto di **cartelle**, **documenti** ed **elementi**. Un elemento può contenere altri elementi, che
  sono **autonomi**, con un nodo proprio in ogni vista (come i figli di un requisito), oppure sue **parti**, che
  esistono solo dentro di lui (come le decisioni di un ADR). Una cartella può essere essa stessa un elemento, come una
  change di OpenSpec.
- Gli elementi sono legati dal contenimento, dalle citazioni scritte nel testo (Requisito 9.2) e dalle relazioni
  tipizzate che il formato prevede (`Soddisfa`, `Realizza`, le operazioni di una delta, ...).
- Il formato dà i nomi: dei tipi di elemento e di relazione, degli stati, degli attributi che mostra. La notazione è
  la stessa in tutti i formati: la forma di un nodo viene dalla struttura (una parte è un nodo più piccolo, un elemento
  con parti ne mostra il numero), il colore dal tipo, il colore dello stato dal suo significato (proposto, in corso,
  concluso, rifiutato, ...). I filtri (Requisito 11) sono quelli che il formato offre.

---

## Requisito 20.2 - Un progetto usa un solo formato
- **Priorità:** media
- **Stato:** 🟢 implementato

Un formato di documentazione è un metodo: chi usa OpenSpec tiene le decisioni di design dentro le change, chi usa gli
ADR le tiene in un registro a sé. Mescolare due formati nello stesso progetto non è supportato: un progetto è letto con
un solo formato, e il grafo, la vista d'insieme (Requisito 3), l'elenco dei file (Requisito 4) e la ricerca
comprendono gli elementi di quel formato. I documenti di un altro formato, se stanno nella cartella del formato del
progetto, sono documenti markdown come gli altri (Requisito 4.3).

---

## Requisito 20.3 - Il formato è riconosciuto da solo, e si può scegliere
- **Priorità:** media
- **Stato:** 🟢 implementato

All'apertura di un progetto l'applicazione riconosce il formato dei suoi documenti dai loro nomi e, dove i nomi non
bastano, dal loro contenuto, senza che l'utente debba indicarlo. Il formato del progetto è visibile, e l'utente può
cambiarlo.
- Se il riconoscimento è certo, il progetto si apre senza domande e senza che l'applicazione scriva niente. Un
  progetto senza documenti riconosciuti si apre nel formato architecture-centric, con i suoi avvisi.
- Se il riconoscimento è ambiguo, perché il progetto ha documenti che più formati riconoscono come propri,
  l'applicazione chiede all'utente quale formato usare prima di mostrare il progetto.
- La scelta dell'utente, all'apertura o in seguito, è salvata nel file delle impostazioni del progetto
  (Requisito 12), che vale per le aperture successive e per chiunque usi il progetto. L'utente può anche scriverlo a
  mano. Se c'è, prevale sul riconoscimento; se non si legge o nomina un formato che l'applicazione non conosce, un
  avviso lo segnala e vale il riconoscimento.
- Se i documenti non corrispondono più alla scelta salvata, o durante l'aggiornamento automatico (Requisito 13)
  compare un formato diverso da quello in uso, l'applicazione lo segnala con un avviso (Requisito 14) che permette di
  scegliere di nuovo, senza cambiare formato da sola.
