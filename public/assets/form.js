(function () {
  var form = document.getElementById('form'), galat = document.getElementById('galat');
  api('info').then(function (d) {
    document.getElementById('kegiatan').textContent = d.kegiatan;
    setServerTime(d.now);
  }).catch(function () {});
  form.onsubmit = async function (e) {
    e.preventDefault();
    var btn = form.querySelector('button');
    btn.disabled = true; btn.textContent = 'Mengirim...'; galat.hidden = true;
    try {
      var r = (await api('absen', Object.fromEntries(new FormData(form)))).row;
      var b = document.createElement('b'); b.textContent = r.nama;
      document.getElementById('pesan').replaceChildren(b,
        ' (' + r.status + ', ' + r.desa + ') tercatat hadir pukul ' + r.jam + ' WIB' + (r.terlambat ? ' (terlambat).' : '.'));
      form.hidden = true;
      document.getElementById('sukses').hidden = false;
      scrollTo(0, 0);
    } catch (err) {
      galat.textContent = err.message; galat.hidden = false;
      galat.scrollIntoView({ block: 'center' });
    }
    btn.disabled = false; btn.textContent = 'Kirim Kehadiran';
  };
})();
