# ADR 004 - Il modello si visualizza e si modifica con archyne incorporato

- **Stato:** 🟡 proposto
- **Data:** 2026-11-07
- **Decisore:** PO
- **Correlato:** [Req-12](../requirements.md#req-12), [Req-13](../requirements.md#req-13), [Req-4](../requirements.md#req-4), [Req-15](../requirements.md#req-15), [ADR-3](./ADR-003-libreria-diagrammi-jointjs.md)
- **Presuppone:** [ADR-2](./ADR-002-server-locale-e-browser.md)

## Contesto

Oltre ai requisiti e agli ADR, l'applicazione mostra e fa modificare il modello del progetto (Requisito 15): uno o
più file `.mermaid` con diagrammi UML o SysML in sintassi Mermaid, che nascono come modello di analisi dei requisiti
ed evolvono nel modello di design.

[Archyne](https://github.com/archyne/archyne) (MIT) è un editor di diagrammi Mermaid, grafico e testuale, che tiene il
testo come fonte di verità e salva posizioni e snodi in commenti `%%`. Il PO lo usa già e ne mantiene un fork. È
un'applicazione unica (React, React Flow, uno stato globale legato al testo del documento attivo), non una libreria:
il pacchetto npm `archyne` contiene l'applicazione già compilata. Ha però un modo incorporato (`?embed=1`) in cui
parla con la pagina che lo ospita con un piccolo protocollo di messaggi (`load`, `change`, `getCode`), e un modo in
cui il file è gestito da chi lo ospita.

## Opzioni considerate

**A. L'interfaccia è di VisualSpec e archyne è un componente.** VisualSpec ha la sua navigazione (l'elenco dei file
del Requisito 4), la ricerca, gli avvisi e il pannello di dettaglio. Quando l'utente apre un diagramma, l'area
centrale mostra archyne su quel file.

**B. VisualSpec diventa un'estensione di archyne.** Requisiti e ADR diventano un nuovo tipo di documento di archyne.
L'applicazione è una sola, ma va contro il principio di archyne per cui la fonte di verità è il testo Mermaid (per
noi è il markdown), e il fork si allontanerebbe molto dall'originale, rendendo difficile tenerlo allineato.

**C. I requisiti diventano un diagramma Mermaid.** VisualSpec genera dal markdown un `requirementDiagram` SysML e lo
mostra con archyne. Archyne però non ha le viste per documento con i nodi esterni, il file di layout, gli
avvisi e il pannello di dettaglio, ed è un editor da bloccare in sola lettura. Resta possibile come esportazione.

Per la variante A sono stati valutati tre modi di incorporare archyne: un submodule con importazione diretta dei
sorgenti (lega a codice interno senza un'interfaccia stabile), un pacchetto libreria da aggiungere al fork (lavoro
nel fork da mantenere allineato), e il modo incorporato già esistente in un iframe (nessuna modifica al fork).

Il PO ha scelto l'opzione A il 2026-11-07.

## Decisioni

### D1. L'interfaccia è di VisualSpec; archyne è usato solo per il modello

Il client di VisualSpec (ADR-002) contiene la navigazione tra le viste, cioè l'elenco dei file (Requisito 4). I
diagrammi del modello sono voci dell'elenco, accanto al documento dei requisiti e agli ADR. Quando l'utente ne
seleziona uno, l'area centrale mostra archyne su quel file, con il suo canvas, il suo pannello del testo e il suo
ispettore. Le viste dei documenti e la vista d'insieme non usano archyne (ADR-003).
Archyne mostra un diagramma per volta: le sue schede e il suo elenco dei documenti non si usano.

### D2. Archyne è incorporato in un iframe nel suo modo incorporato

- Il server serve l'applicazione compilata di archyne, presa dal pacchetto npm `archyne` a una versione fissata,
  allo stesso indirizzo del client e con lo stesso token di sessione (ADR-002 D3).
- Il client la carica in un iframe con `?embed=1` e indica come unica origine ammessa la propria.
- Il client invia il contenuto del diagramma selezionato con `load` e riceve le modifiche dell'utente con
  `change`. Prima di passare a un altro file, il client chiede il testo corrente con `getCode` e salva le modifiche
  non ancora inviate.

Il fork non viene modificato. Se servisse una versione di archyne non pubblicata, si usa la build del fork al posto
del pacchetto npm, senza cambiare il resto.

### D3. Il server legge e scrive i file `.mermaid`

I diagrammi sono i file `*.mermaid` della cartella di `requirements.md` e delle sue sottocartelle
([format.md](../format.md), sezione 1).
- Il server li elenca, li legge e li invia al client.
- Per un nuovo diagramma il client chiede al server di creare il file, con un nome scelto dall'utente dentro le
  cartelle ammesse.
- Il client inoltra al server le modifiche ricevute da archyne con `change`, che archyne invia già raggruppate. Il
  server scrive il testo così com'è, senza interpretarlo.
- Quando il file cambia sul disco per mano di altri, il server lo notifica (ADR-002 D6). Se non ci sono modifiche in
  attesa di salvataggio, il client lo ricarica in archyne con `load`; altrimenti avvisa l'utente, che sceglie quale
  versione tenere (Requisito 13). Il server ignora le notifiche delle proprie scritture.

Sono gli unici documenti del progetto che l'applicazione modifica (Requisito 12). Il server rifiuta scritture su
file che non abbiano estensione `.mermaid` o che stiano fuori dalle cartelle ammesse (ADR-002 D3).

### D4. Il contratto con archyne è solo il protocollo e il file

Il resto dell'applicazione non dipende da archyne: lo conosce solo il componente che ospita l'iframe, attraverso
il protocollo di D2, e il server, che legge e scrive un file di testo. Sostituire archyne con un altro editor
richiede di cambiare solo quel componente.

## Conseguenze

- L'aspetto del modello e quello delle viste dei requisiti sono diversi: sono due editor distinti, e la coerenza
  visiva non è richiesta.
- Archyne ha funzioni che usano la rete (es. il download delle icone e il pannello di intelligenza artificiale).
  Restano attive: le risorse esterne sono ammesse (ADR-002 D5).
- Il pacchetto `archyne` va incluso nella distribuzione con la sua licenza MIT e le sue note sulle terze parti.
- Il collegamento tra il modello e i requisiti (es. un elemento del modello che cita `Req-3` e porta al requisito,
  e viceversa) non è deciso qui: dipende dalla notazione scelta per il modello e per i requisiti, da discutere.
- Un file Mermaid contiene un solo diagramma: un modello con più diagrammi (es. analisi e design, o classi e
  stati) è formato da più file, che l'utente organizza in cartelle a piacere.
