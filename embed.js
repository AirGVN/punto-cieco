/* Punto cieco su un altro sito:
   <script src="https://airgvn.github.io/punto-cieco/embed.js" data-play="daily" data-ratio="16/10" async></script>
   data-play: daily, endless, cantiere, un incarico (tabacchi, forno, …) o infiltrati-forno, infiltrati-museo, … Vuoto: la pagina iniziale. */
(function () {
  var s = document.currentScript,
    base = s.src.replace(/embed\.js.*$/, ''),
    play = s.getAttribute('data-play') || '',
    f = document.createElement('iframe');
  f.src = base + '?embed=1' + (play ? '&play=' + encodeURIComponent(play) : '');
  f.title = 'Punto cieco';
  f.loading = 'lazy';
  f.allow = 'autoplay; clipboard-write; fullscreen';
  f.style.cssText =
    'display:block;width:100%;border:0;border-radius:14px;min-height:540px;aspect-ratio:' + (s.getAttribute('data-ratio') || '16/10');
  s.parentNode.insertBefore(f, s);
  addEventListener('message', function (e) {
    if (e.source !== f.contentWindow || !e.data || e.data.source !== 'punto-cieco') return;
    f.dispatchEvent(new CustomEvent('puntocieco', { bubbles: true, detail: e.data }));
  });
})();
