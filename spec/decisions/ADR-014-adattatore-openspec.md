# ADR 014 - OpenSpec è letto da un adattatore

- **Stato:** ✅ accettato
- **Data:** 2026-11-27
- **Soddisfa:** [Req-22](../requirements/REQ-22-formato-openspec.md)
- **Correlato:** [Req-5](../requirements/REQ-05-posizionamento-dei-nodi.md), [Req-9](../requirements/REQ-09-riferimenti-incrociati.md)
- **Presuppone:** [ADR-1](./ADR-001-posizionamento-nodi-tramite-annotazioni.md), [ADR-12](./ADR-012-formati-di-documentazione.md)

## Contesto

[OpenSpec](https://github.com/Fission-AI/OpenSpec) organizza i documenti così (Requisito 22):

```
openspec/
├── config.yaml
├── specs/<capability>/spec.md          # le specifiche correnti, una per capability (percorsi anche annidati)
└── changes/
    ├── <change>/                       # una modifica in corso
    │   ├── proposal.md
    │   ├── design.md                   # facoltativo
    │   ├── tasks.md
    │   └── specs/<capability>/spec.md  # delta della capability
    └── archive/AAAA-MM-GG-<change>/    # le modifiche completate, con la stessa struttura
```

```markdown
## Purpose
...

## Requirements

### Requirement: User login
The system SHALL ...

#### Scenario: Valid credentials
- **WHEN** ...
- **THEN** ...
```

Nei file delta i requisiti stanno sotto `## ADDED Requirements`, `## MODIFIED Requirements`,
`## REMOVED Requirements` e `## RENAMED Requirements` (con `FROM:`/`TO:`). L'archiviazione di una change applica le
delta alle specifiche correnti e sposta la change in `archive/`. Rispetto al formato architecture-centric, OpenSpec:
- **non ha identificatori**: un requisito si riconosce dal testo del suo titolo, che cambia con una `RENAMED`;
- **non ha riferimenti né relazioni tipizzate**: i legami sono strutturali (una capability contiene i requisiti, una
  change modifica requisiti con le sue delta);
- **non ha attributi di stato**: lo stato si ricava dalla posizione del file;
- tiene le decisioni nella sezione `## Decisions` di `design.md`, in testo libero, una per change e non per tema.

Da decidere: quali tipi hanno gli elementi di OpenSpec e come si dispongono nella struttura comune (ADR-012 D2),
quali identificatori stabili hanno per il layout, come si rappresentano le delta, e come si leggono le viste comuni
(ADR-012 D5) su un progetto OpenSpec.

## Decisioni

### D1. File rivendicati e riconoscimento

L'adattatore `openspec` rivendica tutti i file sotto `openspec/`, e il riconoscimento è certo (ADR-012 D4) se
`openspec/` contiene `specs/` o `changes/`: la cartella è un segno che nessun altro formato noto usa. Le decisioni
sono quelle di design, in `design.md`, che fanno parte della change; un registro di ADR fuori da `openspec/` non si
vede (ADR-012 D4).

Come il formato architecture-centric si apre anche dalla cartella delle specifiche (format-archcentric.md, sezione 1), OpenSpec si
apre anche dalla cartella `openspec/`: se il progetto non ha né `openspec/` né `spec/`, la cartella del formato è il
progetto stesso. Senza il nome della cartella il segno è più debole, perché `specs/` e `changes/` sono nomi comuni: il
riconoscimento è certo solo se il progetto contiene un documento del formato, una spec di capability
(`specs/<capability>/spec.md`) o un file di una change (`changes/<change>/proposal.md`, `design.md`, `tasks.md` o una
delta). Con `spec/` e senza `openspec/` la cartella del formato resta `openspec/`, che non c'è: i documenti di
OpenSpec non si cercano dentro la cartella delle specifiche.

### D2. Tipi e struttura

| OpenSpec | Tipo | Nel dizionario (it / en) | Contiene | Testo da |
|---|---|---|---|---|
| capability (la cartella `specs/<capability>/`) | `capability` | capability / capability | requisiti, autonomi | `## Purpose` di `spec.md` |
| `### Requirement: <nome>` | `requirement` | requisito / requirement | niente | testo e scenari |
| `#### Scenario: <nome>` | nessun elemento: fa parte del testo del requisito | | | |
| change (la cartella `changes/<change>/` o `changes/archive/AAAA-MM-GG-<change>/`) | `change` | change / change | decisioni di design, come parti | `proposal.md` (titolo e testo), avanzamento da `tasks.md` |
| decisione di `design.md` | `design-decision` | decisione di design / design decision | niente | sezione `## Decisions` |

- La capability e la change sono cartelle che sono elementi (ADR-012 D2): selezionare la cartella apre la vista
  dell'elemento.
- Nelle viste in cui una change è interna, i requisiti che la change tocca si mostrano sulla loro capability (D7).

- Gli scenari non sono nodi: in una capability media sarebbero più dei requisiti e renderebbero il grafo illeggibile.
- Una change senza `proposal.md` è comunque un elemento, senza titolo né testo, con un avviso (Requisito 22.6). Nessun
  documento la definisce: il primo della sua cartella è solo quello che si apre da lei, e le sue delta, il design e i
  compiti hanno le viste che avrebbero con la proposta (D7). Una capability che esiste solo nelle
  delta di una change in corso è un elemento, con i requisiti che la change le aggiunge e, come testo, lo scopo
  (`## Purpose`) scritto nella delta della change che la crea o, se quella non lo ha, nella prima delta che lo ha.
- I titoli di livello 1 dei modelli di OpenSpec (`# Proposal`, `# Design`, `# Tasks`, `# Spec Delta`) non sono
  titoli del documento. Il titolo di una change è quello della sua proposta senza il prefisso `Proposal:` o
  `Change:`, se ne resta uno. Non è un titolo nemmeno il titolo di livello 1 di `spec.md`, che `openspec archive`
  scrive come `# <capability> Specification`: una capability si chiama come la sua cartella e non ha titolo.
- Le decisioni di `design.md` sono quelle della sezione `## Decisions`, nelle forme delle decisioni del kit comune
  (format-archcentric.md, sezione 4.4), che il formato architecture-centric usa per le decisioni di un ADR:
  - titoli `### Dn - <titolo>` (con i separatori di format-archcentric.md, sezione 2.3): il numero è quello dell'autore,
    l'intestazione è `Dn` e il titolo è quello senza il prefisso, come per la decisione di un ADR; vale anche un numero
    con una lettera, `### D5b - <titolo>`, per una decisione aggiunta tra due senza rinumerare;
  - titoli `### <titolo>` senza `Dn`, la forma più comune in OpenSpec: numerati nell'ordine del documento, con il
    titolo come intestazione. Basta un titolo senza `Dn` perché la sezione si legga tutta in questa forma: mescolare
    i numeri dell'autore e quelli della posizione darebbe due decisioni con lo stesso identificatore;
  - le voci di un elenco numerato, numerate come le mostra markdown (dal numero della prima voce, una dopo l'altra:
    `1.` scritto su ogni voce, forma comune, dà le decisioni 1, 2 e 3), oppure il testo libero della sezione, se ne ha, come
    una sola decisione; senza titolo, l'intestazione è l'inizio del testo, o il numero se non ce n'è.

  Due decisioni con lo stesso numero, e un elenco che non riprende la numerazione, danno gli stessi avvisi che in un
  ADR (Requisito 22.6). Una change senza `design.md` non ha decisioni, e il suo nodo indica quante ne ha.
- L'avanzamento di una change è il numero di caselle spuntate (`[x]`) su quelle di `tasks.md` (ADR-012 D3).

### D3. Identificatori sintetici, stabili rispetto all'archiviazione

| Elemento | Identificatore | Esempio |
|---|---|---|
| capability | `cap:<percorso>` | `cap:auth/user-auth` |
| requisito | `cap:<percorso>#<nome normalizzato>` | `cap:auth/user-auth#user-login` |
| change | `change:<nome>`, senza la data dell'archivio | `change:add-2fa` |
| decisione | `change:<nome>/Dn` | `change:add-2fa/D1` |

- Il nome normalizzato di un requisito è il titolo in minuscolo, con ogni sequenza di caratteri diversi da lettere e
  cifre sostituita da `-`, senza `-` all'inizio e alla fine. Gli identificatori non contengono spazi né `>`, come richiede il file di layout (ADR-001 D2),
  e i prefissi li separano dalle forme degli identificatori delle viste di cartelle e documenti (ADR-012 D5).
- L'identificatore di un requisito segue il suo nome, come in OpenSpec, che riconosce un requisito dal titolo anche
  nelle delta. Rinominare un requisito ne cambia l'identificatore, e la posizione salvata resta al vecchio (D4).
  L'alternativa, la posizione nella capability, cambierebbe a ogni inserimento o riordino e passerebbe la posizione
  salvata al requisito sbagliato senza che si veda; un requisito aggiunto da una delta non ha ancora una posizione.
- Gli identificatori sintetici servono al modello e al layout, non si mostrano: l'intestazione dei nodi è il nome
  breve del Requisito 22.1 (percorso della capability, nome del requisito, nome della change).
- Una change ha lo stesso identificatore in corso e in archivio: archiviarla non fa perdere il suo layout. Un requisito
  aggiunto da una change in corso ha già l'identificatore che avrà nella specifica corrente (Requisito 22.5).
- Due requisiti con lo stesso nome normalizzato nella stessa capability, o una change presente sia in corso sia in
  archivio, sono duplicati: vale il primo, con un avviso (Requisito 22.6). Due change in corso che aggiungono lo
  stesso requisito propongono lo stesso elemento, che è collegato a tutte e due, senza avviso. Le change in corso vengono prima di quelle
  archiviate.

### D4. Le delta delle change archiviate non si leggono

Una change archiviata è un elemento, con le sue decisioni, l'avanzamento e lo stato archiviata (D6), ma le sue delta
non creano relazioni né requisiti: sono già applicate alle specifiche correnti, che dicono come stanno le cose oggi.
Collegarle ai requisiti di oggi vorrebbe dire seguire la storia, cioè cercare con il nome nuovo un requisito
rinominato da un archivio successivo e tacere su quelli rimossi poi, per un'informazione che serve poco.

Ne segue che una rinomina non sposta il layout. Rinominare un requisito ne cambia l'identificatore (D3): dopo
l'archiviazione il requisito rinominato riceve una posizione automatica, senza spostare gli altri nodi (ADR-007), e la
riga del vecchio identificatore diventa orfana (ADR-001 D4), finché l'utente non la elimina. L'applicazione non scrive
il file di layout solo perché una change è stata archiviata (Requisito 22.5).

### D5. Relazioni dalle delta

Ogni requisito di un file delta di una change in corso crea una relazione tipizzata (ADR-012 D2) dalla change al
requisito, con il tipo dell'operazione: `adds` (`ADDED`), `modifies` (`MODIFIED`), `removes` (`REMOVED`), `renames` (`RENAMED`,
verso il nome nuovo). Le etichette vengono dal dizionario del formato (Aggiunge, Modifica, Rimuove, Rinomina; Adds,
Modifies, Removes, Renames), non dal titolo scritto nella delta.
- Un requisito `MODIFIED` è un solo nodo, quello della specifica corrente; il pannello di dettaglio mostra il testo
  proposto accanto a quello corrente.
- Un requisito `ADDED` da una change in corso, che non è ancora nella specifica corrente, è un nodo della sua
  capability.
- La relazione nasce nel file della delta, che è la posizione del riferimento, anche se l'origine è la change.
- Una `RENAMED` di una change in corso collega la change al requisito con il nome di adesso, l'unico che esiste: lo
  porterà al nome nuovo l'archiviazione. Un `MODIFIED` o un `REMOVED` della stessa delta che usa il nome nuovo,
  come chiede OpenSpec, tocca anch'esso il requisito con il nome di adesso.
- `MODIFIED`, `REMOVED` o `RENAMED` di un requisito che non esiste sono riferimenti non risolti (Requisito 9.3).
- Le delta di una change archiviata non creano relazioni (D4).
- I link markdown verso un file di OpenSpec indicano la
  capability se puntano a `spec.md`, il requisito se l'ancora è quella che GitHub dà al suo titolo
  (`#requirement-user-login`) o al suo nome, oppure il suo nome normalizzato; vale prima il titolo, poi il nome, poi il
  nome normalizzato. Un'ancora che non indica un requisito (`#purpose`, uno scenario) indica la capability. Nel testo
  di OpenSpec sono citazioni.

### D6. Stato ricavato

Gli stati sono quelli che OpenSpec fa capire dalla posizione dei file, con i loro nomi (ADR-012 D3):

| Elemento | Stato (identificatore: it / en) | Tono |
|---|---|---|
| requisito della specifica corrente | `current`: in vigore / current | `done` |
| requisito aggiunto da una change in corso | `proposed`: proposto / proposed | `proposed` |
| capability che esiste solo nelle delta di una change in corso | `proposed`: proposto / proposed | `proposed` |
| change in corso senza caselle spuntate | `proposed`: proposto / proposed | `proposed` |
| change in corso con almeno una casella spuntata | `in-progress`: in corso / in progress | `in-progress` |
| change archiviata | `archived`: archiviata / archived | `done` |

Un requisito modificato o rimosso da una change in corso resta in vigore: il collegamento con la change dice che sta
per cambiare. Uno stato ha un nome solo, qualunque sia il tipo dell'elemento: `proposed` è "proposto" anche per una
capability o una change.

### D7. Viste

Le viste sono quelle dei contenitori (ADR-012 D5):

| Vista | Identificatore | Contenuto |
|---|---|---|
| vista d'insieme | `all` | capability, requisiti e change |
| la cartella `specs/` | `dir:specs` | le capability e i loro requisiti, con il contenimento |
| una capability | `cap:<percorso>` | la capability, i suoi requisiti e, come nodi esterni, le change che li toccano |
| la cartella `changes/` | `dir:changes` | le change, in corso e archiviate, con le decisioni; `changes/archive/` ha la sua vista |
| una change | `change:<nome>` | la change, le sue decisioni e, come nodi esterni, le capability che tocca, con l'operazione e il numero dei requisiti sul collegamento |
| una delta | `doc:<percorso del file>` | i requisiti che la delta tocca e, come nodo esterno, la change, con l'operazione sul collegamento |

La vista di una change è quella che il formato architecture-centric non ha: mostra l'impatto di una modifica prima di
archiviarla. Una change reale tocca spesso decine di requisiti in poche capability (nel progetto di prova del PO 50
requisiti in 4 capability): un nodo per requisito farebbe della vista una colonna di 70 nodi. Per questo, nelle viste
in cui una change è interna, un requisito esterno si mostra sulla sua capability (ADR-012 D3, D5): i collegamenti dello
stesso tipo verso i requisiti di una capability diventano uno solo, con il loro numero, e la capability è esclusa da un
filtro sugli elementi solo se lo sono tutti i requisiti che rappresenta. Un requisito interno alla vista non si
raccoglie.

I requisiti si leggono nella vista di ciascuna delta: un documento con relazioni scritte per elementi di altri
documenti ha come elementi interni quelli verso cui vanno (ADR-012 D5), qui i requisiti che la delta tocca, compresi
quelli che aggiunge. La capability non è nella vista, nemmeno quella che la delta crea: una capability è una cartella, e
sta nella sua. Dal nodo di una capability nella vista di una change si apre la vista della delta di quella change sulla
capability, il documento in cui le relazioni sono scritte; nella vista `dir:changes` la capability toccata da una sola
change apre la delta di quella change, quella toccata da più change la sua vista.

I file di una change si aprono come dice ADR-012 D5. La cartella della change apre la vista della change, e nell'elenco
dei file ne mostra intestazione, titolo e stato. `design.md` ha la sua vista: la change e le sue decisioni, con le
relazioni delle decisioni ma senza quelle della change, cioè senza le capability che tocca. Il design di una change
archiviata, che non tocca capability (D4), avrebbe la stessa vista della change: si apre come documento, come la
proposta. `proposal.md`, che
definisce solo la change, e `tasks.md` si aprono come documenti; il selettore Grafo / Documento porta alla vista della
change. Le delta delle change archiviate, che non si leggono (D4), si aprono solo come documenti, senza vista grafica:
la vista della change archiviata mostra la change e le sue decisioni, quasi la stessa del design, e niente della delta.
La `spec.md` di una capability, che definisce
anche i requisiti, apre la vista della capability.

La direzione del layout segue la struttura (ADR-007 D1): le viste delle capability e di `specs/` dall'alto in basso,
come quelle dei requisiti, perché una capability contiene requisiti autonomi; quelle delle change, di `changes/`, del
design e delle delta da sinistra a destra, come quella di un ADR, così le decine di decisioni e di requisiti toccati stanno in
colonna e si leggono scorrendo.

### D8. Cosa resta fuori

Gli schemi personalizzati di `config.yaml` e gli store esterni: si legge lo schema predefinito
(proposta → specifiche → design → task); gli altri file di una change si vedono solo come documenti.

## Conseguenze

- Il formato, per come l'applicazione lo legge, si descrive in [format-openspec.md](../format-openspec.md), che
  cita la documentazione di OpenSpec senza ripeterla.
- I casi di prova sono un progetto OpenSpec di esempio nei test di `core`, con specifiche, change in corso e
  change archiviate.
- Gli avvisi del Requisito 22.6 che sono generici (requisito e decisione duplicati, elenco non continuo, riferimento
  non risolto) usano le voci comuni del protocollo, con l'intestazione dell'elemento al posto del suo identificatore
  sintetico (ADR-015 D4); gli altri (change duplicata, rinomina incompleta, requisito fuori da un'operazione, scenario
  di livello sbagliato) hanno i testi nel dizionario del formato (ADR-012 D3).

## Questioni rimandate

Le due questioni seguenti non servono al Requisito 22 e sono rimandate a una versione successiva, senza un piano:

1. Gli scenari potrebbero diventare parti di un requisito (ADR-012 D2), con un nodo proprio solo nella vista del
   requisito.
2. Una vista con le differenze tra testo corrente e testo proposto da un `MODIFIED`: oggi il pannello di dettaglio
   mostra i due testi uno accanto all'altro (Requisito 22.2).
