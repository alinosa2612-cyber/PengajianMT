/* jam, tanggal Hijriah, tema, menu */
(function () {
  var $ = function (s) { return document.querySelectorAll(s); };
  var offset = 0;
  window.setServerTime = function (ms) { offset = ms - Date.now(); tick(); };
  function fmt(d, opt, loc) {
    opt.timeZone = 'Asia/Jakarta';
    return new Intl.DateTimeFormat(loc || 'id-ID', opt).format(d);
  }
  function tick() {
    var d = new Date(Date.now() + offset);
    var t = fmt(d, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }, 'en-GB');
    $('[data-clock]').forEach(function (el) { el.textContent = t; });
    $('[data-jam]').forEach(function (el) { el.value = t.slice(0, 5); });
    $('[data-date]').forEach(function (el) { el.textContent = fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); });
    $('[data-hijri]').forEach(function (el) {
      try { el.textContent = fmt(d, { day: 'numeric', month: 'long', year: 'numeric' }, 'id-ID-u-ca-islamic-umalqura'); } catch (e) {}
    });
  }
  tick(); setInterval(tick, 1000);
  $('[data-theme]').forEach(function (b) {
    b.onclick = function () {
      var dark = document.documentElement.classList.toggle('dark');
      try { localStorage.setItem('tema', dark ? 'gelap' : 'terang'); } catch (e) {}
    };
  });
  $('[data-menu]').forEach(function (b) { b.onclick = function () { document.body.classList.toggle('menu-open'); }; });
  window.api = async function (path, body) {
    var res = await fetch('/api/' + path, body === undefined ? {} :
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) { var err = new Error(data.error || 'Server tidak bisa dihubungi (' + res.status + ').'); err.status = res.status; throw err; }
    return data;
  };
})();
