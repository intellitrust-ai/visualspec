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

Il file si chiama `visualspec.layout` e si trova nella cartella delle specifiche ([format.md](../format.md),
sezione 1; Requisito 8.1). Se il file non esiste, viene creato al primo salvataggio del layout.

### D2. Ogni annotazione occupa una riga e descrive un solo elemento di una vista

Ogni riga ha la forma `%% <vista> <tipo> <chiave> <json>`:
- `<vista>` è l'identificatore della vista (model.md, sezione 5): `requirements` per la vista dei requisiti,
  l'identificatore del requisito principale (es. `Req-1`) per la vista di un file di requisito, l'identificatore
  dell'ADR (es. `ADR-001`) per la vista di un ADR, l'identificatore del piano (es. `PLAN-1`) per la vista di un
  piano, `all` per la vista d'insieme;
- `<tipo>` è `node` per un nodo oppure `edge` per un collegamento;
- `<chiave>` è l'identificatore completo dell'elemento ([format.md](../format.md), sezione 5) per un nodo, oppure
  `<origine>><relazione>><destinazione>` con gli identificatori dei due nodi per un collegamento (es. `ADR-001>correlato>Req-5`);
- `<json>` è un oggetto JSON su una riga: `{"x":..,"y":..}` per un nodo; per un collegamento il percorso
  (`"route"`, es. `"straight"` o `"orthogonal"`), gli snodi (`"points"`) e i punti di ancoraggio su origine e
  destinazione (`"from"`, `"to"`).

Esempio:

```
%% visualspec:layout v1
%% all node Req-1 {"x":0,"y":0}
%% all node ADR-001 {"x":320,"y":40}
%% all edge ADR-001>correlato>Req-5 {"route":"orthogonal","points":[[200,60]],"from":"left","to":"right"}
%% ADR-001 node ADR-001/D1 {"x":0,"y":0}
%% ADR-001 node Req-5 {"x":400,"y":0}
%% requirements node Req-1 {"x":0,"y":0}
```

La prima riga indica la versione del formato. Le righe che non iniziano con `%%` vengono ignorate.
Una riga per elemento, invece di una riga per vista come in archyne, fa sì che lo spostamento di un nodo cambi una
sola riga, riducendo differenze e conflitti nel controllo di versione.

### D3. Il file è scritto in modo deterministico

Le righe sono ordinate per vista, tipo e chiave, e le coordinate sono arrotondate a numeri interi, così salvare lo
stesso layout produce sempre lo stesso file. Il salvataggio avviene dopo ogni modifica del layout, raggruppando le
modifiche ravvicinate.

### D4. Le annotazioni di elementi che non esistono più vengono conservate

Come richiesto dal Requisito 5.1, le righe che si riferiscono a elementi assenti restano nel file finché l'utente non
le elimina con il comando dedicato. Le righe non interpretabili vengono conservate e segnalate come avviso
(Requisito 14).

## Conseguenze

- I documenti dei requisiti e gli ADR non vengono mai modificati dall'applicazione.
- Il layout è versionabile e condivisibile insieme ai documenti; i conflitti di merge sono limitati alle singole
  righe degli elementi spostati da entrambe le parti.
- Rinumerare un requisito, un ADR o una decisione ne cambia l'identificatore, quindi il nodo perde la posizione
  salvata e viene riposizionato automaticamente. La vecchia riga resta nel file finché non viene eliminata.
- L'applicazione deve poter scrivere nella cartella del progetto: questo vincola la scelta della tecnologia
  (un'interfaccia web che giri in locale deve avere accesso in scrittura al file system).
- L'aggiornamento automatico (Requisito 13) deve ignorare le modifiche a `visualspec.layout` fatte dall'applicazione
  stessa.
