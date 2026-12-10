# ADR 001 - Posizionamento dei nodi tramite annotazioni

- **Stato:** ✅ accettato
- **Data:** 2026-09-03
- **Decisore:** PO
- **Soddisfa:** [Req-5](../requirements/REQ-05-posizionamento-dei-nodi.md), [Req-5.1](../requirements/REQ-05-posizionamento-dei-nodi.md#req-5.1)
- **Correlato:** [Req-12](../requirements/REQ-12-documenti-non-modificati.md)

## Contesto

Il Requisito 5 chiede di ricordare tra un run e l'altro le posizioni dei nodi scelte dall'utente, il formato e gli
snodi delle frecce e i loro punti di ancoraggio, separatamente per ogni vista (model.md, sezione 5).
Il Requisito 5.1 chiede che questi dati siano legati agli identificatori degli elementi e che resistano
all'evoluzione dei documenti. Il Requisito 12 vieta di modificare i documenti dei requisiti e degli ADR.

Il software [archyne](https://github.com/archyne/archyne) risolve un problema simile con annotazioni in un file di
testo. Ad esempio visualizza un diagramma di classi in formato mermaid, e le posizioni sono scritte come commenti nel
file mermaid stesso:

```
classDiagram
class Animal {
+int age
+makeSound() void
}
Animal <|-- Dog
%% graph:positions {"Animal":{"x":-36,"y":-48},"Dog":{"x":96,"y":120}}
```

I dati di layout fanno parte del progetto, quindi devono poter essere versionati insieme ai documenti
(es. con git) e condivisi tra le persone che lavorano sul progetto.

## Opzioni considerate

**Annotazioni dentro i documenti markdown**: commenti HTML (`<!-- ... -->`) nel documento dei requisiti e negli ADR,
come fa archyne con il file mermaid. Il layout resta vicino agli elementi, ma ogni spostamento di un nodo modifica i
documenti dell'utente, in contrasto con il Requisito 12, e mescola dati di presentazione con il contenuto. Il layout
della vista d'insieme, e quello dei nodi esterni nelle viste dei documenti, riguardano elementi di file diversi e non
hanno inoltre un file naturale in cui stare.

**Annotazioni in un file di testo dedicato nella cartella del progetto**: stesso stile di annotazioni di archyne, ma in
un file separato. I documenti non vengono toccati, il file è versionabile e le modifiche producono differenze
leggibili.

**Memoria locale del browser** (es. localStorage o IndexedDB): nessun file da gestire, ma il layout non è
versionabile, non è condivisibile e si perde cambiando browser o macchina.

## Decisioni

### D1. Il layout è salvato come annotazioni in un file di testo dedicato nella cartella del progetto

Il file si chiama `visualspec.layout` e si trova nella cartella del progetto, la stessa che gli dà il nome:
- in un repository git, la cartella del repository: risalendo dalla cartella aperta, la prima che contiene `.git`
  (una cartella, o un file in un worktree);
- senza repository, la cartella aperta; ma se la cartella aperta è quella che un formato prevede per i suoi
  documenti (`spec/` per il formato architecture-centric, `openspec/` per OpenSpec), la cartella che la contiene.

Se i documenti stanno in una cartella con un altro nome, l'utente apre quella: in un repository i file stanno
comunque nella cartella del repository, e `visualspec.settings` ricorda la cartella dei documenti, così le volte
successive basta aprire il progetto (ADR-012 D4); senza repository stanno nella cartella aperta, perché non c'è modo
di sapere dove sia il progetto.

Se il file non esiste, viene creato al primo salvataggio del layout.

Così il progetto ha un solo file di layout, da qualunque sua cartella lo si apra: dalla cartella del progetto, da
`spec/` o da `openspec/` (Requisito 8). Le chiavi del file non cambiano, perché gli identificatori delle viste e gli
elementi sono relativi alla cartella del formato (ADR-012 D5), non alla cartella aperta. I progetti di un monorepo
condividono quindi un solo file di layout e un solo `visualspec.settings`: devono usare lo stesso formato, e le
viste con lo stesso identificatore (`all`, `dir:requirements`) hanno un solo layout.

È l'unico file, con `visualspec.settings` (ADR-012 D4), che l'applicazione legge e scrive fuori dalla cartella
aperta: nella cartella del progetto non legge nient'altro e non scende nelle sue cartelle. Un collegamento simbolico
con quel nome vale solo se punta dentro la cartella aperta, come per i documenti (ADR-002 D3), perché l'applicazione
scrive attraverso di esso. Un file con lo stesso nome rimasto nella cartella aperta o in quella che un formato prevede
per i suoi documenti non si legge: un avviso dice dove si cerca. Non lo ha il file a cui punta un collegamento in
uso.

### D2. Ogni annotazione occupa una riga e descrive un solo elemento di una vista

Ogni riga ha la forma `%% <vista> <tipo> <chiave> <json>`, oppure `%% <vista> view <json>` per le impostazioni della
vista:
- `<vista>` è l'identificatore della vista (model.md, sezione 5): `requirements` per la vista dei requisiti,
  l'identificatore del requisito principale (es. `Req-1`) per la vista di un file di requisito, l'identificatore
  dell'ADR (es. `ADR-001`) per la vista di un ADR, `decisions` per la vista di tutti gli ADR, l'identificatore del
  piano (es. `PLAN-1`) per la vista di un piano, `plans` per la vista di tutti i piani, `all` per la vista
  d'insieme;
- `<tipo>` è `node` per un nodo, `edge` per un collegamento oppure `view` per la vista stessa, che non ha chiave;
- `<chiave>` è l'identificatore completo dell'elemento ([format-archcentric.md](../format-archcentric.md), sezione 5) per un nodo, oppure
  `<origine>><relazione>><destinazione>` con gli identificatori dei due nodi per un collegamento (es. `ADR-001>related>Req-5`);
- `<json>` è un oggetto JSON su una riga: `{"x":..,"y":..}` per un nodo, con la posizione del suo angolo in alto a
  sinistra; per un collegamento, tutti facoltativi:
  - il percorso (`"route"`): `"straight"`, segmenti diritti tra gli snodi, oppure `"orthogonal"`, segmenti
    orizzontali e verticali che passano per gli snodi. Senza percorso vale `"straight"`;
  - gli snodi (`"points"`), come coppie `[x,y]`;
  - i punti di ancoraggio su origine e destinazione (`"from"`, `"to"`): il lato del nodo (`"left"`, `"right"`,
    `"top"`, `"bottom"`), da solo per il centro del lato oppure seguito da uno spazio e da un numero tra 0 e 1 per la
    posizione lungo il lato, da sinistra o dall'alto (es. `"right 0.35"`). La posizione è proporzionale, quindi resta
    sullo stesso punto del lato anche se il nodo cambia dimensione, ad esempio cambiando la lingua dell'interfaccia.
    Senza ancoraggio il collegamento parte dal bordo del nodo, nella direzione dell'altro estremo.

  Per la vista, tutti facoltativi:
  - la direzione in cui la dispone il layout automatico (`"direction"`): `"down"` dall'alto in basso, `"right"` da
    sinistra a destra, `"up"` dal basso verso l'alto (ADR-007 D1). C'è solo se l'utente ha scelto una direzione
    diversa da quella predefinita della vista;
  - l'inquadratura con cui l'utente ha lasciato la vista (Requisito 5): lo zoom (`"zoom"`, 1 per la dimensione reale)
    e il punto del diagramma nell'angolo in alto a sinistra della tela (`"origin"`, come coppia `[x,y]`). Si salva
    quando l'utente sposta o ingrandisce la vista, e non la fissa (ADR-007 D2). Si usa l'angolo in alto a sinistra,
    e non il centro, perché il pannello di dettaglio si apre a destra e restringe la tela: la parte che l'utente
    guardava resta al suo posto.

  La riga c'è solo se ha almeno una di queste impostazioni.

Esempio:

```
%% visualspec:layout v1
%% ADR-001 view {"direction":"up","zoom":0.8,"origin":[-40,-60]}
%% ADR-001 node ADR-001/D1 {"x":0,"y":0}
%% ADR-001 node Req-5 {"x":400,"y":0}
%% all node ADR-001 {"x":320,"y":40}
%% all node Req-1 {"x":0,"y":0}
%% all edge ADR-001>related>Req-5 {"route":"orthogonal","points":[[200,60]],"from":"left 0.25","to":"right"}
%% requirements node Req-1 {"x":0,"y":0}
```

La prima riga indica la versione del formato. Le righe che non iniziano con `%%` vengono ignorate.
Se la stessa vista ha più righe per lo stesso nodo, per lo stesso collegamento o per la vista stessa vale la prima, e le altre vengono
segnalate come avviso (Requisito 14).
Una riga per elemento, invece di una riga per vista come in archyne, fa sì che lo spostamento di un nodo cambi una
sola riga, riducendo differenze e conflitti nel controllo di versione.

### D3. Il file è scritto in modo deterministico

Le righe sono ordinate per vista; in ogni vista viene prima la riga della vista, poi i nodi e poi i collegamenti, in
ordine di chiave. Viste e chiavi si confrontano con i numeri come numeri (`Req-2` prima di `Req-10`) e senza
distinguere maiuscole e minuscole; le coordinate sono arrotondate a numeri interi e la posizione degli ancoraggi a due
decimali, lo zoom a due decimali. Le impostazioni della vista sono scritte nell'ordine `direction`, `zoom`,
`origin`. Così salvare lo stesso layout produce sempre lo stesso file. Le
righe che l'applicazione non interpreta (D4) e quelle che non iniziano con `%%` restano in fondo al file, nell'ordine
in cui erano; le righe ripetute (D2) si tolgono. Il salvataggio avviene dopo ogni modifica del layout, raggruppando le
modifiche ravvicinate: poco dopo l'ultima modifica di nodi e collegamenti, e dopo un secondo e mezzo senza gesti per
l'inquadratura, perché chi sposta e ingrandisce la vista fa molti gesti di fila. Le modifiche in attesa si salvano
comunque quando si passa a un'altra vista.

### D4. Le annotazioni di elementi che non esistono più vengono conservate

Come richiesto dal Requisito 5.1, le righe che si riferiscono a elementi assenti restano nel file finché l'utente non
le elimina con il comando dedicato. Una riga è **orfana** se la sua vista non esiste più (anche la riga della vista), oppure se il suo nodo o il
suo collegamento non compaiono nella vista con tutti gli elementi e le relazioni (citazioni, nodi esterni e relazioni
in ingresso mostrati, nessun filtro; nella vista d'insieme requisiti, ADR e piani). Il comando elimina le righe
orfane di tutte le viste. Le righe non interpretabili vengono conservate e segnalate come avviso
(Requisito 14).

## Conseguenze

- I documenti dei requisiti e gli ADR non vengono mai modificati dall'applicazione.
- Il layout è versionabile e condivisibile insieme ai documenti; i conflitti di merge sono limitati alle singole
  righe degli elementi spostati da entrambe le parti.
- Anche l'inquadratura delle viste è nel file, quindi è condivisa con chi apre il progetto, e spostare o ingrandire
  una vista cambia la riga di quella vista.
- Rinumerare un requisito, un ADR o una decisione ne cambia l'identificatore, quindi il nodo perde la posizione
  salvata e viene riposizionato automaticamente. La vecchia riga resta nel file finché non viene eliminata.
- L'applicazione deve poter scrivere nella cartella del progetto: questo vincola la scelta della tecnologia
  (un'interfaccia web che giri in locale deve avere accesso in scrittura al file system).
- L'aggiornamento automatico (Requisito 13) deve ignorare le modifiche a `visualspec.layout` fatte dall'applicazione
  stessa.
