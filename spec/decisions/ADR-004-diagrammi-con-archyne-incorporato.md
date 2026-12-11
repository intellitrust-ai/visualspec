# ADR 004 - I diagrammi si visualizzano e si modificano con archyne incorporato

- **Stato:** ✅ accettato
- **Data:** 2026-11-07
- **Decisore:** PO
- **Soddisfa:** [Req-15](../requirements/REQ-15-diagrammi.md)
- **Correlato:** [Req-4](../requirements/REQ-04-viste-dei-documenti.md), [Req-4.3](../requirements/REQ-04-viste-dei-documenti.md#req-4.3), [Req-12](../requirements/REQ-12-documenti-non-modificati.md), [Req-13](../requirements/REQ-13-aggiornamento-automatico.md), [ADR-3](./ADR-003-libreria-diagrammi-jointjs.md)
- **Presuppone:** [ADR-2](./ADR-002-server-locale-e-browser.md)

## Contesto

Oltre ai requisiti e agli ADR, l'applicazione mostra e fa modificare i diagrammi del progetto (Requisito 15):
diagrammi UML o SysML in sintassi Mermaid, scritti in file `.mermaid` oppure come blocchi ` ```mermaid ` dentro
qualunque documento markdown, compresi i requisiti e gli ADR. Il modello del progetto è fatto di questi diagrammi: nasce
come modello di analisi dei requisiti ed evolve nel modello di design.

[Archyne](https://github.com/archyne/archyne) (MIT) è un editor di diagrammi Mermaid, grafico e testuale, che tiene il
testo come fonte di verità e salva posizioni e snodi in commenti `%%`. Il PO lo usa già. È
un'applicazione unica (React, React Flow, uno stato globale legato al testo del documento attivo), non una libreria:
il pacchetto npm `archyne` contiene l'applicazione già compilata, e `archyne-render` la sua libreria di disegno. Ha però un modo incorporato (`?embed=1`) in cui
parla con la pagina che lo ospita con un piccolo protocollo di messaggi (`load`, `change`, `getCode`), e un modo in
cui il file è gestito da chi lo ospita.

## Opzioni considerate

**A. L'interfaccia è di VisualSpec e archyne è un componente.** VisualSpec ha la sua navigazione (l'elenco dei file
del Requisito 4), la ricerca, gli avvisi e il pannello di dettaglio. Quando l'utente apre un diagramma, l'area
centrale mostra archyne su quel file.

**B. VisualSpec diventa un'estensione di archyne.** Requisiti e ADR diventano un nuovo tipo di documento di archyne.
L'applicazione è una sola, ma va contro il principio di archyne per cui la fonte di verità è il testo Mermaid (per
noi è il markdown), e il fork si allontanerebbe molto dall'originale, rendendo difficile tenerlo allineato con l'originale.

**C. I requisiti diventano un diagramma Mermaid.** VisualSpec genera dal markdown un `requirementDiagram` SysML e lo
mostra con archyne. Archyne però non ha le viste per documento con i nodi esterni, il file di layout, gli
avvisi e il pannello di dettaglio, ed è un editor da bloccare in sola lettura. Resta possibile come esportazione.

Per la variante A sono stati valutati tre modi di incorporare archyne: un submodule con importazione diretta dei
sorgenti (lega a codice interno senza un'interfaccia stabile), un pacchetto libreria da aggiungere al fork (lavoro
in un fork da mantenere allineato), e il modo incorporato già esistente in un iframe (nessuna modifica ad archyne).

Il PO ha scelto l'opzione A il 2026-11-07.

## Decisioni

### D1. L'interfaccia è di VisualSpec; archyne è usato solo per modificare i diagrammi

Il client di VisualSpec (ADR-002) contiene la navigazione tra le viste, cioè l'elenco dei file (Requisito 4).
L'area centrale mostra archyne, con il suo canvas, il suo pannello del testo e il suo ispettore, in due casi:
- quando l'utente seleziona un file di diagramma nell'elenco;
- quando l'utente sceglie di modificare un blocco di diagramma nella vista documento (Requisito 4.3). Chiudendo
  l'editor si torna alla vista documento, nello stesso punto.

Le viste grafiche dei requisiti e degli ADR e la vista d'insieme non usano archyne (ADR-003).
Archyne mostra un diagramma per volta: le sue schede e il suo elenco dei documenti non si usano.

### D2. Archyne è incorporato in un iframe nel suo modo incorporato

- Il server serve l'applicazione compilata di archyne (D6), allo stesso indirizzo del client e con lo stesso token
  di sessione (ADR-002 D3).
- Il client la carica in un iframe con `?embed=1` e indica come unica origine ammessa la propria.
- Il client chiede con `pan=drag` che il trascinamento sullo sfondo sposti la vista, come nelle viste grafiche dei
  requisiti e degli ADR; il rettangolo di selezione diventa Maiusc + trascinamento. L'opzione c'è dalla versione
  1.8.0-alpha.1 (D6).
- Il client invia il contenuto del diagramma selezionato con `load` e riceve le modifiche dell'utente con
  `change`. Prima di passare a un altro file, il client chiede il testo corrente con `getCode` e salva le modifiche
  non ancora inviate.

Il protocollo è quello già presente in archyne (`?embed=1&origin=...`): per incorporarlo non serve modificarne il
codice; `pan=drag` cambia solo un gesto e senza di esso l'editor funziona allo stesso modo.

### D3. Il server legge e scrive i diagrammi

I diagrammi sono i file `*.mermaid` della cartella delle specifiche e delle sue sottocartelle, e i blocchi
` ```mermaid ` dei documenti markdown delle stesse cartelle ([format-archcentric.md](../format-archcentric.md), sezioni 1 e 2.1).
- Il server elenca i file, li legge e li invia al client. Un blocco è identificato dal documento e dal suo numero
  d'ordine nel documento.
- Per un nuovo diagramma il client chiede al server di creare il file, con un nome scelto dall'utente dentro le
  cartelle ammesse.
- Il client inoltra al server le modifiche ricevute da archyne con `change`, che archyne invia già raggruppate. Il
  server scrive il testo così com'è, senza interpretarlo.
- Per un blocco, il client non invia mai il documento intero: invia il documento, il numero del blocco, il testo che
  il blocco aveva quando è stato aperto e il testo nuovo. Il server rilegge il documento e sostituisce il contenuto
  del blocco solo se è ancora uguale al testo di partenza; il resto del documento, fine riga compresi, resta
  identico byte per byte. Se il blocco è cambiato o non esiste più, il server rifiuta la scrittura e il client
  avvisa l'utente (Requisito 13). Dopo ogni scrittura riuscita il nuovo testo diventa il testo di partenza.
- Quando il file cambia sul disco per mano di altri, il server lo notifica (ADR-002 D6). Se non ci sono modifiche in
  attesa di salvataggio, il client lo ricarica in archyne con `load`; altrimenti avvisa l'utente, che sceglie quale
  versione tenere (Requisito 13). Il server ignora le notifiche delle proprie scritture.

Sono le uniche parti del progetto, oltre al layout, che l'applicazione modifica (Requisito 12). Il server non
offre altre scritture: niente scritture di un documento markdown intero, niente file con estensione diversa da
`.mermaid`, niente fuori dalle cartelle ammesse (ADR-002 D3).

### D4. Il contratto con archyne è solo il protocollo e il testo del diagramma

Il resto dell'applicazione non dipende da archyne: lo conosce solo il componente che ospita l'iframe, attraverso
il protocollo di D2, mentre il server legge e scrive solo testo. Sostituire archyne con un altro editor
richiede di cambiare solo quel componente.

### D5. La vista documento disegna i diagrammi con `archyne-render`

Nella vista documento (Requisito 4.3) i blocchi di diagramma si disegnano con `archyne-render`, la libreria di disegno
di archyne (MIT), presa dalla stessa versione dell'editor (D6). Legge le posizioni e gli snodi
salvati da archyne nei commenti `%% graph:...`, quindi il diagramma appare come nell'editor. Per i tipi di diagramma
che non sa disegnare (`canRender` restituisce falso) o in caso di errore, il diagramma si disegna con Mermaid, senza
le posizioni salvate.

### D6. Archyne viene dai pacchetti del progetto originale pubblicati su npm

L'editor e `archyne-render` sono i pacchetti `archyne` e `archyne-render` del progetto originale, pubblicati su npm.
- VisualSpec usa una versione esatta, la stessa per i due pacchetti, e il `package-lock.json` ne fissa il contenuto.
  Si aggiornano insieme, cambiando la versione.
- Il progetto originale modifica e disegna anche i diagrammi SysML, come i diagrammi dei requisiti
  (`requirementDiagram`). Dalla versione 1.8.0-alpha.1 ha anche le modifiche che servono a incorporarlo in
  VisualSpec, proposte dal PO:
  - il caricamento corretto nel modo incorporato (1.6.0-alpha.1): archyne non apre un diagramma suo, ma aspetta
    quello inviato con `load`; prima del primo `load` risponde a `getCode` senza testo, e invia `change` solo per le
    modifiche dell'utente fatte dopo di esso;
  - il tema della pagina che lo ospita (1.7.0-alpha.1): senza una scelta salvata, nell'iframe archyne parte dal tema
    di sistema, che lì è il `color-scheme` di VisualSpec, e lo segue quando cambia;
  - l'opzione `pan=drag` (1.8.0-alpha.1; D2).
- Fino alla versione 1.8.0-alpha.1 queste modifiche venivano dal fork del PO
  ([`intellitrust-ai/archyne`](https://github.com/intellitrust-ai/archyne)), installato dai file allegati alle sue
  release. Se servirà di nuovo una modifica che il progetto originale non ha ancora, si potrà tornare a quel fork
  cambiando solo le dipendenze.

## Conseguenze

- L'aspetto del modello e quello delle viste dei requisiti sono diversi: sono due editor distinti, e la coerenza
  visiva non è richiesta.
- Archyne ha funzioni che usano la rete (es. il download delle icone e il pannello di intelligenza artificiale).
  Restano attive: le risorse esterne sono ammesse (ADR-002 D5).
- I pacchetti di archyne vanno inclusi nella distribuzione con la loro licenza MIT e le note sulle terze parti.
- Il collegamento tra il modello e i requisiti (es. un elemento del modello che cita `Req-3` e porta al requisito,
  e viceversa) non è deciso qui: dipende dalla notazione scelta per il modello e per i requisiti, da discutere.
- Un modello con più diagrammi (es. analisi e design, o classi e stati) è un documento markdown con più blocchi,
  come `model.md`, oppure più file di diagramma, che l'utente organizza in cartelle a piacere.
- Archyne scrive posizioni e snodi come commenti `%% graph:...` dentro il diagramma, quindi anche dentro i blocchi
  dei documenti markdown. Mermaid ignora i commenti: GitHub e le anteprime degli editor continuano a disegnare il
  diagramma.
- L'editor e `archyne-render` cambiano sempre insieme: aggiornare archyne è un cambio di versione delle dipendenze,
  da provare con i diagrammi del progetto.
- Una modifica di archyne che serve a VisualSpec si propone al progetto originale; finché non vi entra, si usa il
  fork del PO (D6).
- Il numero d'ordine di un blocco cambia se l'utente aggiunge o toglie un blocco sopra di esso mentre lo modifica:
  il controllo sul testo di partenza (D3) trasforma questo caso in un conflitto, non in una scrittura nel posto
  sbagliato.
