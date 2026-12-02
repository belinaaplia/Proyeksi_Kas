/* ============================================================
   CONFIG - bagian yang paling sering diedit
   ============================================================ */

// 1) Kredensial Supabase (Project Settings > API)
const SUPABASE_URL = 'https://pwiazqdfcfdrjglgetum.supabase.co';
const SUPABASE_KEY = 'sb_publishable_wgbD3GjVWVsVPsTbwMLujg_YaJpkry1';

// 2) Nama tabel di database -> nama tampilan di tab Input Data
const TABLES = {dit_sun: 'Dit SUN', dit_ps: 'Dit PS', dit_eas: 'Dit EAS', dit_ph: 'Dit PH'};

// 3) Struktur laporan.
//    L(label, tabelSumber) = baris data. Label harus sama dengan "Nama Akun" di Konfigurasi.
//    L(label) tanpa tabel  = dicari di keempat tabel.
//    T(label, [anak...])   = baris total (jumlah dari anak-anaknya).
//    charts.stack = label baris total yang jadi tumpukan grafik; charts.total = label baris total keseluruhan.
const L = (label, src) => ({label, src});
const T = (label, kids) => ({label, kids});

const REPORTS = {
  r1: {title: 'Report 1 - Penerimaan Utang (Tunai)', charts: {stack: ['Total SUN', 'Total SBSN', 'Penarikan Pinjaman Tunai'], total: 'Total Penerimaan Utang (Tunai)'}, tree:
    T('Total Penerimaan Utang (Tunai)', [
      T('Total SBN', [
        T('Total SUN', ['Penerbitan SUN Domestik', 'Penerbitan SUN Valas', 'Accrued SUN Domestik', 'Accrued SUN Valas'].map(x => L(x, 'dit_sun'))),
        T('Total SBSN', ['Penerbitan SBSN Domestik', 'Penerbitan SBSN Valas', 'Accrued SBSN Domestik', 'Accrued SBSN Valas'].map(x => L(x, 'dit_ps')))]),
      L('Penarikan Pinjaman Tunai', 'dit_ph')])},

  r2: {title: 'Report 2 - Jatuh Tempo', charts: {stack: ['Total JT SUN', 'Total JT SBSN', 'Total JT Pinjaman'], total: 'Total JT'}, tree:
    T('Total JT', [
      T('Total JT SBN', [
        T('Total JT SUN', ['SUN JT Domestik', 'SUN JT Valas', 'Accrued JT SUN Domestik', 'Accrued JT SUN Valas'].map(x => L(x, 'dit_sun'))),
        T('Total JT SBSN', ['SBSN JT Domestik', 'SBSN JT Valas', 'Accrued JT SBSN Domestik', 'Accrued JT SBSN Valas'].map(x => L(x, 'dit_ps')))]),
      T('Total JT Pinjaman', ['Pinjaman Dalam Negeri JT', 'Pinjaman Program JT', 'Pinjaman Proyek JT'].map(x => L(x, 'dit_eas')))])},

  r3: {title: 'Report 3 - Bunga Utang', charts: {stack: ['Total Bunga/Biaya SUN', 'Total Bunga/Biaya SBSN', 'Total Bunga/Biaya Pinjaman'], total: 'Total Bunga Utang'}, tree:
    T('Total Bunga Utang', [
      T('Total Bunga dan Biaya SBN', [
        T('Total Bunga/Biaya SUN', ['Bunga dan Biaya SUN Domestik', 'Bunga dan Biaya SUN Valas', 'Discount SUN'].map(x => L(x, 'dit_sun'))),
        T('Total Bunga/Biaya SBSN', ['Bunga dan Biaya SBSN Domestik', 'Bunga dan Biaya SBSN Valas', 'Discount SBSN'].map(x => L(x, 'dit_ps')))]),
      T('Total Bunga/Biaya Pinjaman', ['Bunga dan Biaya Pinjaman DN', 'Bunga dan Biaya Pinjaman LN'].map(x => L(x, 'dit_eas')))])}
};

// 4) Satuan tampilan laporan: nominal IDR dibagi angka ini (1e9 = miliar)
const UNIT = 1e9;
