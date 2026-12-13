# Requisito 22 - L'applicazione supporta il formato OpenSpec
- **Priorità:** media
- **Stato:** 🟢 implementato
- **Deriva da:** [Req-20](./REQ-20-formati-di-documentazione.md)

[OpenSpec](https://github.com/Fission-AI/OpenSpec) organizza la documentazione per capability e per cambiamento:
- `openspec/specs/<capability>/spec.md` descrive come si comporta oggi una capability: uno scopo (`## Purpose`) e i
  suoi requisiti (`### Requirement: <nome>`), ognuno con i suoi scenari (`#### Scenario: <nome>`, con **WHEN** e
  **THEN**);
- `openspec/changes/<change>/` è un cambiamento in corso: una proposta (`proposal.md`), un design facoltativo
  (`design.md`, con le decisioni in `## Decisions`), i compiti come caselle da spuntare (`tasks.md`) e, per ogni
  capability toccata, una delta che aggiunge, modifica, rimuove o rinomina requisiti (`## ADDED Requirements`,
  `## MODIFIED Requirements`, `## REMOVED Requirements`, `## RENAMED Requirements`);
- un cambiamento completato viene archiviato in `openspec/changes/archive/AAAA-MM-GG-<change>/`, e le sue delta
  vengono applicate alle specifiche.

OpenSpec non ha identificatori (un requisito si riconosce dal nome), non ha riferimenti né relazioni tipizzate, e non
scrive lo stato negli attributi. Le decisioni di un progetto OpenSpec sono quelle del design di ogni cambiamento.
Il riconoscimento (Requisito 20.3) avviene dalla cartella `openspec/` con `specs/` o `changes/`, oppure, se si apre direttamente la
cartella `openspec/`, dai documenti del formato che contiene. I figli di questo requisito precisano
per OpenSpec i Requisiti 1 (requisiti), 9 (riferimenti) e 17 (cambiamenti).

---

## Requisito 22.1 - Capability, requisiti e cambiamenti sono elementi
- **Priorità:** media
- **Stato:** 🟢 implementato

Ogni capability è un elemento che contiene i suoi requisiti, con lo scopo (`## Purpose`) come testo; ogni requisito
è un elemento, e i suoi scenari fanno parte del suo testo (si vedono nel pannello di dettaglio e nella vista
documento, non come nodi). Ogni cambiamento, in corso o archiviato, è un elemento con il titolo e il testo della sua
proposta; le decisioni del suo design sono elementi contenuti nel cambiamento, e il nodo del cambiamento ne indica il
numero. Un cambiamento mostra il suo avanzamento come numero di compiti completati su quelli di `tasks.md`.

I titoli che i modelli di OpenSpec scrivono in cima ai documenti (`# Proposal`, `# Design`, `# Tasks`,
`# Spec Delta`) non sono titoli: un cambiamento ha come titolo quello della sua proposta solo se ne ha uno proprio
(`# Proposal: Autenticazione a due fattori`). Non è un titolo nemmeno quello di livello 1 della spec di una
capability (`# backend-service Specification`), che ripete il nome della cartella. Una capability che esiste solo nelle delta di un cambiamento in corso
ha come testo lo scopo scritto nella delta.

OpenSpec non ha identificatori da citare, quindi nei nodi (Requisito 3.1) l'intestazione è un nome breve e il titolo
non si ripete:
- per una capability, il percorso della capability (`auth/user-auth`), senza titolo;
- per un requisito, il suo nome (`User login`), che è anche il modo in cui OpenSpec lo identifica;
- per un cambiamento, il nome della sua cartella (`add-2fa`), seguito dal titolo della proposta se ne ha uno;
- per una decisione di design, il numero che le dà l'autore, se il titolo lo scrive (`### D1 — Motore embedded` ha
  intestazione `D1` e titolo `Motore embedded`), altrimenti il titolo, o l'inizio del testo se non ha titolo.

Gli identificatori sintetici con cui l'applicazione distingue questi elementi non si mostrano nei nodi.

---

## Requisito 22.2 - Le delta collegano i cambiamenti ai requisiti
- **Priorità:** media
- **Stato:** 🟢 implementato

Ogni requisito di una delta di un cambiamento in corso collega il cambiamento al requisito con il nome
dell'operazione: aggiunge, modifica, rimuove, rinomina. Le delta di un cambiamento archiviato sono già applicate alle
specifiche e non collegano niente: il cambiamento archiviato si vede con le sue decisioni e i suoi compiti. Un requisito aggiunto da un cambiamento in corso compare nella sua capability anche se non è
ancora nella specifica. Per un requisito modificato da un cambiamento in corso il pannello di dettaglio mostra il testo
proposto accanto a quello corrente. Un link markdown a un file di specifica è un riferimento alla capability, o al
requisito se l'ancora è il suo nome.

---

## Requisito 22.3 - Lo stato si ricava dalla posizione dei documenti
- **Priorità:** media
- **Stato:** 🟢 implementato

Lo stato di requisiti, capability e cambiamenti si ricava da dove stanno, e ha i nomi di OpenSpec: un requisito della
specifica è in vigore, uno aggiunto da un cambiamento in corso è proposto, come una capability che esiste solo nelle
delta; un cambiamento in corso è proposto finché nessun compito è completato, poi in corso; un cambiamento
archiviato è archiviato. Filtri e colori di stato funzionano come negli altri formati: in vigore e archiviato hanno il
colore di ciò che è concluso.

---

## Requisito 22.4 - Le viste mostrano capability e impatto dei cambiamenti
- **Priorità:** media
- **Stato:** 🟢 implementato

Le viste sono quelle di ogni formato (Requisiti 3 e 4), e in OpenSpec mostrano capability e impatto dei
cambiamenti:
- la vista della cartella `specs/`, con tutte le capability e i loro requisiti;
- la vista di una capability, con i suoi requisiti e, come nodi esterni, i cambiamenti che li toccano;
- la vista della cartella `changes/`, con tutti i cambiamenti, in cui gli archiviati si possono escludere con un
  filtro, e quella di `changes/archive/`, con i soli cambiamenti archiviati;
- la vista di un cambiamento, che si apre dalla sua cartella, con le sue decisioni e, come nodi esterni, le
  capability che tocca e come le tocca, così che l'impatto di un cambiamento si veda prima di archiviarlo;
- la vista di ogni delta di un cambiamento in corso, che è la vista del suo documento (Requisito 4.2): i requisiti
  che la delta aggiunge, modifica, rimuove o rinomina e, come nodo esterno, il cambiamento.

Nelle viste in cui un cambiamento è interno un requisito esterno non ha un nodo proprio: lo rappresenta la sua
capability (Requisito 4.4), con un collegamento per operazione che indica quanti requisiti tocca, come un ADR
esterno rappresenta le sue decisioni. Così anche un cambiamento che tocca decine di requisiti si legge. Dal nodo
della capability, nella vista di un cambiamento, si apre la vista della delta.

---

## Requisito 22.5 - Il layout sopravvive all'archiviazione
- **Priorità:** media
- **Stato:** 🟢 implementato

Archiviare un cambiamento non fa perdere la posizione dei suoi nodi, né quella dei requisiti che aggiunge, e
l'applicazione non riscrive il file di layout per il solo fatto dell'archiviazione. Un requisito rinominato è, per il
layout, un elemento nuovo: riceve una posizione automatica, e quella del vecchio nome resta tra le voci che non
esistono più finché l'utente non la elimina (Requisito 5.1).

---

## Requisito 22.6 - Le anomalie del formato sono segnalate
- **Priorità:** bassa
- **Stato:** 🟢 implementato

Vengono segnalati come avviso (Requisito 14), con il file e la riga:
- due requisiti con lo stesso nome nella stessa capability (vale il primo), ma non lo stesso requisito aggiunto da
  due cambiamenti in corso, che lo propongono entrambi;
- un cambiamento presente due volte, in corso e in archivio o in due archivi (vale quello in corso, poi il primo
  archivio in ordine di data);
- un cambiamento senza `proposal.md`;
- due decisioni di design con lo stesso numero, e un elenco numerato di decisioni che non riprende la numerazione,
  come per le decisioni di un ADR (Requisito 2.2);
- una delta di un cambiamento in corso che modifica, rimuove o rinomina un requisito che non esiste (come un
  riferimento non risolto, Requisito 9.3);
- una rinomina senza nome di origine o di destinazione;
- un requisito di una delta fuori da una sezione di operazione;
- uno scenario scritto con un titolo di livello diverso da 4, che OpenSpec non riconoscerebbe.
