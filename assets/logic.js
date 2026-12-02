/* ============================================================
   LOGIC - fungsi murni (tanpa DOM): parsing paste & hitung laporan
   ============================================================ */
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const fmt = n => n ? n.toLocaleString('id-ID', {maximumFractionDigits: 2}) : '-';
const leaves = n => n.kids ? n.kids.flatMap(leaves) : [n.label];

// Angka: "1.234.567,89" / "1,234,567.89" / "(1.000)" / "-1.000" / "1.000-" -> number (negatif didukung)
function num(v) {
  const raw = String(v ?? '').trim();
  const neg = /\(\s*[^)]*\d[^)]*\)/.test(raw)      // (1.000)
           || /^[^\d]*[-\u2212\u2013]/.test(raw)      // -1.000  atau  Rp -1.000
           || /\d\s*[-\u2212\u2013]\s*$/.test(raw);  // 1.000-
  let s = raw.replace(/[^\d.,]/g, ''); if (!s) return null;
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
  if (c > -1 && d > -1) { const dec = c > d ? ',' : '.'; s = s.split(dec == ',' ? '.' : ',').join('').replace(dec, '.'); }
  else if (c > -1 || d > -1) {
    const p = s.split(c > -1 ? ',' : '.');
    s = (p.length > 2 || (p.length == 2 && p[1].length == 3)) ? p.join('') : p.join('.');
  }
  const n = parseFloat(s); return isNaN(n) ? null : (neg ? -n : n);
}

// Tanggal: dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd, serial Excel -> 'yyyy-mm-dd'
const iso = (y, m, d) => { const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return isNaN(new Date(s)) ? null : s; };
function dt(v) {
  v = String(v || '').trim(); let m;
  if (/^\d{5}$/.test(v)) return new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10);
  if (m = v.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/)) return iso(m[1], m[2], m[3]);
  if (m = v.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/)) return iso(m[3], m[2], m[1]);
  return null;
}

// Kunci periode: bulanan 'yyyy-mm', harian 'yyyy-mm-dd', mingguan = tanggal Senin
const wk = d => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.toISOString().slice(0, 10); };
const pkey = (d, g) => g == 'm' ? d.slice(0, 7) : g == 'd' ? d : wk(d);

// Hitung laporan. data = {tabel: [baris]}, refMap = {mak: {nama_akun}}, g = m|w|d
function buildReport(tree, data, refMap, g, from, to) {
  const idx = {}, ps = new Set();
  for (const t in data) for (const e of data[t]) {
    const m = e.tanggal.slice(0, 7); if (m < from || m > to) continue;
    const nm = norm((refMap[e.mak] || {}).nama_akun), p = pkey(e.tanggal, g);
    const o = ((idx[t] ??= {})[nm] ??= {});
    o[p] = (o[p] || 0) + Number(e.nominal_idr) / UNIT; ps.add(p);
  }
  if (g == 'm') { // tampilkan semua bulan dalam rentang, termasuk yang kosong
    let [y, m] = from.split('-').map(Number);
    for (;;) { const k = `${y}-${String(m).padStart(2, '0')}`; if (k > to) break; ps.add(k); m == 12 ? (y++, m = 1) : m++; }
  }
  const periods = [...ps].sort();
  const val = (n, p) => n.kids ? n.kids.reduce((a, k) => a + val(k, p), 0)
    : (n.src ? [n.src] : Object.keys(TABLES)).reduce((a, t) => a + (((idx[t] || {})[norm(n.label)] || {})[p] || 0), 0);
  const rows = [];
  (function walk(n, depth) {
    const values = periods.map(p => val(n, p));
    rows.push({label: n.label, depth, isTotal: !!n.kids, values, sum: values.reduce((a, b) => a + b, 0)});
    (n.kids || []).forEach(k => walk(k, depth + 1));
  })(tree, 0);
  return {periods, rows};
}
