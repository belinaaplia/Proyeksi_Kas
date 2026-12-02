/* ============================================================
   APP - tampilan & akses Supabase (halaman Dashboard, Input, Konfigurasi)
   ============================================================ */
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = s => document.querySelector(s), A = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

/* ---------- Data helper ---------- */
let REF = [], RM = {};
async function loadRef() {
  const {data, error} = await db.from('ref_akun').select('*').order('mak'); if (error) throw error;
  REF = data; RM = Object.fromEntries(data.map(r => [r.mak, r]));
}
async function fetchAll(t) {
  const all = []; let f = 0;
  for (;;) {
    const {data, error} = await db.from(t).select('*').order('id').range(f, f + 999); if (error) throw error;
    all.push(...data); if (data.length < 1000) return all; f += 1000;
  }
}

/* ---------- Login & Router ---------- */
let SESSION = null;
const PAGES = {dash: pgDash, input: pgInput, config: pgConfig};
const show = (id, on) => { $(id).hidden = !on; };

function curKey() { // contoh: 'dash', 'input/dit_sun', 'config'
  const [p, sub] = location.hash.slice(1).split('/');
  if (p == 'input') return 'input/' + (TABLES[sub] ? sub : Object.keys(TABLES)[0]);
  return PAGES[p] ? p : 'dash';
}
function renderSide(key) {
  const a = (h, t, c = '') => `<a href="#${h}" class="${c}${key == h ? ' on' : ''}">${esc(t)}</a>`;
  $('#side').innerHTML = `<h1>Proyeksi Kas</h1>${a('dash', 'Dashboard')}<div class="grp">Input Data</div>
    ${Object.entries(TABLES).map(([k, v]) => a('input/' + k, v, 'sub')).join('')}${a('config', 'Konfigurasi')}
    <div class="user"><span>${esc(SESSION.user.email)}</span><button class="sec" id="lo">Keluar</button></div>`;
  $('#lo').onclick = () => db.auth.signOut();
}
async function route() {
  if (!SESSION) return;
  const key = curKey(), [p, sub] = key.split('/');
  if (p == 'input' && sub != tab) { tab = sub; rows = []; flt = F0(); }
  renderSide(key);
  A.innerHTML = '<p class="m">Memuat...</p>';
  try { await PAGES[p](); }
  catch (e) { A.innerHTML = `<div class="card"><h3>Gagal memuat</h3><p>${esc(e.message)}</p><p class="m">Periksa SUPABASE_URL / SUPABASE_KEY di config.js dan pastikan supabase/schema.sql sudah dijalankan.</p></div>`; }
}
function showLogin() { SESSION = null; DATA = null; REF = []; RM = {}; show('#shell', false); show('#login', true); }
function showApp(session) { SESSION = session; show('#login', false); show('#shell', true); route(); }
async function boot() {
  const {data} = await db.auth.getSession();
  data.session ? showApp(data.session) : showLogin();
}
$('#lf').onsubmit = async e => {
  e.preventDefault(); $('#le').textContent = ''; $('#lb').disabled = true;
  try {
    const {data, error} = await db.auth.signInWithPassword({email: $('#em').value.trim(), password: $('#pw').value});
    if (error) $('#le').textContent = /invalid/i.test(error.message) ? 'Email atau password salah.' : error.message;
    else { $('#pw').value = ''; showApp(data.session); }
  } catch (err) { $('#le').textContent = 'Tidak bisa terhubung ke Supabase. Periksa config.js.'; }
  $('#lb').disabled = false;
};
db.auth.onAuthStateChange(ev => { if (ev == 'SIGNED_OUT') { location.hash = ''; showLogin(); } });
addEventListener('hashchange', route);

/* ---------- Input Data ---------- */
let tab = Object.keys(TABLES)[0], rows = [];

/* ----- Filter "Data tersimpan" ----- */
const F0 = () => ({mode: 'all', v1: '', v2: '', nama: ''});
let flt = F0();
function range() { // -> [dariTanggal, sampaiTanggal] atau null
  const {mode, v1, v2} = flt;
  if (mode == 'm' && v1) { const [y, m] = v1.split('-').map(Number); return [v1 + '-01', new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)]; }
  if (mode == 'w' && v1) { const s = wk(v1), e = new Date(s + 'T00:00:00Z'); e.setUTCDate(e.getUTCDate() + 6); return [s, e.toISOString().slice(0, 10)]; }
  if (mode == 'd' && v1) return [v1, v2 || v1];
  return null;
}
function applyF(q) {
  const r = range(); if (r) q = q.gte('tanggal', r[0]).lte('tanggal', r[1]);
  if (flt.nama) q = q.in('mak', REF.filter(x => x.nama_akun == flt.nama).map(x => x.mak));
  return q;
}
async function loadList() {
  const el = $('#lst'); el.textContent = 'Memuat...';
  try {
    const filtered = !!(range() || flt.nama); let data = [], count = 0, sum = 0;
    if (!filtered) {
      const r = await db.from(tab).select('*', {count: 'exact'}).order('id', {ascending: false}).limit(200);
      if (r.error) throw r.error; data = r.data; count = r.count;
    } else {
      for (let f = 0; ; f += 1000) {
        const r = await applyF(db.from(tab).select('*')).order('tanggal', {ascending: false}).order('id', {ascending: false}).range(f, f + 999);
        if (r.error) throw r.error; data.push(...r.data); if (r.data.length < 1000) break;
      }
      count = data.length; sum = data.reduce((a, x) => a + Number(x.nominal_idr), 0);
    }
    const shown = data.slice(0, 500);
    el.innerHTML = `<p class="m">${filtered
        ? `<b>${count}</b> baris cocok dengan filter. Total Nominal (IDR): <b>${fmt(sum)}</b> (= ${fmt(sum / UNIT)} miliar)${count > 500 ? ', tabel menampilkan 500 pertama' : ''}`
        : `${count} baris total${count > 200 ? ' (menampilkan 200 terbaru)' : ''}`}.
      ${count ? `<button class="x" id="delall">${filtered ? 'Hapus hasil filter' : 'Hapus semua'}</button>` : ''}</p>
      <table><tr><th>Tanggal</th><th>Nominal (IDR)</th><th>Mata Uang</th><th>Nominal Original</th><th>MAK</th><th>Nama Akun</th><th></th></tr>
      ${shown.map(r => `<tr><td>${r.tanggal}</td><td>${fmt(r.nominal_idr)}</td><td>${esc(r.mata_uang)}</td><td>${fmt(r.nominal_orig)}</td><td>${esc(r.mak)}</td><td>${esc(RM[r.mak]?.nama_akun)}</td><td><button class="x" data-id="${r.id}">hapus</button></td></tr>`).join('')}</table>`;
    el.querySelectorAll('[data-id]').forEach(b => b.onclick = async () => { await db.from(tab).delete().eq('id', b.dataset.id); DATA = null; loadList(); });
    if (count) $('#delall').onclick = async () => {
      if (!confirm(`Hapus ${filtered ? count + ' baris hasil filter' : 'SEMUA data'} di ${TABLES[tab]}?`)) return;
      const {error} = await applyF(db.from(tab).delete().gt('id', 0));
      if (error) return alert('Gagal menghapus: ' + error.message);
      DATA = null; loadList();
    };
  } catch (e) { el.textContent = 'Gagal memuat: ' + e.message; }
}
async function pgInput() {
  await loadRef();
  A.innerHTML = `<h2>Input Data - ${TABLES[tab]}</h2>
  <div class="card"><h3>Tempel data ${TABLES[tab]}</h3>
  <p class="m">Salin dari Excel dengan urutan kolom: Nominal (IDR), Tanggal, Mata Uang, Nominal Original Currency, MAK. Baris judul boleh ikut.</p>
  <textarea id="paste" rows="6" placeholder="Tempel di sini (Ctrl+V)"></textarea>
  <p><button class="sec" id="prev">Pratinjau</button> <button class="pri" id="save" disabled>Simpan</button></p><div id="pv"></div></div>
  <div class="card"><h3>Data tersimpan di ${TABLES[tab]}</h3>
  <div class="bar">
    <label>Periode<select id="fm"><option value="all">Semua (200 terbaru)</option><option value="m">Bulan</option><option value="w">Minggu</option><option value="d">Tanggal</option></select></label>
    <label id="l1"><span id="l1t"></span><input id="f1"></label>
    <label id="l2">Sampai tanggal<input type="date" id="f2"></label>
    <label>Nama Akun<select id="fn"><option value="">Semua</option>${[...new Set(REF.map(r => r.nama_akun).filter(Boolean))].sort().map(n => `<option>${esc(n)}</option>`).join('')}</select></label>
    <button class="sec" id="fr">Reset filter</button>
  </div><p class="m" id="fhint" style="margin-top:8px"></p><div id="lst" class="sc">Memuat...</div></div>`;
  $('#prev').onclick = () => {
    rows = []; let bad = 0, unk = 0, h = '', shown = 0;
    $('#paste').value.split(/\r?\n/).filter(l => l.trim()).forEach((l, i) => {
      const c = l.split('\t'); if (i == 0 && !/\d/.test(c[0])) return;
      const r = {nominal_idr: num(c[0]), tanggal: dt(c[1]), mata_uang: (c[2] || '').trim().toUpperCase(), nominal_orig: num(c[3]), mak: (c[4] || '').trim()};
      const ok = r.nominal_idr != null && r.tanggal && r.mak, known = RM[r.mak];
      if (ok) { rows.push(r); if (!known) unk++; } else bad++;
      if (shown++ < 50) h += `<tr class="${ok ? (known ? '' : 'w') : 'e'}"><td>${fmt(r.nominal_idr)}</td><td>${r.tanggal || 'tanggal tidak terbaca'}</td><td>${esc(r.mata_uang)}</td><td>${fmt(r.nominal_orig)}</td><td>${esc(r.mak)}</td><td>${esc(known?.mak_cpin)}</td><td>${esc(known?.nama_akun)}</td></tr>`;
    });
    $('#pv').innerHTML = `<p><b>${rows.length}</b> baris siap disimpan${bad ? `, <span class="no">${bad} baris tidak valid dilewati</span>` : ''}${unk ? `, ${unk} baris MAK belum ada di Konfigurasi (kuning)` : ''}.</p>
      <div class="sc"><table><tr><th>Nominal (IDR)</th><th>Tanggal</th><th>Mata Uang</th><th>Nominal Original</th><th>MAK</th><th>MAK CPIN</th><th>Nama Akun</th></tr>${h}</table></div>`;
    $('#save').disabled = !rows.length;
  };
  $('#save').onclick = async () => {
    $('#save').disabled = true;
    for (let i = 0; i < rows.length; i += 500) {
      const {error} = await db.from(tab).insert(rows.slice(i, i + 500));
      if (error) { alert('Gagal menyimpan: ' + error.message); return pgInput(); }
    }
    alert(rows.length + ' baris tersimpan'); rows = []; DATA = null; pgInput();
  };
  const ui = () => {
    const m = flt.mode;
    $('#f1').type = m == 'm' ? 'month' : 'date';
    $('#l1').hidden = m == 'all'; $('#l2').hidden = m != 'd';
    $('#l1t').textContent = m == 'm' ? 'Bulan' : m == 'w' ? 'Tanggal dalam minggu' : 'Dari tanggal';
    $('#fm').value = m; $('#f1').value = flt.v1; $('#f2').value = flt.v2; $('#fn').value = flt.nama;
    const r = range(); $('#fhint').textContent = r ? `Menampilkan tanggal ${r[0]} s/d ${r[1]}` + (m == 'w' ? ' (Senin-Minggu)' : '') : '';
  };
  $('#fm').onchange = e => { flt.mode = e.target.value; flt.v1 = flt.v2 = ''; ui(); loadList(); };
  $('#f1').onchange = e => { flt.v1 = e.target.value; ui(); loadList(); };
  $('#f2').onchange = e => { flt.v2 = e.target.value; ui(); loadList(); };
  $('#fn').onchange = e => { flt.nama = e.target.value; loadList(); };
  $('#fr').onclick = () => { flt = F0(); ui(); loadList(); };
  ui(); loadList();
}

/* ---------- Konfigurasi ---------- */
async function pgConfig() {
  await loadRef();
  const names = new Set(REF.map(r => norm(r.nama_akun)));
  const need = [...new Set(Object.values(REPORTS).flatMap(r => leaves(r.tree)))];
  A.innerHTML = `<h2>Konfigurasi</h2><div class="card"><h3>Tabel acuan akun</h3>
  <p class="m">Tempel dari Excel dengan kolom: MAK, MAK CPIN, Nama Akun. MAK yang sudah ada akan diperbarui.</p>
  <textarea id="paste" rows="6" placeholder="Tempel di sini (Ctrl+V)"></textarea>
  <p><button class="pri" id="save">Simpan acuan</button></p></div>
  <div class="card"><h3>Nama Akun yang dibaca laporan</h3>
  <p class="m">Laporan mencocokkan Nama Akun persis dengan label berikut (huruf besar/kecil diabaikan). Label diatur di config.js.</p>
  <p>${need.map(n => `<span class="${names.has(norm(n)) ? 'ok' : 'no'}">${names.has(norm(n)) ? '&#10003;' : '&#10007;'} ${esc(n)}</span>`).join(' &nbsp; ')}</p></div>
  <div class="card"><h3>Data acuan (${REF.length})</h3><div class="sc"><table><tr><th>MAK</th><th>MAK CPIN</th><th>Nama Akun</th><th></th></tr>
  ${REF.map(r => `<tr><td>${esc(r.mak)}</td><td class="l">${esc(r.mak_cpin)}</td><td class="l">${esc(r.nama_akun)}</td><td><button class="x" data-m="${esc(r.mak)}">hapus</button></td></tr>`).join('')}</table></div></div>`;
  $('#save').onclick = async () => {
    const m = new Map();
    $('#paste').value.split(/\r?\n/).filter(l => l.trim()).forEach((l, i) => {
      const c = l.split('\t').map(x => x.trim());
      if (i == 0 && /^mak$/i.test(c[0])) return;
      if (c[0]) m.set(c[0], {mak: c[0], mak_cpin: c[1] || '', nama_akun: c[2] || ''});
    });
    if (!m.size) return alert('Tidak ada data untuk disimpan');
    const {error} = await db.from('ref_akun').upsert([...m.values()]);
    if (error) return alert('Gagal: ' + error.message);
    alert(m.size + ' akun tersimpan'); pgConfig();
  };
  document.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => { await db.from('ref_akun').delete().eq('mak', b.dataset.m); pgConfig(); });
}

/* ---------- Dashboard ---------- */
const yr = new Date().getFullYear();
let DATA = null, VIEW = null, cfg = {r: Object.keys(REPORTS)[0], g: 'm', from: yr + '-01', to: yr + '-12'};

async function refresh() {
  await loadRef(); const d = {};
  await Promise.all(Object.keys(TABLES).map(async t => d[t] = await fetchAll(t)));
  DATA = d;
}
async function pgDash() {
  if (!DATA) await refresh();
  A.innerHTML = `<h2>Dashboard</h2><div class="card"><div class="bar">
    <label>Laporan<select id="r">${Object.entries(REPORTS).map(([k, v]) => `<option value="${k}">${v.title}</option>`).join('')}</select></label>
    <label>Periode<select id="g"><option value="m">Bulanan</option><option value="w">Mingguan</option><option value="d">Harian</option></select></label>
    <label>Dari bulan<input type="month" id="from"></label>
    <label>Sampai bulan<input type="month" id="to"></label>
    <button class="sec" id="rf">Muat ulang data</button>
    <button class="pri" id="xl">Unduh Excel</button></div>
    <p class="m" style="margin-top:10px">Nilai dalam miliar rupiah, berdasarkan Nominal (IDR).</p><div id="out" class="sc"></div></div>`;
  for (const k of ['r', 'g', 'from', 'to']) { $('#' + k).value = cfg[k]; $('#' + k).onchange = e => { cfg[k] = e.target.value; draw(); }; }
  $('#rf').onclick = async () => { await refresh(); draw(); };
  $('#xl').onclick = () => {
    if (!VIEW) return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(VIEW), 'Report');
    XLSX.writeFile(wb, `${REPORTS[cfg.r].title}_${cfg.from}_${cfg.to}.xlsx`);
  };
  draw();
}
function draw() {
  const {r, g, from, to} = cfg;
  if (!from || !to || from > to) { $('#out').innerHTML = '<p class="m">Pilih rentang bulan yang valid.</p>'; VIEW = null; return; }
  const {periods, rows} = buildReport(REPORTS[r].tree, DATA, RM, g, from, to);
  const lab = p => g == 'w' ? 'Mgg ' + p : p, rd = x => Math.round(x * 100) / 100;
  VIEW = [['Uraian', ...periods.map(lab), 'Total'], ...rows.map(w => [' '.repeat(w.depth * 3) + w.label, ...w.values.map(rd), rd(w.sum)])];
  $('#out').innerHTML = !periods.length ? '<p class="m">Belum ada data pada rentang ini.</p>'
    : `<table><tr><th>Uraian</th>${periods.map(p => `<th>${lab(p)}</th>`).join('')}<th>Total</th></tr>` +
      rows.map(w => `<tr class="${w.isTotal ? 't' : ''}"><td style="padding-left:${10 + w.depth * 18}px">${esc(w.label)}</td>${w.values.map(x => `<td>${fmt(x)}</td>`).join('')}<td><b>${fmt(w.sum)}</b></td></tr>`).join('') + '</table>';
}

boot();
