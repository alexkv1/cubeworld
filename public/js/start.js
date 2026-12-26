// Runs before the game loads, so it only uses what every browser has.
// It is a file of its own because the page allows no scripts written into the HTML.
(function () {
  var signedIn = null; try { signedIn = localStorage.getItem('cw_session'); } catch (e) { /* private mode */ }
  if (!signedIn) document.getElementById('title').classList.remove('hidden');
  window.cannotStart = function (title, text) {
    if (window.game && window.game.net) return; // the game runs (until then, `game` is the canvas)
    ['title', 'login-overlay'].forEach(function (id) { document.getElementById(id).classList.add('hidden'); });
    var box = document.getElementById('waiting');
    box.innerHTML = '<div class="card wait status" role="alert"><h1></h1><p class="cw-text"></p><button class="cw-btn main">Try again</button></div>';
    box.querySelector('h1').textContent = title; box.querySelector('p').textContent = text;
    box.querySelector('button').onclick = function () { location.reload(); };
    box.classList.remove('hidden');
  };
  function tooOld() { window.cannotStart('Your browser is too old', 'Update it, or open CubicWorld in another browser.'); }
  addEventListener('error', function (e) {
    if (e.target && e.target.id === 'main-script') window.cannotStart('Can’t reach the game', 'Check your connection, then try again.');
    else if (e.error instanceof SyntaxError) tooOld();
  }, true); // a file that fails to load tells only those who listen on the way down
  if (location.protocol === 'file:') window.cannotStart('Open the game through its server', 'Start the server, then visit http://localhost:3000.');
  else if (!('noModule' in document.createElement('script'))) tooOld();
})();
