# Punto cieco

**[Gioca](https://airgvn.github.io/punto-cieco/)** · gratis, nel browser, anche da telefono

![Il plastico di un museo visto dall'alto, con i coni delle telecamere](docs/copertina.png)

Monti telecamere, sensori e contatti sul plastico di un edificio. Poi cala la notte, e una ladra che calcola il percorso perfetto cerca l'unico buco che hai lasciato. Se passa, il buco c'era davvero.

- **Scuola**: sette lezioni da un minuto. Ognuna usa un sensore nel gioco e racconta come funziona davvero.
- **Incarichi**: sedici piante disegnate a mano, con budget, furgone mezzo vuoto e un gatto che fa scattare gli allarmi.
- **Infiltrati**: dieci impianti da bucare dal vivo, dalla parte della ladra.
- **Edificio del giorno**: un codice (`PC-20261229`), un edificio, identico per tutti. Cambia a mezzanotte, ora italiana.
- **Turno infinito**: edifici generati, budget sempre più stretto, tre notti storte e si chiude.
- **Cantiere e sfide**: disegni una pianta, ci monti un impianto e mandi un link. Chi lo apre prova a entrarci.

Il plastico si gira, si inclina e si ingrandisce. I monitor mostrano quello che vede ogni telecamera.

## Metterlo sul tuo sito

Un iframe, che resta isolato dal resto della pagina:

```html
<iframe src="https://airgvn.github.io/punto-cieco/?embed=1&play=oggi" title="Punto cieco"
        style="width:100%;aspect-ratio:16/10;min-height:540px;border:0" allow="autoplay; clipboard-write"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>
```

Oppure una riga che lo crea da sola:

```html
<script src="https://airgvn.github.io/punto-cieco/embed.js" data-play="oggi" async></script>
```

`play` accetta `oggi`, `turno`, `cantiere`, `incarichi`, `infiltrati`, `scuola`, `gare`, oppure una partita precisa: `incarico-museo`, `lezione-cono`, `infiltrati-salone`. I nomi sono quelli che vedi nell'indirizzo dopo il `#`. Senza `play` si apre il menu.

Il gioco avvisa la pagina che lo ospita quando una partita comincia o finisce:

```js
addEventListener('message', e => {
  if (e.origin === 'https://airgvn.github.io' && e.data?.source === 'punto-cieco') console.log(e.data);
  // { source: 'punto-cieco', event: 'result', mode: 'day', id: '2026-12-29', win: true, cost: 290 }
});
```

Questi messaggi servono per l'interfaccia. Non usarli per assegnare premi: chi gioca può falsificarli nel proprio browser.

## Classifica e anticheat

Il giocatore non invia mai un punteggio: invia **la soluzione**, cioè quali dispositivi ha messo e dove. Chi riceve ricostruisce l'edificio dal codice, controlla scorte, budget, posizioni e gatto, fa entrare la ladra e calcola da sé il risultato. Un valore impossibile non si può nemmeno scrivere.

| Tentativo | Cosa succede |
|---|---|
| Inventare costo o punti | Non c'è un campo dove metterli |
| Troppi dispositivi, budget sforato, telecamere sospese in aria | Respinto |
| Soluzione che non ferma la ladra | Respinta |
| Gara di ieri o di domani | Respinta: vale la data di ricezione, non quella del giocatore |
| Copiare la soluzione di un altro | A parità di risultato resta davanti chi è arrivato prima |

**Cosa non può impedire.** Il codice è pubblico e gli edifici nascono dalla data, quindi chi sa programmare può calcolare una soluzione prima degli altri o farla cercare a una macchina. Il risultato resta vero e raggiungibile, ma non trovato a mano. Nel turno infinito in classifica contano solo i primi quaranta edifici, e le tre notti sono una regola del gioco, non della verifica.

Perché i conti tornino ovunque, il motore usa solo operazioni che lo standard IEEE 754 garantisce identiche su ogni macchina: niente `Math.sin`, `Math.exp` o `Math.hypot`, che cambiano nell'ultima cifra da un browser all'altro.

### Come arrivano i punteggi

Di base passano da GitHub, senza server da mantenere: il gioco apre una issue già compilata, [una Action](.github/workflows/classifica.yml) la verifica, risponde, la chiude e aggiorna il ramo `classifica`. Serve un account GitHub, e le issue sono pubbliche.

Per far giocare anche chi non ha un account c'è un piccolo server, senza dipendenze:

```sh
docker compose up -d        # gioco e classifica su http://localhost:8080
```

Se lo metti dietro un proxy che imposta `X-Forwarded-For`, aggiungi `TRUST_PROXY=1`. Per usarlo dalla versione su GitHub Pages scrivi il suo indirizzo **https** in `api`, dentro `config.js`, e aggiungi lo stesso indirizzo a `connect-src` nella regola di sicurezza in cima a `index.html`: senza, il browser lo blocca.

## Com'è fatto

Niente dipendenze e niente compilazione: moduli JavaScript serviti così come sono.

```sh
npm start     # gioco e classifica su http://localhost:8080
npm test      # regole, verifica, contenuti, codici
```

| File | Contenuto |
|---|---|
| `src/engine.js` | Visibilità, ladra (Dijkstra nello spazio e nel tempo), progettista automatico, generatore |
| `src/rules.js` | Codici di gara, punteggi, verifica. Condiviso da browser, Action e server |
| `src/content.js`, `src/lessons.js` | Incarichi, infiltrazioni, lezioni |
| `src/render3d.js` | Il plastico in WebGL2, senza librerie. `render2d.js` è la riserva senza WebGL2 |
| `src/core.js` | Tavolo di gioco: vista, puntatore, monitor. Le scene sono `plan`, `night`, `raid`, `yard` |
| `src/walk.js` | Comandi delle infiltrazioni: collisioni, strada verso il punto toccato, levetta |
| `src/main.js`, `src/pages.js` | Menu, pagine, indirizzi |
| `tools/`, `server/` | Verifica delle issue, test, server facoltativo |

Modificare `engine.js` o `rules.js` cambia gli edifici di gara già in corso: un test controlla le impronte di alcuni di loro e fallisce se succede.

## Provare prima di pubblicare

Il ramo `beta` esce su [/punto-cieco/beta/](https://airgvn.github.io/punto-cieco/beta/), accanto al gioco vero. Salvataggi e impostazioni sono separati e i punteggi non si inviano. In fondo al menu c'è la versione in prova.

1. Ogni modifica nasce su un suo ramo, con una PR verso `main`.
2. Lo stesso ramo si unisce anche a `beta`: `git switch beta && git merge origin/main && git merge --no-ff origin/nome-del-ramo && git push`. Dopo qualche minuto è online.
3. Se la prova a mano va bene si approva la PR, e solo allora cambia il gioco vero.

Se una modifica viene scartata si toglie da `beta` con `git revert -m 1` sulla sua unione. Se i test di `beta` falliscono, `/beta/` sparisce finché non passano, mentre il gioco vero resta online. In `beta` si uniscono solo rami di questo repository, mai codice di altri: gira sullo stesso indirizzo del gioco vero.

## Diritti

Tutti i diritti riservati. Puoi giocare, incorporare il gioco nel tuo sito con l'iframe qui sopra e leggere il codice. Non puoi venderlo, né copiarlo, modificarlo o ripubblicarlo senza permesso scritto. Le condizioni complete sono in [LICENSE](LICENSE).

## Crediti

Un gioco di [AirGVN](https://github.com/AirGVN). Codice, grafica e suoni scritti con Claude, di Anthropic. Carattere [Barlow](https://github.com/jpt/barlow) di Jeremy Tribby, licenza [SIL Open Font](fonts/OFL.txt).

Per i problemi di sicurezza vedi [SECURITY.md](SECURITY.md).
