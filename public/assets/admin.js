(function () {
  var DESA = ['BM1', 'BM2', 'Takengon'];
  var SEMANGAT = { 4: 'Sangat Semangat', 3: 'Semangat', 2: 'Cukup', 1: 'Kurang' };
  var JUDUL = { dashboard: 'Dashboard', data: 'Data Kehadiran', rekap: 'Rekap Peserta', pengaturan: 'Pengaturan' };
  var ICON_USERS = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 010 8M18 15c3 .5 4 3 4 6"/></svg>', ICON_GRID = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg>';
  var el = function (id) { return document.getElementById(id); };
  var filter = el('filter');
  var state = { rows: [], settings: {}, telat: false, cari: '' };
  var ymd = function (d) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(d); };
  var tgl = function (s) { return s.split('-').reverse().join('/'); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var pct = function (n, d) { return d ? Math.round(n / d * 100) : 0; };
  var koma = function (n) { return n.toFixed(1).replace('.', ','); };
  var page = function () { var p = location.hash.slice(1); return JUDUL[p] ? p : 'dashboard'; };

  function showLogin(msg) {
    el('app').hidden = true; el('login').hidden = false;
    el('loginGalat').textContent = msg || ''; el('loginGalat').hidden = !msg;
  }
  function note(msg) { el('notice').textContent = msg; el('notice').hidden = !msg; }
  function handle(err) { if (err.status === 401) showLogin(); else note(err.message); }

  function resetDates() {
    var today = ymd(new Date());
    filter.dari.value = page() === 'rekap' ? today.slice(0, 8) + '01' : today;
    filter.sampai.value = today;
  }

  var seq = 0;
  async function load() {
    var mine = ++seq;
    var dari = state.cari ? '' : filter.dari.value, sampai = state.cari ? '' : filter.sampai.value;
    if (dari && sampai && dari > sampai) { var t = dari; dari = sampai; sampai = t; }
    try {
      var d = await api('data?' + new URLSearchParams({ dari: dari, sampai: sampai }));
      if (mine !== seq) return;
      state.rows = d.rows; state.settings = d.settings;
      el('tersimpan').textContent = d.tersimpan;
      el('login').hidden = true; el('app').hidden = false;
      render();
      setServerTime(d.now);
    } catch (err) {
      if (err.status !== 401) el('app').hidden = false;
      handle(err);
    }
  }

  function filtered() {
    var q = state.cari.toLowerCase();
    return state.rows.filter(function (r) {
      return (!filter.desa.value || r.desa === filter.desa.value)
        && (!filter.status.value || r.status === filter.status.value)
        && (!state.telat || r.terlambat)
        && (!q || (r.nama + ' ' + r.kelompok).toLowerCase().includes(q));
    }).sort(function (a, b) { return (b.tanggal + b.jam).localeCompare(a.tanggal + a.jam); });
  }

  function rekap(rows) {
    var map = new Map();
    rows.forEach(function (r) {
      var k = [r.nama, r.kelompok, r.desa].join('|').toLowerCase();
      var x = map.get(k) || { nama: r.nama, kelompok: r.kelompok, desa: r.desa, status: r.status, hadir: 0, telat: 0, total: 0 };
      x.hadir++; x.telat += r.terlambat ? 1 : 0; x.total += r.semangat;
      map.set(k, x);
    });
    return Array.from(map.values()).sort(function (a, b) { return b.hadir - a.hadir || a.nama.localeCompare(b.nama); });
  }

  function card(title, value, small, dot, set, feature, badge) {
    return '<a class="stat' + (feature ? ' feature pattern' : '') + '" href="#data" data-set=\'' + JSON.stringify(set) + '\'>'
      + '<span class="stat-top"><span><i class="dot ' + dot + '"></i>' + title + '</span><span class="go">↗</span></span>'
      + '<strong>' + value + '</strong>' + (badge ? '<em class="badge">' + badge + '</em>' : '') + '<small>' + esc(small) + '</small></a>';
  }

  function dashboard(rows) {
    var s = state.settings, total = rows.length;
    var telat = rows.filter(function (r) { return r.terlambat; }).length;
    var n = function (k, v) { return rows.filter(function (r) { return r[k] === v; }).length; };
    var avg = total ? rows.reduce(function (a, r) { return a + r.semangat; }, 0) / total : 0;
    var gauge = s.target ? Math.min(100, pct(total, s.target)) : pct(total - telat, total);
    var slots = {};
    rows.forEach(function (r) {
      var p = r.jam.split(':'), k = p[0] + ':' + String(Math.floor(p[1] / 15) * 15).padStart(2, '0');
      slots[k] = (slots[k] || 0) + 1;
    });
    var keys = Object.keys(slots).sort(), max = Math.max.apply(null, keys.map(function (k) { return slots[k]; }).concat(1));
    var peak = keys.find(function (k) { return slots[k] === max; }) || '-';
    var range = filter.dari.value === filter.sampai.value ? tgl(filter.dari.value) : tgl(filter.dari.value) + ' - ' + tgl(filter.sampai.value);
    var arc = 'd="M20 100a80 80 0 01160 0" pathLength="100"';
    var mt = n('status', 'MT'), ms = n('status', 'MS');

    return '<h5>' + ICON_USERS + 'STATISTIK KEHADIRAN</h5><div class="stats">'
      + card('Total Hadir', total, s.target ? 'dari target ' + s.target + ' kehadiran · termasuk terlambat' : 'termasuk terlambat', 'w', {}, true, s.target ? pct(total, s.target) + '%' : '')
      + card('Terlambat', telat, 'masuk lewat ' + s.jam_batas, 'o', { telat: 1 })
      + card('Status MT', mt, pct(mt, total) + '% dari yang hadir', 'g', { status: 'MT' })
      + card('Status MS', ms, pct(ms, total) + '% dari yang hadir', 'b', { status: 'MS' })
      + '</div><h5>' + ICON_GRID + 'STATISTIK DESA &amp; KESEMANGATAN</h5><div class="stats">'
      + DESA.map(function (d, i) { return card('Desa ' + d, n('desa', d), 'peserta hadir', ['g', 'b', 'o'][i], { desa: d }); }).join('')
      + card('Kesemangatan', total ? koma(avg) : '-', total ? 'rata-rata dari 4 · ' + SEMANGAT[Math.round(avg)] : 'belum ada data', 'r', {})
      + '</div><div class="panels"><section class="panel"><div class="panel-head"><div><h3>Arus Kedatangan</h3><p class="muted">Jumlah hadir per 15 menit</p></div><span class="pill">Puncak ' + peak + '</span></div>'
      + (keys.length ? '<div class="bars">' + keys.map(function (k) {
          return '<div class="bar" title="' + k + ': ' + slots[k] + ' orang"><span>' + slots[k] + '</span><i style="height:' + Math.round(slots[k] / max * 150) + 'px"></i><small>' + k + '</small></div>';
        }).join('') + '</div>' : '<p class="empty">Belum ada kehadiran pada rentang ini.</p>')
      + '</section><section class="panel center"><div class="panel-head"><div><h3>' + (s.target ? 'Capaian Target' : 'Tepat Waktu') + '</h3><p class="muted">' + range + '</p></div><span class="live dark-text">Live</span></div>'
      + '<svg class="gauge" viewBox="0 0 200 115" role="img" aria-label="' + gauge + ' persen"><path class="track" ' + arc + '/>'
      + (gauge ? '<path class="fill" ' + arc + ' stroke-dasharray="' + gauge + ' 100"/>' : '') + '<text x="100" y="98">' + gauge + '%</text></svg></section>'
      + '<section class="panel clock pattern"><div class="panel-head"><h3>Jam Pengajian</h3><span class="live">Live</span></div><p data-date></p><div class="big" data-clock></div><p>Batas tepat waktu ' + esc(s.jam_batas) + ' WIB</p></section></div>';
  }

  function table(head, body, cols) {
    return '<div class="table"><table><thead><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('')
      + '</tr></thead><tbody>' + (body || '<tr><td colspan="' + cols + '" class="empty">Belum ada data.</td></tr>') + '</tbody></table></div>';
  }

  function dataTable(rows, title) {
    return '<section class="panel"><div class="panel-head"><h3>' + title + '</h3>'
      + (state.telat || state.cari ? '<button class="pill link" data-clear>Hapus filter ' + (state.cari ? '"' + esc(state.cari) + '"' : 'terlambat') + '</button>' : '')
      + '</div>' + table(['Tanggal', 'Jam', 'Nama', 'Kelompok', 'Desa', 'Status', 'Kesemangatan', 'Catatan', ''], rows.map(function (r) {
        return '<tr><td>' + tgl(r.tanggal) + '</td><td>' + r.jam + (r.terlambat ? ' <span class="tag late">Terlambat</span>' : '') + '</td><td><b>' + esc(r.nama) + '</b></td><td>' + esc(r.kelompok)
          + '</td><td>' + esc(r.desa) + '</td><td><span class="tag">' + esc(r.status) + '</span></td><td>' + SEMANGAT[r.semangat] + '</td><td>' + esc(r.catatan)
          + '</td><td><button class="link danger" data-hapus="' + esc(r.id) + '">Hapus</button></td></tr>';
      }).join(''), 9) + '</section>';
  }

  function render() {
    var p = page(), rows = filtered();
    el('judul').textContent = JUDUL[p];
    el('kegiatan').textContent = state.settings.kegiatan;
    document.querySelectorAll('[data-page]').forEach(function (a) { a.classList.toggle('on', a.dataset.page === p); });
    filter.hidden = el('aksi').hidden = p === 'pengaturan';
    el('setPanel').hidden = p !== 'pengaturan';
    var html = '';
    if (p === 'dashboard') html = dashboard(rows) + dataTable(rows.slice(0, 8), 'Kehadiran Terbaru');
    if (p === 'data') html = dataTable(rows, 'Daftar Hadir (' + rows.length + ')');
    if (p === 'rekap') {
      var list = rekap(rows);
      html = '<section class="panel"><div class="panel-head"><h3>Rekap per Peserta (' + list.length + ')</h3></div>'
        + table(['Nama', 'Kelompok', 'Desa', 'Status', 'Hadir', 'Terlambat', 'Semangat (1-4)'], list.map(function (r) {
          return '<tr><td><b>' + esc(r.nama) + '</b></td><td>' + esc(r.kelompok) + '</td><td>' + esc(r.desa) + '</td><td><span class="tag">' + esc(r.status)
            + '</span></td><td>' + r.hadir + '</td><td>' + r.telat + '</td><td>' + koma(r.total / r.hadir) + '</td></tr>';
        }).join(''), 7) + '</section>';
    }
    el('isi').innerHTML = html;
    if (p === 'pengaturan') {
      var f = el('setForm');
      f.kegiatan.value = state.settings.kegiatan; f.jam_batas.value = state.settings.jam_batas; f.target.value = state.settings.target;
    }
  }

  function download(name, lines) {
    // tanda petik di depan mencegah isian peserta dijalankan sebagai rumus di Excel
    var cell = function (v) {
      v = String(v);
      if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
      return '"' + v.replace(/"/g, '""') + '"';
    };
    var csv = '\uFEFF' + lines.map(function (l) { return l.map(cell).join(';'); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function dataCsv(rows) {
    return [['Tanggal', 'Jam Hadir', 'Nama', 'Kelompok', 'Desa', 'Status', 'Kesemangatan', 'Terlambat', 'Catatan']].concat(
      rows.slice().reverse().map(function (r) {
        return [r.tanggal, r.jam, r.nama, r.kelompok, r.desa, r.status, SEMANGAT[r.semangat], r.terlambat ? 'Ya' : 'Tidak', r.catatan];
      }));
  }

  el('unduh').onclick = function () {
    var rows = filtered();
    if (page() === 'rekap') {
      download('rekap-absensi.csv', [['Nama', 'Kelompok', 'Desa', 'Status', 'Jumlah Hadir', 'Jumlah Terlambat', 'Rata-rata Semangat (1-4)']].concat(
        rekap(rows).map(function (r) { return [r.nama, r.kelompok, r.desa, r.status, r.hadir, r.telat, koma(r.total / r.hadir)]; })));
    } else download('data-absensi.csv', dataCsv(rows));
  };
  el('unduhSemua').onclick = async function () {
    try {
      var rows = (await api('data')).rows;
      rows.sort(function (a, b) { return (b.tanggal + b.jam).localeCompare(a.tanggal + a.jam); });
      download('semua-absensi.csv', dataCsv(rows));
    } catch (err) { handle(err); }
  };

  document.addEventListener('click', async function (e) {
    var s = e.target.closest('[data-set]');
    if (s) {
      var set = JSON.parse(s.dataset.set);
      state.telat = !!set.telat;
      if (set.desa) filter.desa.value = set.desa;
      if (set.status) filter.status.value = set.status;
      if (page() === 'data') render();
      return;
    }
    if (e.target.closest('[data-clear]')) { state.telat = false; state.cari = ''; el('cari').value = ''; load(); return; }
    var h = e.target.closest('[data-hapus]');
    if (h) {
      var row = state.rows.find(function (r) { return r.id === h.dataset.hapus; });
      if (!confirm('Hapus data ' + row.nama + '?')) return;
      try { await api('hapus', { id: row.id }); note('Data dihapus.'); load(); } catch (err) { handle(err); }
      return;
    }
    // klik menu: lepas filter pencarian/terlambat
    var menu = e.target.closest('.side nav a[data-page]');
    if (menu) {
      document.body.classList.remove('menu-open');
      state.telat = false; filter.desa.value = ''; filter.status.value = '';
      var hadSearch = state.cari; state.cari = ''; el('cari').value = '';
      if (menu.dataset.page === page() && hadSearch) load();
      else if (menu.dataset.page === page()) render();
    }
  });

  window.addEventListener('hashchange', function () {
    note(''); resetDates(); load(); scrollTo(0, 0);
  });
  filter.onsubmit = function (e) { e.preventDefault(); note(''); state.cari = ''; el('cari').value = ''; load(); };
  el('cariForm').onsubmit = function (e) {
    e.preventDefault(); state.cari = el('cari').value.trim();
    if (page() === 'data') load(); else location.hash = 'data';
  };
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); el('cari').focus(); }
  });
  el('setForm').onsubmit = async function (e) {
    e.preventDefault();
    try { await api('pengaturan', Object.fromEntries(new FormData(e.target))); note('Pengaturan disimpan.'); load(); } catch (err) { handle(err); }
  };
  el('loginForm').onsubmit = async function (e) {
    e.preventDefault();
    try { await api('login', { password: el('pw').value }); el('pw').value = ''; await load(); }
    catch (err) { showLogin(err.message); }
  };
  el('keluar').onclick = async function () { await api('logout', {}); state.rows = []; el('isi').innerHTML = ''; showLogin(); };

  resetDates(); load();
})();
