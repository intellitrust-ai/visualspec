# Il formato OpenSpec in VisualSpec

Questo documento descrive come VisualSpec legge un progetto [OpenSpec](https://github.com/Fission-AI/OpenSpec)
(Requisito 22; ADR-014). È scritto per chi scrive i documenti: la struttura dei file, le sezioni e i comandi sono
quelli della documentazione di OpenSpec, che qui non si ripete; si dice solo che cosa VisualSpec ne ricava e che cosa
segnala. Per il formato architecture-centric vale [format-archcentric.md](./format-archcentric.md).

## 1. Cartelle e file

VisualSpec riconosce OpenSpec dalla cartella `openspec/` in cima al progetto, quando contiene `specs/` o `changes/`.
Si può anche aprire direttamente la cartella `openspec/`: un progetto senza `openspec/` né `spec/` che contiene una
spec di capability o un file di una change si legge come OpenSpec, con i percorsi qui sotto senza `openspec/`.
Un progetto usa un solo formato (Requisito 20.2): in un progetto OpenSpec le decisioni sono quelle del design delle
change, e i documenti fuori da `openspec/`, come eventuali ADR in `spec/decisions/`, non si vedono.

| File | Che cosa è |
|---|---|
| `openspec/specs/<capability>/spec.md` | la specifica corrente di una capability (il percorso può essere annidato: `auth/user-auth`) |
| `openspec/changes/<change>/proposal.md` | la proposta di una change in corso |
| `openspec/changes/<change>/design.md` | il design, con le decisioni |
| `openspec/changes/<change>/tasks.md` | i compiti, come caselle da spuntare |
| `openspec/changes/<change>/specs/<capability>/spec.md` | la delta di una capability |
| `openspec/changes/archive/AAAA-MM-GG-<change>/...` | una change archiviata, con gli stessi file |

Gli altri file sotto `openspec/` (`project.md`, `AGENTS.md`, i file di una change che lo schema predefinito non
prevede) si vedono come documenti markdown, senza elementi. `config.yaml` non si legge: VisualSpec segue lo schema
predefinito di OpenSpec (proposta, specifiche, design, compiti).

## 2. Elementi

| Elemento | Da dove | Intestazione del nodo | Titolo | Testo |
|---|---|---|---|---|
| capability | `specs/<capability>/spec.md` | il percorso (`auth/user-auth`) | nessuno | lo scopo, `## Purpose` |
| requisito | `### Requirement: <nome>` | il nome | nessuno | il testo e gli scenari |
| change | la cartella della change | il nome della cartella, senza la data dell'archivio | il titolo della proposta | la proposta |
| decisione di design | `## Decisions` di `design.md` | vedi la sezione 4 | | il testo della decisione |

- Gli scenari (`#### Scenario: <nome>`) fanno parte del testo del requisito: si leggono nel pannello di dettaglio e
  nella vista documento, non sono nodi.
- I titoli che i modelli di OpenSpec scrivono in cima ai documenti, `# Proposal`, `# Design`, `# Tasks` e
  `# Spec Delta`, non sono titoli: una change ha un titolo solo se la proposta ne ha uno proprio. Il prefisso
  `Proposal:` o `Change:` si toglie: `# Proposal: Autenticazione a due fattori` dà il titolo
  `Autenticazione a due fattori`.
- Nemmeno il titolo di livello 1 di `spec.md` è un titolo: `openspec archive` lo scrive come
  `# <capability> Specification`, e la capability si chiama come la sua cartella. Il nodo mostra solo il percorso;
  il titolo resta nella vista documento.
- Una change senza `proposal.md` è comunque un elemento, senza titolo né testo, con un avviso; le sue delta, il suo
  design e i suoi compiti si vedono come nelle altre change (sezione 7).
- Una capability che esiste solo nelle delta di una change in corso (una capability nuova) è un elemento, con i
  requisiti che la change le aggiunge e, come testo, lo scopo (`## Purpose`) scritto nella delta della change che la
  crea o, se quella non lo ha, nella prima delta che lo ha.
- L'avanzamento di una change è il numero di caselle spuntate (`- [x]`) su quelle di `tasks.md`, a qualunque livello
  dell'elenco; un `tasks.md` senza caselle non dà un avanzamento.

OpenSpec non ha identificatori. VisualSpec ne costruisce di propri, che non mostra ma usa nel file di layout
(`visualspec.layout`): `cap:<percorso>` per una capability, `cap:<percorso>#<nome normalizzato>` per un requisito
(il nome in minuscolo, con ogni sequenza di caratteri che non sono lettere o cifre sostituita da `-`),
`change:<nome>` per una change e `change:<nome>/Dn` per una sua decisione. Una change ha lo stesso identificatore in
corso e in archivio, così archiviarla non fa perdere la posizione dei suoi nodi. Rinominare un requisito ne cambia
l'identificatore: dopo la rinomina il requisito riceve una posizione automatica, e quella del vecchio nome resta tra
le voci del layout che non esistono più finché non la si elimina (Requisito 5.1).

## 3. Stato

Lo stato non si scrive: si ricava da dove stanno i documenti, e ha i nomi di OpenSpec.

| Elemento | Stato |
|---|---|
| requisito della specifica corrente | in vigore (current) |
| requisito aggiunto da una change in corso | proposto (proposed) |
| capability che esiste solo nelle delta di una change in corso | proposto (proposed) |
| change in corso senza caselle spuntate | proposto (proposed) |
| change in corso con almeno una casella spuntata | in corso (in progress) |
| change archiviata | archiviata (archived) |

Un requisito modificato o rimosso da una change in corso resta in vigore: il collegamento con la change dice che
sta per cambiare. Negli stessi colori degli altri formati, in vigore e archiviata sono ciò che è concluso.

## 4. Decisioni di design

Le decisioni sono quelle della sezione `## Decisions` di `design.md`, in una di queste forme:

- **titoli con il numero**, `### D1 — Motore embedded` (con uno dei separatori `-`, `–`, `—`, `.`, `:`): il numero è
  quello scritto, l'intestazione del nodo è `D1` e il titolo è `Motore embedded`, come per le decisioni di un ADR. Il
  numero può avere una lettera, `### D5b — Ordinamento`, per una decisione aggiunta tra D5 e D6 senza rinumerare
  (format-archcentric.md, sezione 4.4);
- **titoli senza numero**, `### Motore embedded`: le decisioni si numerano nell'ordine del documento e l'intestazione
  è il titolo, che nel nodo si legge su più righe. Basta un titolo senza numero perché tutta la sezione si legga in
  questa forma;
- **elenco numerato**: ogni voce di primo livello è una decisione, con il numero con cui la voce si mostra: le voci
  si contano dal numero della prima, come fa markdown, così `1.` scritto su ogni voce dà le decisioni 1, 2 e 3; un elenco che
  dopo un'interruzione non riprende la numerazione non contiene decisioni;
- **testo libero**: la sezione intera è una sola decisione, se ha del testo (un blocco di codice da solo non è una
  decisione).

Senza titolo, l'intestazione di una decisione è l'inizio del suo testo, o `Dn` se la voce non ha testo. I titoli di livello 4 dentro una decisione
(`#### Dettagli`) fanno parte del suo testo. Una change senza `design.md`, o senza la sezione `## Decisions`, non ha
decisioni; il nodo di una change indica quante ne ha.

## 5. Delta e relazioni

Ogni requisito di una delta di una change **in corso** collega la change al requisito, con il nome dell'operazione:

| Sezione della delta | Relazione |
|---|---|
| `## ADDED Requirements` | aggiunge |
| `## MODIFIED Requirements` | modifica |
| `## REMOVED Requirements` | rimuove |
| `## RENAMED Requirements` (`- FROM:` e `- TO:`) | rinomina |

- Un requisito aggiunto compare nella sua capability, come proposto, anche se non è ancora nella specifica.
- Un requisito modificato resta un solo nodo, quello della specifica: il pannello di dettaglio mostra il testo
  proposto dalla delta accanto a quello corrente.
- Una rinomina collega la change al requisito con il nome di adesso, l'unico che esiste. Un `MODIFIED` o un `REMOVED`
  della stessa delta che usa il nome nuovo, come chiede OpenSpec, tocca anch'esso il requisito con il nome di adesso.
- La relazione nasce nel file della delta: il dettaglio indica quel file e quella riga.
- Le delta di una change **archiviata** non si leggono: sono già applicate alle specifiche, che dicono come stanno le
  cose oggi. La change archiviata si vede con le sue decisioni e i suoi compiti, senza collegamenti ai requisiti.

## 6. Link

Un link markdown a un file `spec.md` di `openspec/specs/` indica la capability; con un'ancora indica un suo
requisito:

```markdown
[accesso](../auth/user-auth/spec.md)                      la capability
[accesso](../auth/user-auth/spec.md#requirement-user-login) il requisito, con l'ancora che GitHub dà al suo titolo
[accesso](../auth/user-auth/spec.md#user-login)           il requisito, con l'ancora del suo nome
```

Valgono, in quest'ordine, l'ancora che GitHub dà al titolo `### Requirement: <nome>`, quella che darebbe al solo
nome, e il nome normalizzato. Un'ancora che non indica un requisito (`#purpose`, uno scenario) indica la
capability. Un link con la sola ancora, in una spec, si riferisce alla stessa capability.

Nei documenti di OpenSpec i link sono citazioni.

## 7. Viste

Le viste sono quelle di ogni formato: la vista d'insieme, una per ogni cartella con elementi, una per ogni elemento e
una per ogni documento che dichiara relazioni (Requisito 4). In OpenSpec sono:

| Vista | Si apre da | Contenuto |
|---|---|---|
| d'insieme | la cima dell'elenco dei file | capability, requisiti e change, con un'opzione per tipo |
| `specs/` | la cartella | ogni capability con i suoi requisiti |
| una capability | la sua cartella o la sua `spec.md` | la capability, i suoi requisiti e, come nodi esterni, le change che li toccano |
| `changes/` | la cartella | ogni change con le sue decisioni; le archiviate si escludono con il filtro per stato |
| `changes/archive/` | la cartella | le change archiviate con le loro decisioni |
| una change | la sua cartella | la change, le sue decisioni e, come nodi esterni, le capability che tocca, con l'operazione e il numero dei requisiti sul collegamento |
| il design di una change | `design.md` | la change e le sue decisioni, con le relazioni delle decisioni, senza le capability che la change tocca; il design di una change archiviata, uguale alla vista della change, si apre come documento |
| una delta | il file della delta (`changes/<change>/specs/<capability>/spec.md`) | i requisiti che la delta tocca e, come nodo esterno, la change, con l'operazione sul collegamento |

La vista di una change mostra l'impatto di una modifica prima di archiviarla. Nelle viste in cui una change è interna
un requisito toccato è rappresentato dalla sua capability; i requisiti si vedono nella vista di ciascuna delta, che si
apre anche dal nodo della capability nella vista della change. `proposal.md` e `tasks.md` si aprono come documenti, e
il selettore Grafo / Documento porta alla vista della change. Le delta di una change archiviata, che non si leggono, si
aprono solo come documenti, senza selettore: la vista della change non mostrerebbe niente di loro. Le viste delle capability e di `specs/` si dispongono dall'alto in basso, quelle delle change, di `changes/`,
del design e delle delta da sinistra a destra.

## 8. Avvisi

VisualSpec segnala, con il file e la riga:

- due requisiti con lo stesso nome nella stessa capability, anche uno della specifica e uno aggiunto da una delta
  (vale il primo). Due change in corso che aggiungono lo stesso requisito propongono lo stesso elemento: non è un
  duplicato, e il requisito è collegato a tutte e due;
- una change presente due volte, in corso e in archivio o in due archivi (vale quella in corso, poi il primo archivio
  in ordine di data);
- una change senza `proposal.md`;
- una delta che modifica, rimuove o rinomina un requisito che non esiste (un riferimento non risolto);
- una rinomina senza `FROM` o senza `TO`;
- un requisito di una delta fuori dalle sezioni delle operazioni;
- uno scenario scritto con un titolo di livello diverso da 4, che OpenSpec non riconoscerebbe;
- due decisioni di design con lo stesso numero, e un elenco numerato di decisioni che non riprende la numerazione.

Un avviso non ferma la lettura: il resto del documento si legge comunque (Requisito 14).
