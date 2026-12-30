import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminNavbar from '../components/AdminNavbar';
import Loader from '../components/Loader';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';
import { getLaporan, getTokos, logout } from '../services/api';
import { addDays } from '../services/db';
import { exportExcel, formatAngka, formatRupiah, todayJakarta } from '../utils';

/*
 * Laporan Keuangan (khusus admin)
 * Laba rugi sederhana: Penjualan − Modal barang (HPP) − Biaya = Laba bersih,
 * plus grafik, produk terlaris, kategori, metode bayar dan per toko.
 */

const PERIODE = [
    ['bulan', 'Bulan ini'],
    ['bulanlalu', 'Bulan lalu'],
    ['30', '30 hari'],
    ['90', '3 bulan'],
    ['tahun', 'Tahun ini'],
];

function rentang(key) {
    const today = todayJakarta();
    const [y, m] = today.split('-').map(Number);
    if (key === 'bulan') return [`${today.slice(0, 8)}01`, today];
    if (key === 'bulanlalu') {
        const awal = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
        const akhir = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
        return [awal, akhir];
    }
    if (key === '30') return [addDays(today, -29), today];
    if (key === '90') return [addDays(today, -89), today];
    return [`${y}-01-01`, today];
}

const tglPendek = (v) =>
    v ? new Date(`${v}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

const rupiahPendek = (v) => {
    const n = Math.abs(Number(v || 0));
    const sign = v < 0 ? '−' : '';
    if (n >= 1e9) return `${sign}${(n / 1e9).toFixed(1).replace('.', ',')} M`;
    if (n >= 1e6) return `${sign}${(n / 1e6).toFixed(1).replace('.', ',')} jt`;
    if (n >= 1e3) return `${sign}${Math.round(n / 1e3)} rb`;
    return `${sign}${n}`;
};

const persen = (v) => `${(Number(v || 0) * 100).toFixed(1).replace('.', ',')}%`;

/* Grafik batang penjualan & biaya + garis laba bersih berjalan (SVG ringan, tanpa library) */
function GrafikHarian({ data }) {
    const [hover, setHover] = useState(null);

    // Lebih dari 45 hari: gabung per minggu supaya tetap terbaca
    const series = useMemo(() => {
        let list;
        if (data.length <= 45) {
            list = data.map((d) => ({ ...d, label: d.tanggal.slice(8, 10), judul: tglPendek(d.tanggal) }));
        } else {
            list = [];
            for (let i = 0; i < data.length; i += 7) {
                const chunk = data.slice(i, i + 7);
                list.push({
                    tanggal: chunk[0].tanggal,
                    label: tglPendek(chunk[0].tanggal).split(' ').slice(0, 2).join(' '),
                    judul: `${tglPendek(chunk[0].tanggal)} – ${tglPendek(chunk[chunk.length - 1].tanggal)}`,
                    penjualan: chunk.reduce((s, d) => s + d.penjualan, 0),
                    laba: chunk.reduce((s, d) => s + d.laba, 0),
                    biaya: chunk.reduce((s, d) => s + d.biaya, 0),
                    transaksi: chunk.reduce((s, d) => s + d.transaksi, 0),
                });
            }
        }
        return list.reduce((acc, d) => {
            const sebelum = acc.length ? acc[acc.length - 1].kumulatif : 0;
            acc.push({ ...d, kumulatif: sebelum + d.laba });
            return acc;
        }, []);
    }, [data]);

    if (!series.length) return <p className="dash-empty">Belum ada data di periode ini.</p>;

    const W = 900;
    const H = 260;
    const P = { l: 60, r: 12, t: 14, b: 30 };
    const max = Math.max(1, ...series.map((d) => Math.max(d.penjualan, d.biaya, d.kumulatif)));
    const min = Math.min(0, ...series.map((d) => d.kumulatif));
    const range = max - min;
    const y = (v) => P.t + ((max - v) / range) * (H - P.t - P.b);
    const step = (W - P.l - P.r) / series.length;
    const bw = Math.max(2, Math.min(14, step * 0.36));
    const x = (i) => P.l + step * i + step / 2;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => min + range * f);
    const labelEvery = Math.ceil(series.length / 12);
    const line = series.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.kumulatif).toFixed(1)}`).join(' ');
    const h = hover !== null ? series[hover] : null;
    const bar = (v) => Math.max(0, y(0) - y(v));

    return (
        <div className="lp-chart">
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Grafik penjualan, biaya dan laba bersih berjalan" onMouseLeave={() => setHover(null)}>
                {ticks.map((t) => (
                    <g key={t}>
                        <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className="lp-gridline" />
                        <text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="lp-axis">
                            {rupiahPendek(t)}
                        </text>
                    </g>
                ))}
                <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} className="lp-zero" />
                {series.map((d, i) => (
                    <g key={d.tanggal} onMouseEnter={() => setHover(i)}>
                        <rect x={x(i) - step / 2} y={P.t} width={step} height={H - P.t - P.b} className={hover === i ? 'lp-hoverband' : ''} fill="transparent" />
                        <rect x={x(i) - bw - 1} y={y(d.penjualan)} width={bw} height={bar(d.penjualan)} rx={Math.min(3, bw / 3)} className="lp-bar" />
                        <rect x={x(i) + 1} y={y(d.biaya)} width={bw} height={bar(d.biaya)} rx={Math.min(3, bw / 3)} className="lp-bar-biaya" />
                        {i % labelEvery === 0 && (
                            <text x={x(i)} y={H - 10} textAnchor="middle" className="lp-axis">
                                {d.label}
                            </text>
                        )}
                    </g>
                ))}
                <path d={line} className="lp-line" />
                {hover !== null && <circle cx={x(hover)} cy={y(h.kumulatif)} r={5} className={`lp-dot ${h.kumulatif < 0 ? 'neg' : ''}`} />}
            </svg>
            <div className="lp-chart-legend">
                <span><i className="sw bar" /> Penjualan</span>
                <span><i className="sw biaya" /> Biaya</span>
                <span><i className="sw line" /> Laba bersih berjalan</span>
                {h ? (
                    <span className="lp-tip">
                        <b>{h.judul}</b> · Jual {formatRupiah(h.penjualan)} · Biaya {formatRupiah(h.biaya)} · Laba{' '}
                        <b className={h.laba < 0 ? 'neg' : 'pos'}>{formatRupiah(h.laba)}</b> · Total laba{' '}
                        <b className={h.kumulatif < 0 ? 'neg' : 'pos'}>{formatRupiah(h.kumulatif)}</b>
                    </span>
                ) : (
                    <span className="lp-tip lp-tip-muted">Arahkan kursor ke grafik untuk melihat rincian.</span>
                )}
            </div>
        </div>
    );
}

function Bars({ list, labelKey, valueKey, extra }) {
    const max = Math.max(1, ...list.map((x) => x[valueKey]));
    return (
        <ul className="lp-bars">
            {list.map((x) => (
                <li key={x[labelKey]}>
                    <span className="lp-bars-name">{x[labelKey]}</span>
                    <span className="lp-bars-track">
                        <i style={{ width: `${(x[valueKey] / max) * 100}%` }} />
                    </span>
                    <b>{formatRupiah(x[valueKey])}</b>
                    {extra && <small>{extra(x)}</small>}
                </li>
            ))}
        </ul>
    );
}

export default function AdminLaporan() {
    const [periode, setPeriode] = useState('bulan');
    const [[dari, sampai], setRange] = useState(() => rentang('bulan'));
    const [tokoId, setTokoId] = useState('');
    const [tokos, setTokos] = useState([]);
    const [lap, setLap] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [exporting, setExporting] = useState(false);
    const [tabProduk, setTabProduk] = useState('laris');

    const load = useCallback(async () => {
        try {
            setLoading(true);
            setError('');
            const res = await getLaporan(dari, sampai, tokoId);
            setLap(res.data);
        } catch (err) {
            setError(err.message || 'Gagal memuat laporan.');
        } finally {
            setLoading(false);
        }
    }, [dari, sampai, tokoId]);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        getTokos()
            .then((r) => setTokos(r.data || []))
            .catch(() => {});
    }, []);

    const pilihPeriode = (key) => {
        setPeriode(key);
        setRange(rentang(key));
    };

    const handleLogout = async () => {
        try {
            await logout();
        } finally {
            window.location.href = '/login';
        }
    };

    const namaToko = tokoId ? tokos.find((t) => String(t.id) === String(tokoId))?.nama : 'Semua toko';

    const exportXlsx = async () => {
        if (!lap) return;
        try {
            setExporting(true);
            const labaRugi = [
                { pos: 'Penjualan kotor', nilai: lap.penjualan_kotor },
                { pos: 'Diskon', nilai: -lap.diskon },
                { pos: 'PENJUALAN BERSIH', nilai: lap.penjualan_bersih },
                { pos: 'Modal barang terjual (HPP)', nilai: -lap.hpp },
                { pos: 'LABA KOTOR', nilai: lap.laba_kotor },
                ...lap.biaya_per_kategori.map((b) => ({ pos: `Biaya: ${b.kategori}`, nilai: -b.total })),
                { pos: 'Total biaya operasional', nilai: -lap.total_biaya },
                { pos: 'LABA BERSIH', nilai: lap.laba_bersih },
                { pos: '', nilai: null },
                { pos: 'Info: belanja stok (pembelian)', nilai: lap.total_pembelian },
                { pos: 'Info: kas masuk', nilai: lap.kas_masuk },
                { pos: 'Info: kas keluar (pembelian + biaya)', nilai: lap.kas_keluar },
            ];
            await exportExcel(`laporan-tokoku-${dari}-sd-${sampai}`, [
                {
                    name: 'Laba Rugi',
                    columns: [
                        { header: `Laba Rugi ${namaToko} (${dari} s/d ${sampai})`, key: 'pos', width: 46 },
                        { header: 'Nilai', key: 'nilai', width: 20, type: 'rupiah' },
                    ],
                    rows: labaRugi,
                },
                {
                    name: 'Harian',
                    columns: [
                        { header: 'Tanggal', key: 'tanggal', width: 12 },
                        { header: 'Transaksi', key: 'transaksi', width: 11, type: 'number' },
                        { header: 'Penjualan', key: 'penjualan', width: 16, type: 'rupiah' },
                        { header: 'Modal (HPP)', key: 'hpp', width: 16, type: 'rupiah' },
                        { header: 'Biaya', key: 'biaya', width: 16, type: 'rupiah' },
                        { header: 'Laba Bersih', key: 'laba', width: 16, type: 'rupiah' },
                    ],
                    rows: lap.harian,
                    totals: {
                        tanggal: 'TOTAL',
                        transaksi: lap.jumlah_transaksi,
                        penjualan: lap.penjualan_bersih,
                        hpp: lap.hpp,
                        biaya: lap.total_biaya,
                        laba: lap.laba_bersih,
                    },
                },
                {
                    name: 'Produk',
                    columns: [
                        { header: 'Barang', key: 'nama', width: 30 },
                        { header: 'Kategori', key: 'kategori', width: 18 },
                        { header: 'Satuan', key: 'satuan', width: 10 },
                        { header: 'Qty Terjual', key: 'qty', width: 12, type: 'number' },
                        { header: 'Omzet', key: 'omzet', width: 16, type: 'rupiah' },
                        { header: 'Modal', key: 'modal', width: 16, type: 'rupiah' },
                        { header: 'Laba Kotor', key: 'laba', width: 16, type: 'rupiah' },
                    ],
                    rows: lap.produk_terlaris,
                },
                {
                    name: 'Biaya',
                    columns: [
                        { header: 'Tanggal', key: 'tanggal', width: 12 },
                        { header: 'Kategori', key: 'kategori', width: 22 },
                        { header: 'Keterangan', key: 'keterangan', width: 34 },
                        { header: 'Toko', key: 'toko', width: 22 },
                        { header: 'Jumlah', key: 'jumlah', width: 16, type: 'rupiah' },
                    ],
                    rows: lap.biaya.map((b) => ({ ...b, toko: b.toko?.nama || 'Umum' })),
                    totals: { tanggal: 'TOTAL', jumlah: lap.total_biaya },
                },
                {
                    name: 'Per Toko',
                    columns: [
                        { header: 'Toko', key: 'nama', width: 26 },
                        { header: 'Transaksi', key: 'transaksi', width: 11, type: 'number' },
                        { header: 'Penjualan', key: 'penjualan', width: 16, type: 'rupiah' },
                        { header: 'Modal (HPP)', key: 'hpp', width: 16, type: 'rupiah' },
                        { header: 'Biaya Toko', key: 'biaya', width: 16, type: 'rupiah' },
                        { header: 'Laba Toko', key: 'laba', width: 16, type: 'rupiah' },
                    ],
                    rows: lap.per_toko,
                },
            ]);
        } catch {
            setError('Gagal membuat file Excel.');
        } finally {
            setExporting(false);
        }
    };

    const produkSemua = useMemo(() => (lap ? (tabProduk === 'laris' ? lap.produk_terlaris : lap.produk_terlaba) : []), [lap, tabProduk]);
    const pagingProduk = usePagination(produkSemua, { perPage: 10, resetKey: tabProduk });
    const produk = pagingProduk.rows;
    const untung = (lap?.laba_bersih || 0) >= 0;

    return (
        <main className="admin-page lp-page">
            <AdminNavbar onLogout={handleLogout} />

            <section className="admin-container">
                <div className="dash-head">
                    <div>
                        <span className="dash-date">LAPORAN KEUANGAN</span>
                        <h2>Untung atau rugi?</h2>
                        <p>
                            {namaToko} · <b>{tglPendek(dari)} – {tglPendek(sampai)}</b>
                        </p>
                    </div>
                    <div className="dash-head-actions lp-no-print">
                        <button type="button" className="dash-btn ghost" onClick={() => window.print()} disabled={!lap}>
                            🖨️ Cetak / PDF
                        </button>
                        <button type="button" className="dash-btn" onClick={exportXlsx} disabled={!lap || exporting}>
                            {exporting ? 'Menyiapkan...' : '⬇️ Ekspor Excel'}
                        </button>
                    </div>
                </div>

                <div className="trx-toolbar dash-periode-bar lp-no-print">
                    <div className="trx-periode lp-periode">
                        {PERIODE.map(([key, label]) => (
                            <button key={key} type="button" className={periode === key ? 'active' : ''} onClick={() => pilihPeriode(key)}>
                                {label.toUpperCase()}
                            </button>
                        ))}
                    </div>
                    <label className="trx-date">
                        <span>DARI</span>
                        <input
                            type="date"
                            value={dari}
                            max={sampai}
                            onChange={(e) => {
                                setPeriode('');
                                setRange([e.target.value, sampai]);
                            }}
                        />
                    </label>
                    <label className="trx-date">
                        <span>SAMPAI</span>
                        <input
                            type="date"
                            value={sampai}
                            min={dari}
                            onChange={(e) => {
                                setPeriode('');
                                setRange([dari, e.target.value]);
                            }}
                        />
                    </label>
                    <div className="admin-filter trx-toko-filter">
                        <select value={tokoId} onChange={(e) => setTokoId(e.target.value)} aria-label="Pilih toko">
                            <option value="">SEMUA TOKO</option>
                            {tokos.map((t) => (
                                <option key={t.id} value={t.id}>{t.nama.toUpperCase()}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {error && (
                    <div className="admin-error">
                        <span>!</span>
                        {error}
                    </div>
                )}

                {loading && !lap ? (
                    <Loader text="Menghitung laporan..." variant="dual" size="lg" fill />
                ) : lap ? (
                    <div className={loading ? 'dash-busy' : ''}>
                        {/* KESIMPULAN */}
                        <div className={`lp-verdict ${untung ? 'untung' : 'rugi'}`}>
                            <span className="lp-verdict-ico">{untung ? '📈' : '📉'}</span>
                            <div>
                                <strong>
                                    {untung ? 'Usaha Anda UNTUNG ' : 'Usaha Anda RUGI '}
                                    {formatRupiah(Math.abs(lap.laba_bersih))}
                                </strong>
                                <p>
                                    Dari penjualan {formatRupiah(lap.penjualan_bersih)}, modal barang {formatRupiah(lap.hpp)} dan biaya{' '}
                                    {formatRupiah(lap.total_biaya)}. Setiap Rp100 penjualan menghasilkan laba bersih{' '}
                                    <b>Rp{Math.round(lap.margin * 100)}</b>.
                                </p>
                            </div>
                        </div>

                        <div className="dash-stats lp-stats">
                            <div className="dash-stat jual">
                                <span>Penjualan bersih</span>
                                <strong>{formatRupiah(lap.penjualan_bersih)}</strong>
                                <small>
                                    {formatAngka(lap.jumlah_transaksi)} transaksi · rata-rata {formatRupiah(lap.rata_transaksi)}
                                </small>
                            </div>
                            <div className="dash-stat">
                                <span>Laba kotor</span>
                                <strong className="pos">{formatRupiah(lap.laba_kotor)}</strong>
                                <small>Penjualan − modal barang</small>
                            </div>
                            <div className="dash-stat biaya">
                                <span>Biaya operasional</span>
                                <strong>{formatRupiah(lap.total_biaya)}</strong>
                                <small>{lap.biaya.length} catatan pengeluaran</small>
                            </div>
                            <div className="dash-stat laba">
                                <span>Laba bersih</span>
                                <strong className={untung ? 'pos' : 'neg'}>{formatRupiah(lap.laba_bersih)}</strong>
                                <small>Margin {persen(lap.margin)}</small>
                            </div>
                        </div>

                        <div className="dash-panel">
                            <div className="dash-panel-head">
                                <h3>Penjualan, biaya & laba {lap.harian.length > 45 ? 'per minggu' : 'per hari'}</h3>
                            </div>
                            <GrafikHarian data={lap.harian} />
                        </div>

                        <div className="lp-grid">
                            {/* LABA RUGI */}
                            <div className="dash-panel">
                                <div className="dash-panel-head">
                                    <h3>Laba rugi</h3>
                                </div>
                                <table className="lp-pl">
                                    <tbody>
                                        <tr>
                                            <td>Penjualan kotor</td>
                                            <td>{formatRupiah(lap.penjualan_kotor)}</td>
                                        </tr>
                                        <tr className="minus">
                                            <td>Diskon ke pembeli</td>
                                            <td>−{formatRupiah(lap.diskon)}</td>
                                        </tr>
                                        <tr className="sub">
                                            <td>Penjualan bersih</td>
                                            <td>{formatRupiah(lap.penjualan_bersih)}</td>
                                        </tr>
                                        <tr className="minus">
                                            <td>
                                                Modal barang terjual (HPP)
                                                <small>Harga beli × jumlah barang yang laku</small>
                                            </td>
                                            <td>−{formatRupiah(lap.hpp)}</td>
                                        </tr>
                                        <tr className="sub">
                                            <td>Laba kotor</td>
                                            <td>{formatRupiah(lap.laba_kotor)}</td>
                                        </tr>
                                        {lap.biaya_per_kategori.map((b) => (
                                            <tr className="minus indent" key={b.kategori}>
                                                <td>{b.kategori}</td>
                                                <td>−{formatRupiah(b.total)}</td>
                                            </tr>
                                        ))}
                                        <tr className="minus">
                                            <td>Total biaya operasional</td>
                                            <td>−{formatRupiah(lap.total_biaya)}</td>
                                        </tr>
                                        <tr className={`grand ${untung ? 'pos' : 'neg'}`}>
                                            <td>LABA BERSIH</td>
                                            <td>{formatRupiah(lap.laba_bersih)}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>

                            {/* ARUS KAS */}
                            <div className="dash-panel">
                                <div className="dash-panel-head">
                                    <h3>Uang masuk & keluar</h3>
                                </div>
                                <div className="lp-kas">
                                    <div className="in">
                                        <span>Uang masuk</span>
                                        <strong>{formatRupiah(lap.kas_masuk)}</strong>
                                        <small>dari penjualan</small>
                                    </div>
                                    <div className="out">
                                        <span>Uang keluar</span>
                                        <strong>{formatRupiah(lap.kas_keluar)}</strong>
                                        <small>
                                            belanja stok {formatRupiah(lap.total_pembelian)} + biaya {formatRupiah(lap.total_biaya)}
                                        </small>
                                    </div>
                                    <div className={lap.kas_masuk - lap.kas_keluar >= 0 ? 'net pos' : 'net neg'}>
                                        <span>Selisih kas</span>
                                        <strong>{formatRupiah(lap.kas_masuk - lap.kas_keluar)}</strong>
                                    </div>
                                </div>
                                <p className="lp-note">
                                    💡 Laba bersih berbeda dengan selisih kas: belanja stok baru menjadi “modal” saat barangnya
                                    terjual. Stok yang belum laku tetap jadi aset toko.
                                </p>

                                <h4 className="lp-sub">Metode pembayaran</h4>
                                <Bars list={lap.per_metode} labelKey="metode" valueKey="total" extra={(x) => `${x.jumlah} trx`} />
                            </div>
                        </div>

                        <div className="lp-grid">
                            {/* PRODUK */}
                            <div className="dash-panel">
                                <div className="dash-panel-head">
                                    <h3>Produk</h3>
                                    <div className="lp-tabs lp-no-print">
                                        <button type="button" className={tabProduk === 'laris' ? 'active' : ''} onClick={() => setTabProduk('laris')}>
                                            Paling laku
                                        </button>
                                        <button type="button" className={tabProduk === 'laba' ? 'active' : ''} onClick={() => setTabProduk('laba')}>
                                            Paling untung
                                        </button>
                                    </div>
                                </div>
                                {produk.length === 0 ? (
                                    <p className="dash-empty">Belum ada penjualan.</p>
                                ) : (
                                    <>
                                    <table className="lp-produk">
                                        <thead>
                                            <tr>
                                                <th>#</th>
                                                <th>Barang</th>
                                                <th className="num">Terjual</th>
                                                <th className="num">Omzet</th>
                                                <th className="num">Laba</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {produk.map((p, i) => (
                                                <tr key={p.barang_id || p.nama}>
                                                    <td className="rank">{pagingProduk.offset + i + 1}</td>
                                                    <td>
                                                        <div className="brg-cell">
                                                            {p.gambar ? (
                                                                <img src={p.gambar} alt="" className="brg-thumb" />
                                                            ) : (
                                                                <span className="brg-thumb brg-thumb-empty">{p.nama.slice(0, 1)}</span>
                                                            )}
                                                            <span>
                                                                <strong>{p.nama}</strong>
                                                                <small>{p.kategori}</small>
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="num">
                                                        {formatAngka(p.qty)} <small>{p.satuan}</small>
                                                    </td>
                                                    <td className="num">{formatRupiah(p.omzet)}</td>
                                                    <td className={`num ${p.laba < 0 ? 'neg' : 'pos'}`}>{formatRupiah(p.laba)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                    <Pagination {...pagingProduk.props} label="produk" />
                                    </>
                                )}
                            </div>

                            <div className="dash-panel">
                                <div className="dash-panel-head">
                                    <h3>Penjualan per kategori</h3>
                                </div>
                                <Bars list={lap.per_kategori} labelKey="kategori" valueKey="omzet" extra={(x) => `laba ${rupiahPendek(x.laba)}`} />

                                <h4 className="lp-sub">Biaya per kategori</h4>
                                {lap.biaya_per_kategori.length ? (
                                    <Bars list={lap.biaya_per_kategori} labelKey="kategori" valueKey="total" />
                                ) : (
                                    <p className="dash-empty">Belum ada biaya.</p>
                                )}
                            </div>
                        </div>

                        {!tokoId && (
                            <div className="dash-panel">
                                <div className="dash-panel-head">
                                    <h3>Per toko</h3>
                                </div>
                                <div className="trx-table-wrap">
                                    <table className="trx-table lp-toko">
                                        <thead>
                                            <tr>
                                                <th>TOKO</th>
                                                <th className="num">TRANSAKSI</th>
                                                <th className="num">PENJUALAN</th>
                                                <th className="num">MODAL</th>
                                                <th className="num">BIAYA</th>
                                                <th className="num">LABA</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {lap.per_toko.map((t) => (
                                                <tr key={t.toko_id}>
                                                    <td data-label="Toko">
                                                        <span className={`trx-toko-tag ${t.jenis === 'gudang' ? 'gudang' : ''}`}>{t.kode}</span> {t.nama}
                                                    </td>
                                                    <td className="num" data-label="Transaksi">{formatAngka(t.transaksi)}</td>
                                                    <td className="num" data-label="Penjualan">{formatRupiah(t.penjualan)}</td>
                                                    <td className="num" data-label="Modal">{formatRupiah(t.hpp)}</td>
                                                    <td className="num" data-label="Biaya">{formatRupiah(t.biaya)}</td>
                                                    <td className={`num ${t.laba < 0 ? 'neg' : 'pos'}`} data-label="Laba">
                                                        <strong>{formatRupiah(t.laba)}</strong>
                                                    </td>
                                                </tr>
                                            ))}
                                            {lap.biaya_umum > 0 && (
                                                <tr>
                                                    <td data-label="Toko">
                                                        <span className="trx-toko-tag">UMUM</span> Biaya bersama (tidak per toko)
                                                    </td>
                                                    <td className="num" />
                                                    <td className="num" />
                                                    <td className="num" />
                                                    <td className="num" data-label="Biaya">{formatRupiah(lap.biaya_umum)}</td>
                                                    <td className="num neg" data-label="Laba">
                                                        <strong>−{formatRupiah(lap.biaya_umum)}</strong>
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        <p className="lp-foot">
                            Dibuat dengan Tokoku · {tglPendek(todayJakarta())}. Modal (HPP) dihitung dari harga beli terakhir saat barang terjual.
                        </p>
                    </div>
                ) : null}
            </section>
        </main>
    );
}
