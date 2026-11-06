# Proposal

## Contesto

Nell'ambito dello sviluppo del software, uno dei processi che si seguono prevede:
- la definizione dei requisiti -> requirements.md
- la costruzione di un modello concettuale (analisi) -> model.md
- una serie di decisioni architetturali (ADR) -> spec/adr/*.md
- l'evoluzione del modello per incorporare le decisioni -> model.md

Il requisiti e gli ADR sono documenti divisi per elementi, mentre il modello è un documento unico.

Il documento dei requisiti è scritto in linguaggio naturale, e di solito è molto lungo.
Esso è diviso per elementi, essendo ogni elemento un requisito. 
I singoli requisiti sono titoli markdown di livello 2, con un testo descrittivo e una serie di attributi 
(es. priorità, stato, ecc.). Segue un esempio di documento dei requisiti:

```markdown
## Requisito 1 - Il sistema prevede l'accesso con autenticazione tramite credenziali
- **Priorità:** alta
- **Stato:** ✅ accettato
Il sistema deve permettere agli utenti di autenticarsi utilizzando credenziali valide.
Il sistema deve verificare le credenziali e consentire l'accesso solo se sono corrette.
In caso di credenziali errate, il sistema deve mostrare un messaggio di errore appropriato.
Il sistema deve supportare il recupero delle credenziali.

## Requisito 1.2 - Il sistema deve garantire la sicurezza delle credenziali memorizzate.
- **Priorità:** alta
- **Stato:** ✅ accettato
Il sistema deve garantire che le credenziali memorizzate siano protette da accessi non autorizzati e che siano utilizzate 
solo per scopi legittimi.

## Requisito 2 - Il sistema deve fornire un'interfaccia utente intuitiva
- **Priorità:** media
- **Stato:** ✅ accettato
Il sistema deve avere un'interfaccia utente chiara e facile da usare, con  navigazione intuitiva e accesso rapido alle 
funzionalità principali.
``` 

Ogni ADR è un documento markdown che descrive una decisione architetturale, con un titolo, un contesto, 
le opzioni considerate e le conseguenze della decisione. Segue un esempio di ADR:

File ADR-001-autenticazione.md:

```markdown
# ADR 001 - L'autenticazione degli utenti è basata su token

## Contesto
Il sistema deve garantire l'autenticazione degli utenti in modo sicuro ed efficiente.

## Opzioni considerate
**Autenticazione basata su token**: è un meccanismo di autenticazione basato su token che consente agli utenti di 
accedere al sistema senza dover inserire le credenziali ogni volta. 
Tuttavia, può essere vulnerabile a attacchi di tipo "man-in-the-middle" se non implementato correttamente.
**Autenticazione basata su sessione**: è un meccanismo di autenticazione basato su sessione che consente agli utenti 
di accedere al sistema tramite una session e temporanea. Tuttavia, può essere vulnerabile a attacchi di tipo 
"session hijacking" se non implementato correttamente.
**Autenticazione basata su OAuth**: è un meccanismo di autenticazione basato su OAuth che consente agli utenti di accedere 
al sistema tramite un provider di identità esterno, come Google o Facebook. Tuttavia, può essere complesso da 
implementare e richiede una buona conoscenza del protocollo OAuth.

## Decisione
Dopo aver valutato le opzioni, si è deciso di utilizzare l'autenticazione basata su token come meccanismo principale 
di autenticazione, in quanto offrono un buon equilibrio tra funzionalità, scalabilità, sicurezza ed efficienza.

## Conseguenze
- Gli utenti possono accedere al sistema senza dover inserire le credenziali ogni volta
- Il sistema deve implementare correttamente il meccanismo di autenticazione basato su token per garantire la sicurezza degli utenti
- Il sistema deve essere protetto da attacchi di tipo "man-in-the-middle" per garantire la sicurezza degli utenti
- Il sistema deve essere protetto da attacchi di tipo "session hijacking" per garantire la sicurezza degli utenti
- Il sistema deve essere protetto da attacchi di tipo "cross-site scripting"
```

File ADR-002-autenticazione-due-fattori.md:
```markdown
# ADR 002 - Il sistema deve supportare l'autenticazione a due fattori

## Contesto
**Presuppone:** il riquadro in testa ad [ADR-1](./ADR-001-autenticazione.md)
Il sistema deve supportare l'autenticazione a due fattori per aumentare la sicurezza degli utenti.

# Decisione
Dopo aver valutato le opzioni, si è deciso di implementare l'autenticazione a due fattori come meccanismo di sicurezza 
aggiuntivo per gli utenti, in quanto offre un buon equilibrio tra funzionalità, scalabilità, sicurezza ed efficienza.

``` 

Quando l'ADR è corposo, la parte della decisione è divisa in punti:

```markdown
## Decisioni
1. Il sistema utilizzerà l'autenticazione basata su token come meccanismo principale di autenticazione.
2. Il sistema implementerà correttamente il meccanismo di autenticazione basato su token per garantire la sicurezza degli utenti.
3. Il sistema sarà protetto da attacchi di tipo "man-in-the-middle" per garantire la sicurezza degli utenti.
4. Il sistema sarà protetto da attacchi di tipo "session hijacking" per garantire la sicurezza degli utenti.
5. Il sistema sarà protetto da attacchi di tipo "cross-site scripting" per garantire la sicurezza degli utenti.
```

Oppure è divisa in sottosezioni: 

```markdown 
## Decisioni

### D1. Il sistema utilizzerà l'autenticazione basata su token come meccanismo principale di autenticazione.
### D2 - Il sistema implementerà correttamente il meccanismo di autenticazione basato su token per garantire la sicurezza degli utenti.
### D3 - Il sistema sarà protetto da attacchi di tipo "man-in-the-middle" per garantire la sicurezza degli utenti.
### D4. Il sistema sarà protetto da attacchi di tipo "session hijacking" per garantire la sicurezza degli utenti.
### D5. Il sistema sarà protetto da attacchi di tipo "cross-site scripting" per garantire la sicurezza degli utenti.
```

e una decisione nello stesso documento si cita semplicemente come 'D1' o 'D2' o 'D3', ecc. senza il numero dell'ADR.

## Problema

I documenti dei requisiti e gli ADR sono di solito molto lunghi, e la loro lettura è difficile.
Inoltre, i requisiti e gli ADR sono divisi in elementi, ma non c'è un modo semplice per navigare tra gli elementi e 
trovare le informazioni necessarie.

## Soluzione

Si propone di creare un tool che permetta di navigare tra i requisiti e gli ADR in modo semplice e intuitivo.
Questo tool leggerà i documenti requirements.md e spec/adr/*.md, e li presenterà in un'interfaccia web, 
in maniera visuale come fa ad esempio il tool di visualizzazione dei modelli SysML che sono orientati ai requisiti.
Se ci sono rimandi tra requisiti e ADR, il tool li mostrerà in maniera chiara, con link e riferimenti incrociati.
Inoltre, il tool permetterà di visualizzare le relazioni tra i requisiti e gli ADR, in modo da facilitare la comprensione 
del contesto e delle decisioni prese.


