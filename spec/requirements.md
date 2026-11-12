# Requirements

Questo documento deriva dalla [proposal](./proposal.md), che ne descrive gli obiettivi.
Il formato dei documenti letti dall'applicazione è definito in [format.md](./format.md); qui è descritto il
comportamento dell'applicazione. Questo documento rispetta quel formato e può quindi essere usato come caso di prova.

---

## Requisito 1 - L'applicazione è in grado di leggere e visualizzare graficamente un documento dei requisiti
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione deve essere in grado di leggere e individuare la struttura di un documento dei requisiti scritto in
linguaggio naturale (come esemplificato nella proposal) e deve essere in grado di visualizzare graficamente
i diversi requisiti utilizzando rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.
I requisiti possono essere scritti in un unico documento o in un file per requisito. Il formato riconosciuto è quello
definito in [format.md](./format.md), sezioni 1, 2 e 3.

---

## Requisito 1.1 - L'applicazione riconosce la struttura dei documenti dei requisiti
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione individua i requisiti secondo [format.md](./format.md), sezioni 3.1, 3.2 e 3.6.
- Nel file unico `requirements.md`, il preambolo viene mostrato come descrizione del documento e non genera nodi, e
  una sezione di livello 2 il cui titolo non è un titolo di requisito viene ignorata nel grafo e segnalata come
  avviso (Requisito 14).
- Nella cartella `requirements/` ogni file contiene un requisito e i suoi figli. Vengono segnalati come avviso: un
  file di requisito senza titolo di livello 1; un numero nel titolo di livello 1 diverso da quello nel nome del file
  (vale il numero del nome del file); un ulteriore titolo di livello 1 nel file (trattato come titolo di livello 2);
  un titolo di livello 2 che non è un titolo di requisito (ignorato nel grafo); un figlio il cui numero non inizia
  con quello del requisito principale del file (viene letto comunque, con la gerarchia ricavata dal suo numero).

---

## Requisito 1.2 - L'applicazione mostra gli attributi dei requisiti
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione legge il blocco di attributi di ogni requisito ([format.md](./format.md), sezioni 2.2 e 3.3).
- Priorità e stato vengono riconosciuti ignorando emoji e formattazione, ma sono mostrati così come sono scritti.
- Un valore non riconosciuto per priorità o stato viene mostrato così com'è e segnalato come avviso.
- Gli attributi con altri nomi vengono conservati e mostrati nel dettaglio del requisito.

---

## Requisito 1.3 - L'applicazione usa l'identificatore e la gerarchia dei requisiti
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione usa l'identificatore `Req-N` ([format.md](./format.md), sezione 3.4) per i riferimenti
(Requisito 9) e per ricordare il layout (Requisito 5.1), e ricava dalla numerazione la gerarchia dei requisiti
(Requisito 3.2).
Due requisiti con lo stesso numero, nello stesso file o in file diversi, vengono segnalati come avviso; nel grafo
viene mostrato solo il primo, cercando prima in `requirements.md` e poi nei file di `requirements/` in ordine di
nome.

---

## Requisito 2 - L'applicazione è in grado di leggere e visualizzare graficamente uno o più documenti ADR
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione deve essere in grado di leggere e individuare la struttura di uno o più documenti ADR scritti in
linguaggio naturale (come esemplificato nella proposal) e deve essere in grado di visualizzare graficamente
i diversi ADR utilizzando rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.
Gli ADR possono essere scritti in un file per ADR o tutti in un unico documento. Se un ADR contiene più decisioni verrà usata una rappresentazione grafica per ogni decisione
(vedi Requisiti 3.1 e 4). Il formato riconosciuto è quello definito in [format.md](./format.md), sezioni 2 e 4.

---

## Requisito 2.1 - L'applicazione riconosce la struttura degli ADR
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione individua titolo, identificatore e sezioni di ogni ADR secondo [format.md](./format.md),
sezioni 1, 4.1, 4.3 e 4.5. I file delle cartelle `decisions/` e `adr/` il cui nome non inizia con un numero di ADR non
sono ADR e non producono avvisi: sono trattati come altri documenti markdown (Requisito 4.3). Vengono segnalati come
avviso (Requisito 14):
- un file di ADR senza titolo di livello 1;
- un numero nel titolo diverso da quello nel nome del file (vale il numero del nome del file);
- un ulteriore titolo di livello 1 in un file di ADR, che viene trattato come titolo di livello 2;
- in `decisions.md`, un titolo di livello 2 che non è il titolo di un ADR con il suo numero, che viene ignorato nel
  grafo;
- due ADR con lo stesso numero, nella stessa forma o in forme diverse: nel grafo viene mostrato solo il primo,
  cercando prima in `decisions.md`, poi nella cartella `decisions/` e poi in `adr/`, in ordine di nome.

Le sezioni con altri nomi vengono conservate e mostrate nel dettaglio dell'ADR.

---

## Requisito 2.2 - L'applicazione riconosce le decisioni di un ADR nei formati previsti
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione individua le decisioni di ogni ADR e i loro identificatori, addendum compresi, in tutti i formati
di [format.md](./format.md), sezioni 4.4 e 4.5. Identificatori di decisione duplicati vengono segnalati come avviso; viene
mostrata solo la prima decisione con quell'identificatore. Un elenco numerato della sezione delle decisioni che non
riprende la numerazione dell'elenco precedente viene segnalato come avviso, e le sue voci non sono decisioni. Un ADR senza decisioni riconoscibili viene mostrato senza
decisioni, senza avvisi.

---

## Requisito 2.3 - L'applicazione mostra gli attributi degli ADR
- **Priorità:** media
- **Stato:** 🟡 proposto

L'applicazione legge il blocco di attributi di ogni ADR ([format.md](./format.md), sezione 4.2) con le stesse regole
del Requisito 1.2 per lo stato e per gli attributi con altri nomi.

---

## Requisito 3 - Una vista d'insieme visualizza i requisiti e i documenti ADR
- **Priorità:** alta
- **Stato:** 🟢 implementato

Requisiti e ADR possono stare nella stessa vista grafica (vista d'insieme), con link fra i due tipi di documento.
Tre opzioni indipendenti scelgono cosa contiene: tutti i requisiti, tutti gli ADR, tutti i piani (Requisito 17), in
qualunque combinazione.
I singoli requisiti, ciascun ADR e ciascun piano sono visualizzati come nodi; le decisioni non sono nodi di questa
vista.
Ci sono dei link fra i nodi quando un requisito è correlato a un ADR o viceversa, secondo i riferimenti definiti nel
Requisito 9. I riferimenti che partono da una decisione o arrivano a una decisione sono collegati al nodo del suo
ADR. Più relazioni dello stesso tipo tra gli stessi due nodi sono mostrate come un solo collegamento, con il loro
numero.

---

## Requisito 3.1 - I nodi mostrano identificatore, titolo e attributi principali
- **Priorità:** alta
- **Stato:** 🟢 implementato

La notazione è propria dell'applicazione: la proposal cita i diagrammi dei requisiti SysML come ispirazione, ma la
notazione SysML non è adottata, perché mette in secondo piano gli identificatori e non distingue a colpo d'occhio i
tipi di relazione. Una vista in notazione SysML potrà essere aggiunta in futuro come vista alternativa.
- ogni nodo mostra in testa il suo identificatore, che è il modo in cui requisiti e decisioni vengono citati;
- il nodo di un requisito mostra identificatore, titolo, priorità e stato. Priorità e stato sono resi anche in modo
  visivo (es. colore o badge), e i requisiti rifiutati o deprecati sono distinguibili a colpo d'occhio;
- il nodo di un ADR mostra identificatore, titolo, stato e numero di decisioni;
- il nodo di una decisione mostra identificatore e titolo, o l'inizio del testo se non ha titolo.

---

## Requisito 3.2 - La gerarchia dei requisiti è visibile
- **Priorità:** media
- **Stato:** 🟢 implementato

Nelle viste dei requisiti (Requisito 4.2) e nella vista d'insieme, la relazione padre-figlio tra
requisiti (Requisito 1.3) è mostrata come collegamento di contenimento, con uno stile distinto da quello dei
riferimenti.

---

## Requisito 4 - Ogni documento del progetto ha una vista dedicata, scelta da un elenco dei file
- **Priorità:** alta
- **Stato:** 🟡 proposto

Un progetto può avere molti ADR, anche lunghi: per questo la navigazione è organizzata per file.
- Una volta scelta la cartella, a sinistra c'è sempre l'elenco dei file del progetto riconosciuti, organizzato per
  cartelle come nel progetto: i documenti dei requisiti, gli ADR, i piani, gli altri documenti markdown e i file di
  diagramma ([format.md](./format.md), sezione 1).
- In cima all'elenco, separate dai file, ci sono le viste che riuniscono gli elementi di tutti i file, in
  quest'ordine: la vista d'insieme (Requisito 3), la vista dei requisiti (Requisito 4.2), la vista delle decisioni
  (Requisito 4.1) e la vista dei piani (Requisito 4.4). Ciascuna compare solo se il progetto ha elementi di quel tipo.
- Ogni voce ha un'icona della sua categoria: la stessa icona contrassegna la vista che riunisce una categoria e i
  file che l'applicazione ha riconosciuto di quella categoria (requisiti, ADR, piani), così si vede come è stato
  classificato ogni file. Gli altri documenti markdown e i file di diagramma hanno un'icona propria.
- Per ogni file di ADR, di requisito e di piano l'elenco mostra numero, titolo e stato. Sotto `decisions.md` l'elenco mostra i
  suoi ADR, ciascuno selezionabile come un file di ADR. I file con avvisi (Requisito 14) sono segnalati. L'elenco si
  può filtrare per testo.
- Selezionando una voce si apre la sua vista. I requisiti, gli ADR e i piani, in qualunque forma siano scritti, hanno
  due viste, tra cui l'utente passa con un selettore **Grafo / Documento**: si apre per prima la vista grafica (Requisiti
  4.1 e 4.2), e la vista documento (Requisito 4.3) è a un clic. Per un file di requisito la vista grafica è quella del
  requisito e dei suoi figli (Requisito 4.2); per un ADR di `decisions.md` la vista documento mostra `decisions.md`
  nel punto in cui inizia l'ADR. Gli altri documenti markdown hanno solo la vista documento; i file di diagramma si
  aprono nell'editor dei diagrammi (Requisito 15).
- La vista grafica di un documento mostra i suoi elementi e, come **nodi esterni** di aspetto attenuato (es. grigio), gli
  elementi di altri documenti in relazione con essi, sia in uscita sia in ingresso. Un ADR esterno è un unico nodo:
  i riferimenti a una sua decisione sono collegati al suo nodo, con l'identificatore della decisione come etichetta.
  Allo stesso modo, le relazioni nate da un unico riferimento `Req-N.*` (Requisito 9.2) verso requisiti esterni sono
  mostrate come un solo collegamento verso il nodo di `Req-N`, con il numero dei discendenti come etichetta
  (es. "+ 4 figli").
- Selezionando un nodo esterno si apre la vista grafica del suo documento, centrata sull'elemento.
- È sempre possibile tornare alla vista precedente.

---

## Requisito 4.1 - La vista di un ADR mostra le sue decisioni
- **Priorità:** alta
- **Stato:** 🟢 implementato

La vista di un ADR mostra il nodo dell'ADR e un nodo per ogni sua decisione, legata all'ADR da un collegamento di
contenimento. I riferimenti tra decisioni dello stesso ADR sono collegamenti tra i loro nodi. I nodi esterni sono i
requisiti e gli altri ADR in relazione con l'ADR o con le sue decisioni (Requisito 4).

La vista delle decisioni riunisce allo stesso modo tutti gli ADR del progetto, in qualunque forma siano scritti,
ciascuno con le sue decisioni. I nodi esterni sono i requisiti e i piani in relazione con gli ADR o con le loro
decisioni.

---

## Requisito 4.2 - Le viste dei requisiti mostrano i requisiti e la loro gerarchia
- **Priorità:** alta
- **Stato:** 🟢 implementato

La vista dei requisiti mostra un nodo per ogni requisito del progetto, in qualunque forma sia scritto, con la
gerarchia (Requisito 3.2). I nodi esterni sono gli ADR in relazione con i requisiti, in particolare quelli che li
citano (Requisito 4).

La vista di un file di requisito (cartella `requirements/`) mostra il requisito principale del file e i suoi figli,
legati dalla gerarchia, come la vista di un ADR mostra le sue decisioni (Requisito 4.1). I nodi esterni sono gli
altri requisiti e gli ADR in relazione con i requisiti del file.

---

## Requisito 4.3 - La vista documento mostra un file markdown con i suoi diagrammi
- **Priorità:** alta
- **Stato:** 🟡 proposto

La vista documento mostra il file markdown reso come testo formattato, nell'ordine del file.
- I diagrammi ([format.md](./format.md), sezione 2.1) sono disegnati al loro posto. Ciascuno ha un comando per
  modificarlo nell'editor dei diagrammi (Requisito 15).
- I riferimenti riconosciuti (Requisito 9.1), sia link sia identificatori nel testo, portano all'elemento citato.
- Nei documenti dei requisiti e degli ADR, da un elemento della vista documento si passa allo stesso elemento nella
  vista grafica, e viceversa.

---

## Requisito 4.4 - La vista di un piano mostra ciò che il piano realizza
- **Priorità:** media
- **Stato:** 🟢 implementato

La vista di un piano (Requisito 17) mostra il nodo del piano e, come nodi esterni, i requisiti, gli ADR e gli altri
piani in relazione con esso: in particolare quelli che il piano realizza. Come per gli ADR esterni (Requisito 4), i
riferimenti a una decisione sono collegati al nodo del suo ADR, con l'identificatore della decisione come etichetta,
e un riferimento `Req-N.*` appare come un solo nodo `Req-N` con il numero dei discendenti (Requisito 4).

La vista dei piani riunisce allo stesso modo tutti i piani del progetto, con i requisiti e gli ADR in relazione con
essi come nodi esterni.

Nelle viste dei requisiti e degli ADR, i piani che li realizzano compaiono come nodi esterni, perché la relazione
`Realizza` è in ingresso: così da un requisito o da un ADR si vede quale piano lo realizza.

---

## Requisito 5 - Il posizionamento dei nodi nella vista grafica è deciso dall'utente
- **Priorità:** alta
- **Stato:** ✅ accettato

Il posizionamento dei nodi nella vista grafica all'inizio è automatico, ma l'utente può spostare i nodi a piacere e il
sistema deve ricordare le posizioni dei nodi decise dall'utente nella vista grafica tra un run e l'altro.
Allo stesso modo occorre ricordare il formato e gli snodi delle frecce che collegano i nodi così come il loro
punto di ancoraggio.
Il layout è ricordato separatamente per ogni vista: la vista d'insieme e la vista di ogni documento.

---

## Requisito 5.1 - Il layout salvato resiste all'evoluzione dei documenti
- **Priorità:** alta
- **Stato:** 🟡 proposto

- Il layout è associato agli identificatori degli elementi ([format.md](./format.md), sezione 5), non ai titoli: cambiare il
  titolo o il testo di un elemento non ne cambia la posizione.
- Gli elementi nuovi vengono posizionati automaticamente senza spostare quelli già posizionati dall'utente.
- I dati di layout degli elementi che non esistono più vengono conservati, così un elemento rimosso temporaneamente
  ritrova la sua posizione. L'utente può eliminarli con un comando esplicito.
- L'utente può ripristinare il posizionamento automatico di una vista.

---

## Requisito 6 - L'applicazione è standalone, non richiede autenticazione
- **Priorità:** alta
- **Stato:** ✅ accettato

Il sistema non ha autenticazione, è un tool che gira localmente e legge dal disco del computer dell'utente.
Non richiede credenziali, non ha login, non ha account.
Ciò che ha senso e può essere locale è locale, ma l'applicazione può usare anche servizi e risorse esterne o in
cloud.
L'interfaccia è un'interfaccia web, come indicato dalla proposal.

---

## Requisito 7 - L'applicazione supporta un progetto alla volta
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione deve essere in grado di gestire un solo progetto alla volta, garantendo che tutte le operazioni
siano eseguite nel contesto del progetto corrente.
L'utente può chiudere il progetto corrente e aprirne un altro.

---

## Requisito 8 - Il progetto corrisponde a una cartella
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione alla partenza chiede all'utente di selezionare una cartella, che diventa il progetto corrente.

---

## Requisito 8.1 - L'applicazione trova i documenti nella cartella del progetto
- **Priorità:** alta
- **Stato:** 🟡 proposto

Nella cartella delle specifiche del progetto l'applicazione cerca i requisiti, gli ADR, i piani, gli altri documenti
markdown e i file di diagramma, in tutte le forme e le posizioni definite in [format.md](./format.md), sezione 1. Se non trova
requisiti o non trova ADR in nessuna delle forme previste, lo segnala e mostra comunque gli elementi trovati.
L'assenza di piani non è segnalata. L'assenza di altri documenti e di file di diagramma
non è segnalata.

---

## Requisito 9 - I riferimenti incrociati tra requisiti, ADR, decisioni e piani sono riconosciuti
- **Priorità:** alta
- **Stato:** 🟡 proposto

La proposal chiede di mostrare in modo chiaro i rimandi tra requisiti e ADR, con link e riferimenti incrociati.
L'applicazione riconosce i riferimenti in tutti i documenti (requisiti, ADR e piani) e li mostra come collegamenti
tra i nodi. Sono ammessi riferimenti tra qualunque coppia di elementi, in entrambe le direzioni.

---

## Requisito 9.1 - L'applicazione riconosce i riferimenti nelle forme previste
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione riconosce i riferimenti scritti come link markdown e come identificatori nel testo, secondo
[format.md](./format.md), sezioni 6.1 e 6.2, ignorando quelli dentro il codice (sezione 2.1).

---

## Requisito 9.2 - L'applicazione distingue i tipi di relazione
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione ricava il tipo di ogni relazione dagli attributi di relazione ([format.md](./format.md), sezione 6.3);
i riferimenti nel testo sono citazioni senza tipo.
- Il collegamento mostra il tipo della relazione con un'etichetta e uno stile diversi per ogni tipo.
- Un ADR sostituito da un altro (`Sostituisce`) è mostrato come superato.
- Se tra due elementi esistono sia una relazione tipizzata sia una citazione, viene mostrata solo la relazione
  tipizzata.
- Un riferimento `Req-N.*` in un attributo di relazione (format.md, sezione 6.3) produce una relazione verso il
  requisito `Req-N` e una verso ciascuno dei suoi discendenti esistenti: ognuno di essi, nella propria vista, mostra
  la relazione in ingresso.

---

## Requisito 9.3 - I riferimenti non risolti sono segnalati
- **Priorità:** media
- **Stato:** 🟡 proposto

Un riferimento a un elemento che non esiste (requisito, ADR o decisione) non genera un collegamento verso un nodo
inesistente: viene segnalato come avviso (Requisito 14) e mostrato come tale nel dettaglio dell'elemento che lo
contiene.

---

## Requisito 10 - L'utente può consultare il contenuto di un elemento e navigare tra gli elementi collegati
- **Priorità:** alta
- **Stato:** 🟡 proposto

La proposal indica come problema la difficoltà di leggere documenti lunghi e di navigare tra gli elementi.
- Selezionando un nodo si apre un pannello di dettaglio con il testo completo dell'elemento reso in markdown,
  i suoi attributi e l'elenco delle relazioni in ingresso e in uscita, con il loro tipo.
- Ogni relazione nel pannello porta all'elemento collegato, centrandolo nella vista.
- Selezionando un nodo vengono evidenziati i nodi collegati direttamente.
- Dal pannello si può aprire la vista del documento che contiene l'elemento (Requisito 4).

---

## Requisito 11 - L'utente può cercare e filtrare gli elementi
- **Priorità:** media
- **Stato:** 🟡 proposto

- Ricerca testuale su identificatore, titolo e testo di requisiti, ADR, decisioni e piani di tutto il progetto, con
  evidenziazione dei risultati nella vista e, nell'elenco dei file, dei documenti che ne contengono.
- Filtri per tipo di elemento (requisito, decisione, piano), priorità, stato e tipo di relazione, e per mostrare o
  nascondere i nodi esterni e le relazioni in ingresso. Gli elementi esclusi dal filtro vengono nascosti o
  attenuati, senza modificare il layout salvato.
  - Nel filtro per tipo, "decisione" comprende gli ADR e le loro decisioni.
  - I filtri per priorità e per stato offrono, oltre ai valori riconosciuti, il valore **non indicato**, per gli
    elementi senza l'attributo o con un valore non riconosciuto (Requisito 1.2). È scelto per impostazione
    predefinita, così un filtro non esclude un elemento solo perché non se ne conosce il valore.
  - Il filtro per priorità vale solo per i requisiti, che sono i soli ad avere una priorità; il filtro per stato
    vale per requisiti, ADR e piani, e una decisione segue lo stato del suo ADR.
- Le citazioni (relazioni senza tipo, Requisito 9.2) sono nascoste per impostazione predefinita nelle viste
  grafiche, perché sono molte e affollano la vista; un'opzione le mostra. Quando sono nascoste, sono nascosti anche i
  nodi esterni collegati solo da citazioni. Nel pannello di dettaglio (Requisito 10) le citazioni di un elemento sono
  sempre elencate.

---

## Requisito 12 - L'applicazione non modifica i requisiti e gli ADR
- **Priorità:** alta
- **Stato:** 🟡 proposto

Per i requisiti e gli ADR l'applicazione è uno strumento di consultazione: non modifica mai il testo del documento
dei requisiti, degli ADR e degli altri documenti markdown. Nella cartella del progetto scrive solo:
- il layout delle viste (Requisito 5, ADR-001);
- i diagrammi, quando l'utente li crea o li modifica (Requisito 15): i file di diagramma e il contenuto dei blocchi
  di diagramma dei documenti markdown. Il resto del documento che contiene un blocco resta identico.

---

## Requisito 13 - La vista si aggiorna quando i documenti cambiano
- **Priorità:** media
- **Stato:** 🟡 proposto

I documenti vengono modificati mentre l'applicazione è aperta. Quando un documento del progetto viene creato,
modificato o eliminato sul disco, l'applicazione rilegge i documenti e aggiorna le viste senza perdere il layout
(Requisito 5.1), la vista corrente e l'elemento selezionato, se esiste ancora.
Lo stesso vale per i diagrammi (Requisito 15): se l'utente ha modifiche non ancora salvate quando il diagramma
aperto cambia sul disco, l'applicazione lo avvisa e gli fa scegliere quale versione tenere. Per un blocco di
diagramma conta il blocco: modifiche ad altre parti del documento non creano conflitto, ma se il blocco è cambiato
o non si ritrova più nel documento la modifica non viene salvata e l'utente viene avvisato.

---

## Requisito 14 - I documenti non conformi non bloccano l'applicazione
- **Priorità:** alta
- **Stato:** 🟡 proposto

La lettura dei documenti è tollerante: le parti non conformi al formato vengono ignorate o interpretate nel modo più
ragionevole, e non impediscono di visualizzare il resto.
Ogni anomalia (sezione non riconosciuta, identificatore duplicato, riferimento non risolto, sezione mancante, ecc.)
è riportata in un elenco di avvisi con il file e la riga di origine. Dall'avviso si arriva all'elemento coinvolto.

---

## Requisito 15 - L'utente può visualizzare e modificare i diagrammi
- **Priorità:** media
- **Stato:** 🟡 proposto

I diagrammi del progetto sono diagrammi in sintassi Mermaid, ad esempio UML o SysML: i file di diagramma
(`.mermaid`) e i blocchi di diagramma dentro qualunque documento markdown ([format.md](./format.md), sezioni 1 e
2.1). Il modello del progetto è fatto di diagrammi: nasce come modello di analisi dei requisiti ed evolve nel modello
di design, e può essere un documento markdown con testo e diagrammi (es. `model.md`) oppure un insieme di file di
diagramma.
- Un file di diagramma si apre dall'elenco dei file (Requisito 4); un blocco di diagramma si apre dalla vista
  documento (Requisito 4.3). In entrambi i casi l'applicazione lo apre in un editor in cui l'utente lo modifica sia
  graficamente sia come testo, e le modifiche vengono salvate dove il diagramma si trova.
- Dall'elenco dei file l'utente può creare un nuovo file di diagramma.

Il collegamento tra gli elementi dei diagrammi e i requisiti o gli ADR è fuori dall'ambito di questo requisito.

---

## Requisito 16 - L'applicazione gestisce documenti di grandi dimensioni
- **Priorità:** media
- **Stato:** 🟡 proposto

La proposal indica che i documenti sono di solito molto lunghi. L'applicazione deve restare fluida (caricamento,
spostamento dei nodi, zoom e navigazione) con almeno 300 requisiti e 50 ADR.

---

## Requisito 17 - L'applicazione legge i piani
- **Priorità:** media
- **Stato:** 🟡 proposto

Il processo descritto dalla proposal prevede, dopo l'analisi e il design, un piano di implementazione, e un piano per
ogni cambiamento successivo. L'applicazione legge i piani della cartella `plans/` secondo
[format.md](./format.md), sezione 7, e li mostra come elementi, con le relazioni della loro intestazione (in
particolare `Realizza`) e le citazioni del loro testo.

I file della cartella `plans/` il cui nome non inizia con un numero di piano non sono piani e non producono avvisi:
sono trattati come altri documenti markdown (Requisito 4.3). Vengono segnalati come avviso (Requisito 14):
- un file di piano senza titolo di livello 1;
- un numero nel titolo diverso da quello nel nome del file (vale il numero del nome del file);
- due piani con lo stesso numero (nel grafo viene mostrato solo il primo, in ordine di nome del file).

Gli attributi vengono mostrati come per gli ADR (Requisito 2.3); stato e data vengono riconosciuti, gli altri
attributi, come `Branch`, vengono mostrati così come sono scritti.

---

## Requisito 18 - L'interfaccia è in italiano e in inglese
- **Priorità:** media
- **Stato:** 🟡 proposto

I documenti di un progetto possono essere scritti in italiano o in inglese ([format.md](./format.md) riconosce
entrambe le forme), e chi li consulta non parla necessariamente la stessa lingua di chi li ha scritti. Per questo
l'interfaccia è disponibile in italiano e in inglese.
- Un selettore sempre visibile passa da una lingua all'altra senza ricaricare la pagina e senza lasciare la vista
  aperta.
- Alla prima apertura la lingua è quella preferita dal browser, se è l'italiano o l'inglese, altrimenti l'inglese.
  La scelta dell'utente è ricordata dal browser per le aperture successive.
- La lingua vale per tutti i testi dell'applicazione: comandi, nomi delle viste, etichette dei nodi e dei
  collegamenti (valori di stato e di priorità, tipi di relazione noti, numero di decisioni e di figli) e avvisi
  (Requisito 14). I nomi dei valori e dei tipi di relazione sono quelli di [format.md](./format.md), sezioni 2.4 e
  6.3, nella lingua scelta.
- Il contenuto dei documenti non si traduce: identificatori, titoli, testo e attributi non riconosciuti sono mostrati
  così come sono scritti.
