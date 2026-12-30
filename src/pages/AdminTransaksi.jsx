import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminNavbar from '../components/AdminNavbar';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';
import IconButton from '../components/IconButton';
import FakturPenjualan from '../components/FakturPenjualan';
import useCurrentUser from '../hooks/useCurrentUser';
import { barangTanpaStok, exportExcel, formatAngka, kategoriTanpaStok } from '../utils';
import { KATEGORI, METODE_BAYAR, SATUAN } from '../constants';

import Loader from '../components/Loader';
import KuotaDemo from '../components/KuotaDemo';
import { getKuota } from '../services/demo';
import {
    createTransaksi,
    deleteTransaksi,
    getStok,
    getTokos,
    getRingkasanTransaksi,
    getTransaksis,
    logout,
    updateTransaksi,
} from '../services/api';

/*
|--------------------------------------------------------------------------
| Konfigurasi per jenis transaksi
|--------------------------------------------------------------------------
| Satu halaman dipakai untuk dua menu:
|   /admin/pembelian  -> barang MASUK (belanja stok dari pemasok / grosir)
|   /admin/penjualan  -> barang KELUAR (jual ke pembeli / kasir)
*/

const CONFIG = {
    penjualan: {
        kicker: '// KASIR',
        title: 'PENJUALAN',
        description:
            'Catat setiap barang yang terjual. Stok berkurang otomatis, nota bisa dicetak atau dikirim ke WhatsApp pembeli.',
        addLabel: 'CATAT PENJUALAN',
        pihakLabel: 'NAMA PEMBELI',
        pihakPlaceholder: 'Contoh: Bu Rina / Pelanggan Umum',
        pihakColumn: 'PEMBELI',
        qtyLabel: 'BARANG TERJUAL',
        accent: 'jual',
    },
    pembelian: {
        kicker: '// STOK MASUK',
        title: 'PEMBELIAN',
        description:
            'Catat belanja stok dari pemasok atau grosir. Stok bertambah otomatis dan harga beli (modal) dipakai untuk menghitung laba.',
        addLabel: 'CATAT PEMBELIAN',
        pihakLabel: 'NAMA PEMASOK / GROSIR',
        pihakPlaceholder: 'Contoh: Toko Grosir Makmur',
        pihakColumn: 'PEMASOK',
        qtyLabel: 'BARANG MASUK',
        accent: 'beli',
    },
    // Tampilan pembelian untuk karyawan toko: barang datang langsung dari pemasok ke toko
    beliPelanggan: {
        kicker: '// BARANG DARI PEMASOK',
        title: 'PEMBELIAN STOK',
        description: '',
        addLabel: 'CATAT PEMBELIAN',
        pihakLabel: 'NAMA PEMASOK / SALES',
        pihakPlaceholder: 'Contoh: Sales Minuman',
        pihakColumn: 'PEMASOK',
        qtyLabel: 'BARANG MASUK',
        accent: 'beli',
    },
};

const KONDISI = SATUAN;
// Jasa tidak dihitung stoknya
const tanpaStok = (kategori) => kategoriTanpaStok(kategori);
const METODE = METODE_BAYAR;

const today = () => {
    const d = new Date();
    const offset = d.getTimezoneOffset();
    return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
};

const firstOfMonth = () => `${today().slice(0, 8)}01`;

// Satuan default untuk baris barang baru
const defaultKondisi = () => SATUAN[0];

const emptyItem = (jenis) => ({
    nama: '',
    kategori: KATEGORI[0],
    kondisi: defaultKondisi(jenis),
    qty: 1,
    harga: '',
});

const initialForm = (jenis) => ({
    tanggal: today(),
    pihak_nama: '',
    pihak_kontak: '',
    items: [emptyItem(jenis)],
    diskon: '',
    metode_bayar: 'Tunai',
    catatan: '',
});

function formatRupiah(value) {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Number(value || 0));
}

function formatTanggal(value) {
    if (!value) return '-';

    return new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

function toWaNumber(value = '') {
    const digits = String(value).replace(/\D/g, '');

    if (!digits) return '';
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;

    return digits;
}

/* ------------------------------------------------------------------ */

function AdminTransaksi({ jenis = 'penjualan' }) {
    const user = useCurrentUser();
    const admin = user?.role === 'admin';
    const cfg = jenis === 'pembelian' && user && !admin ? CONFIG.beliPelanggan : CONFIG[jenis];
    const [searchParams, setSearchParams] = useSearchParams();

    const [rows, setRows] = useState([]);
    const [meta, setMeta] = useState(null);
    const [ringkasan, setRingkasan] = useState(null);
    const [tokos, setTokos] = useState([]);
    const [tokoFilter, setTokoFilter] = useState('');
    const [barangs, setBarangs] = useState([]);
    const [suggestFor, setSuggestFor] = useState(null);

    const [search, setSearch] = useState('');
    const [dari, setDari] = useState(firstOfMonth());
    const [sampai, setSampai] = useState(today());

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [formError, setFormError] = useState('');
    const [successMessage, setSuccessMessage] = useState('');

    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(() => initialForm(jenis));

    const [deleting, setDeleting] = useState(null);
    const [deletingBusy, setDeletingBusy] = useState(false);

    const [nota, setNota] = useState(null);
    const [faktur, setFaktur] = useState(null);

    /* ---------------------------- Load ---------------------------- */

    const loadData = useCallback(async () => {
        try {
            setError('');

            const [list, summary] = await Promise.all([
                getTransaksis({ jenis, search, dari, sampai, toko_id: tokoFilter }),
                getRingkasanTransaksi(dari, sampai, tokoFilter),
            ]);

            setRows(list.data || []);
            setMeta(list.meta || null);
            setRingkasan(summary.data || null);
        } catch (err) {
            console.error(err);
            setError(err.message || 'Gagal memuat data transaksi.');
        } finally {
            setLoading(false);
        }
    }, [jenis, search, dari, sampai, tokoFilter]);

    // Muat langsung saat halaman dibuka / filter berubah; jeda 300 ms hanya saat mengetik cari
    const lastSearch = useRef(search);
    useEffect(() => {

        const delay = lastSearch.current !== search ? 300 : 0;
        lastSearch.current = search;
        const timer = setTimeout(loadData, delay);

        return () => clearTimeout(timer);
    }, [loadData, search]);

    // Daftar toko (admin: semua toko, karyawan: tokonya)
    useEffect(() => {
        getTokos()
            .then((res) => setTokos(res.data || []))
            .catch(() => setTokos([]));
    }, []);

    // Daftar barang + stok, dipakai untuk saran item & cek stok di form
    const loadBarangs = useCallback(() => {
        getStok()
            .then((res) => setBarangs(res.data || []))
            .catch(() => setBarangs([]));
    }, []);

    // Dari dashboard: /admin/penjualan?baru=1 langsung buka form
    useEffect(() => {
        if (searchParams.get('baru') === '1' && user) {
            openCreate();
            setSearchParams({}, { replace: true });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams, user]);

    const flash = (message) => {
        setSuccessMessage(message);
        setTimeout(() => setSuccessMessage(''), 4000);
    };

    /* ------------------------- Pagination ------------------------- */

    const paging = usePagination(rows, { perPage: 10, resetKey: `${search}|${dari}|${sampai}|${tokoFilter}` });
    const paginatedRows = paging.rows;

    /* ---------------------------- Form ---------------------------- */

    const subtotal = form.items.reduce(
        (sum, item) => sum + Number(item.qty || 0) * Number(item.harga || 0),
        0
    );
    const diskon = Math.min(Number(form.diskon || 0), subtotal);
    const total = subtotal - diskon;

    const openCreate = () => {
        if (getKuota(jenis).penuh) return;
        setEditing(null);
        setForm({
            ...initialForm(jenis),
            toko_id: admin
                ? String(
                      (tokoFilter && lokasiForm.some((t) => String(t.id) === String(tokoFilter)) && tokoFilter) ||
                          (jenis === 'pembelian' && lokasiForm.find((t) => t.jenis === 'gudang')?.id) ||
                          user?.toko_id ||
                          lokasiForm[0]?.id ||
                          ''
                  )
                : String(user?.toko_id || ''),
        });
        setFormError('');
        setShowForm(true);
        loadBarangs();
    };

    const openEdit = (row) => {
        setEditing(row);
        loadBarangs();
        setForm({
            toko_id: String(row.toko_id || ''),
            tanggal: row.tanggal,
            pihak_nama: row.pihak_nama || '',
            pihak_kontak: row.pihak_kontak || '',
            items: (row.items || []).map((item) => ({
                nama: item.nama || '',
                kategori: item.kategori || KATEGORI[0],
                kondisi: item.kondisi || defaultKondisi(jenis),
                qty: item.qty || 1,
                harga: item.harga ?? '',
            })),
            diskon: row.diskon || '',
            metode_bayar: row.metode_bayar || 'Tunai',
            catatan: row.catatan || '',
        });
        setFormError('');
        setShowForm(true);
    };

    const closeForm = () => {
        if (saving) return;
        setShowForm(false);
        setEditing(null);
    };

    const setField = (name, value) => {
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const setItem = (index, name, value) => {
        setForm((prev) => {
            const items = prev.items.map((item, i) => {
                if (i !== index) return item;

                const next = { ...item, [name]: value };

                return next;
            });

            return { ...prev, items };
        });
    };

    // Pilih barang dari saran: isi nama, kategori, kondisi & harga terakhir
    const pickBarang = (index, barang) => {
        setForm((prev) => ({
            ...prev,
            items: prev.items.map((item, i) =>
                i === index
                    ? {
                          ...item,
                          nama: barang.nama,
                          kategori: barang.kategori || item.kategori,
                          kondisi: barang.kondisi || item.kondisi,
                          harga:
                              (jenis === 'penjualan'
                                  ? barang.harga_jual_terakhir
                                  : barang.harga_beli_terakhir) || item.harga,
                      }
                    : item
            ),
        }));
        setSuggestFor(null);
    };

    const lokasiForm = tokos.filter(
        (t) => t.is_active && (jenis === 'pembelian' || t.jenis !== 'gudang')
    );

    const stokDi = (barang, tokoId) => Number(barang?.stok?.[tokoId] ?? 0);

    // Cari barang yang cocok persis (nama + kategori + kondisi) untuk info stok
    const findBarang = (item) =>
        barangs.find(
            (b) =>
                b.nama.trim().toLowerCase() === String(item.nama).trim().toLowerCase() &&
                (b.kategori || '') === (item.kategori || '') &&
                (b.kondisi || '') === (item.kondisi || '')
        );

    const addItem = () => {
        setForm((prev) => ({ ...prev, items: [...prev.items, emptyItem(jenis)] }));
    };

    const removeItem = (index) => {
        setForm((prev) => ({
            ...prev,
            items: prev.items.length > 1
                ? prev.items.filter((_, i) => i !== index)
                : prev.items,
        }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        const payload = {
            jenis,
            toko_id: form.toko_id ? Number(form.toko_id) : null,
            tanggal: form.tanggal,
            pihak_nama: form.pihak_nama,
            pihak_kontak: form.pihak_kontak || null,
            items: form.items.map((item) => ({
                nama: item.nama,
                kategori: item.kategori,
                kondisi: item.kondisi,
                qty: Number(item.qty || 1),
                harga: Number(item.harga || 0),
            })),
            diskon: Number(form.diskon || 0),
            metode_bayar: form.metode_bayar,
            catatan: form.catatan || null,
        };

        try {
            setSaving(true);
            setFormError('');

            const res = editing
                ? await updateTransaksi(editing.id, payload)
                : await createTransaksi(payload);

            setShowForm(false);
            setEditing(null);
            flash(res.message || 'Transaksi tersimpan.');
            await loadData();
            loadBarangs();

            // Setelah penjualan baru tersimpan, langsung tampilkan nota
            if (!editing && jenis === 'penjualan' && res.data) {
                setNota(res.data);
            }
        } catch (err) {
            console.error(err);
            setFormError(err.message || 'Gagal menyimpan transaksi.');
        } finally {
            setSaving(false);
        }
    };

    /* --------------------------- Delete --------------------------- */

    const handleDelete = async () => {
        if (!deleting) return;

        try {
            setDeletingBusy(true);
            await deleteTransaksi(deleting.id);
            setDeleting(null);
            flash('Transaksi dihapus. Stok toko sudah dikembalikan.');
            await loadData();
            loadBarangs();
        } catch (err) {
            setError(err.message || 'Gagal menghapus transaksi.');
        } finally {
            setDeletingBusy(false);
        }
    };

    /* --------------------------- Export --------------------------- */

    const [exporting, setExporting] = useState(false);

    const exportXlsx = async () => {
        const pihak = jenis === 'penjualan' ? 'Pembeli' : 'Pemasok';

        const transaksiRows = rows.map((row) => ({
            tanggal: row.tanggal,
            kode: row.kode,
            toko: row.toko?.nama || '-',
            pihak: row.pihak_nama,
            kontak: row.pihak_kontak || '',
            item: (row.items || []).map((i) => `${i.qty}x ${i.nama}`).join('\n'),
            qty: (row.items || []).reduce((sum, i) => sum + Number(i.qty || 0), 0),
            subtotal: Number(row.subtotal || 0),
            diskon: Number(row.diskon || 0),
            total: Number(row.total || 0),
            metode: row.metode_bayar,
            kasir: row.user?.name || '',
            catatan: row.catatan || '',
        }));

        const itemRows = rows.flatMap((row) =>
            (row.items || []).map((i) => ({
                tanggal: row.tanggal,
                kode: row.kode,
                toko: row.toko?.nama || '-',
                pihak: row.pihak_nama,
                nama: i.nama,
                kategori: i.kategori || '',
                kondisi: i.kondisi || '',
                qty: Number(i.qty || 0),
                harga: Number(i.harga || 0),
                jumlah: Number(i.qty || 0) * Number(i.harga || 0),
            }))
        );

        const sum = (list, key) => list.reduce((t, r) => t + Number(r[key] || 0), 0);

        try {
            setExporting(true);
            await exportExcel(`${jenis}-${dari || 'awal'}-sd-${sampai || 'akhir'}`, [
                {
                    name: jenis === 'penjualan' ? 'Penjualan' : 'Pembelian',
                    columns: [
                        { header: 'Tanggal', key: 'tanggal', width: 12 },
                        { header: 'No. Nota', key: 'kode', width: 22 },
                        { header: 'Toko', key: 'toko', width: 24 },
                        { header: pihak, key: 'pihak', width: 22 },
                        { header: 'No. HP', key: 'kontak', width: 15 },
                        { header: 'Barang', key: 'item', width: 36 },
                        { header: 'Qty', key: 'qty', width: 7, type: 'number' },
                        { header: 'Subtotal', key: 'subtotal', width: 15, type: 'rupiah' },
                        { header: 'Diskon', key: 'diskon', width: 13, type: 'rupiah' },
                        { header: 'Total', key: 'total', width: 15, type: 'rupiah' },
                        { header: 'Pembayaran', key: 'metode', width: 13 },
                        { header: 'Dicatat oleh', key: 'kasir', width: 18 },
                        { header: 'Catatan', key: 'catatan', width: 30 },
                    ],
                    rows: transaksiRows,
                    totals: {
                        tanggal: 'TOTAL',
                        qty: sum(transaksiRows, 'qty'),
                        subtotal: sum(transaksiRows, 'subtotal'),
                        diskon: sum(transaksiRows, 'diskon'),
                        total: sum(transaksiRows, 'total'),
                    },
                },
                {
                    name: 'Rincian Barang',
                    columns: [
                        { header: 'Tanggal', key: 'tanggal', width: 12 },
                        { header: 'No. Nota', key: 'kode', width: 22 },
                        { header: 'Toko', key: 'toko', width: 24 },
                        { header: pihak, key: 'pihak', width: 22 },
                        { header: 'Nama Barang', key: 'nama', width: 30 },
                        { header: 'Kategori', key: 'kategori', width: 12 },
                        { header: 'Satuan', key: 'kondisi', width: 13 },
                        { header: 'Qty', key: 'qty', width: 7, type: 'number' },
                        { header: 'Harga Satuan', key: 'harga', width: 15, type: 'rupiah' },
                        { header: 'Jumlah', key: 'jumlah', width: 15, type: 'rupiah' },
                    ],
                    rows: itemRows,
                    totals: { tanggal: 'TOTAL', qty: sum(itemRows, 'qty'), jumlah: sum(itemRows, 'jumlah') },
                },
            ]);
        } catch (err) {
            console.error(err);
            setError('Gagal membuat file Excel.');
        } finally {
            setExporting(false);
        }
    };


    /* ----------------------- Quick periode ------------------------ */

    const setPeriode = (type) => {
        if (type === 'hari') {
            setDari(today());
            setSampai(today());
        } else if (type === 'bulan') {
            setDari(firstOfMonth());
            setSampai(today());
        } else {
            setDari('');
            setSampai('');
        }
    };

    const periodeAktif =
        dari === today() && sampai === today()
            ? 'hari'
            : dari === firstOfMonth() && sampai === today()
                ? 'bulan'
                : !dari && !sampai
                    ? 'semua'
                    : '';

    /* --------------------------- Nota WA -------------------------- */

    const notaWaLink = (row) => {
        const number = toWaNumber(row.pihak_kontak);
        if (!number) return null;

        const lines = [
            `*NOTA ${row.kode}*`,
            row.toko?.nama || 'Tokoku',
            `Tanggal: ${formatTanggal(row.tanggal)}`,
            '',
            ...(row.items || []).map(
                (i) => `• ${i.qty}x ${i.nama} — ${formatRupiah(i.qty * i.harga)}`
            ),
            '',
            row.diskon ? `Diskon: -${formatRupiah(row.diskon)}` : null,
            `*Total: ${formatRupiah(row.total)}*`,
            `Pembayaran: ${row.metode_bayar} (LUNAS)`,
            '',
            'Terima kasih sudah berbelanja 🙏',
        ].filter((l) => l !== null);

        return `https://wa.me/${number}?text=${encodeURIComponent(lines.join('\n'))}`;
    };

    /* --------------------------- Logout --------------------------- */

    const handleLogout = async () => {
        try {
            await logout();
        } finally {
            window.location.href = '/login';
        }
    };

    /* --------------------------- Chart ---------------------------- */

    const harian = ringkasan?.harian || [];
    const chartMax = Math.max(
        1,
        ...harian.map((h) => Math.max(h.penjualan, h.pembelian))
    );

    /* --------------------------- Render --------------------------- */


    const kuota = getKuota(jenis);

    return (
        <main className={`admin-page trx-page trx-${cfg.accent}`}>
            <div className="scanlines" />
            <div className="grid-background" />

            <AdminNavbar onLogout={handleLogout} />

            <section className="admin-container">
                <div className="admin-heading">
                    <div>
                        <span>{cfg.kicker}</span>
                        <h2>{cfg.title}</h2>
                        <p>
                            {admin
                                ? cfg.description
                                : jenis === 'penjualan'
                                  ? `Transaksi hari ini di ${user?.toko?.nama || 'toko Anda'}. Stok toko otomatis berkurang setiap transaksi.`
                                  : `Barang yang datang langsung dari pemasok ke ${user?.toko?.nama || 'toko Anda'}. Stok toko otomatis bertambah.`}
                        </p>
                    </div>

                    <button type="button" className="btn-primary" onClick={openCreate} disabled={kuota.penuh}>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path
                                d="M12 5v14M5 12h14"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                            />
                        </svg>
                        {cfg.addLabel}
                    </button>
                </div>

                <KuotaDemo nama={jenis} kuota={kuota} />

                {successMessage && (
                    <div className="admin-success">
                        <span className="admin-success-icon">✓</span>
                        <span>{successMessage}</span>
                    </div>
                )}

                {/* RINGKASAN */}
                <div className="trx-summary">
                    <div className={`trx-card ${jenis === 'penjualan' ? 'is-current' : ''}`}>
                        <span className="trx-card-label">
                            <i className="ps-dot ps-dot-green" /> TOTAL PENJUALAN
                        </span>
                        <strong>{formatRupiah(ringkasan?.penjualan?.total)}</strong>
                        <small>{ringkasan?.penjualan?.jumlah || 0} transaksi</small>
                    </div>

                    <div className={`trx-card ${jenis === 'pembelian' ? 'is-current' : ''}`}>
                        <span className="trx-card-label">
                            <i className="ps-dot ps-dot-red" /> TOTAL PEMBELIAN
                        </span>
                        <strong>{formatRupiah(ringkasan?.pembelian?.total)}</strong>
                        <small>{ringkasan?.pembelian?.jumlah || 0} transaksi</small>
                    </div>

                    <div className="trx-card">
                        <span className="trx-card-label">
                            <i className="ps-dot ps-dot-blue" /> SELISIH (JUAL − BELI)
                        </span>
                        <strong className={(ringkasan?.selisih || 0) < 0 ? 'is-negative' : 'is-positive'}>
                            {formatRupiah(ringkasan?.selisih)}
                        </strong>
                        <small>{admin ? 'Arus kas periode ini' : 'Hari ini'}</small>
                    </div>

                    <div className="trx-card">
                        <span className="trx-card-label">
                            <i className="ps-dot ps-dot-pink" /> {cfg.qtyLabel}
                        </span>
                        <strong>{meta?.qty || 0} unit</strong>
                        <small>{meta?.jumlah || 0} transaksi</small>
                    </div>
                </div>

                {/* GRAFIK HARIAN */}
                {admin && harian.length > 0 && (
                    <div className="trx-chart" aria-label="Grafik harian penjualan dan pembelian">
                        <div className="trx-chart-head">
                            <span>ARUS HARIAN</span>
                            <div className="trx-chart-legend">
                                <span><i className="ps-dot ps-dot-green" /> Penjualan</span>
                                <span><i className="ps-dot ps-dot-red" /> Pembelian</span>
                            </div>
                        </div>

                        <div className="trx-chart-bars">
                            {harian.map((h) => (
                                <div className="trx-chart-col" key={h.tanggal}>
                                    <div className="trx-chart-pair">
                                        <span
                                            className="bar jual"
                                            style={{ height: `${(h.penjualan / chartMax) * 100}%` }}
                                            title={`Penjualan ${formatRupiah(h.penjualan)}`}
                                        />
                                        <span
                                            className="bar beli"
                                            style={{ height: `${(h.pembelian / chartMax) * 100}%` }}
                                            title={`Pembelian ${formatRupiah(h.pembelian)}`}
                                        />
                                    </div>
                                    <small>{h.tanggal.slice(8, 10)}</small>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* TOOLBAR */}
                <div className="trx-toolbar">
                    <div className="admin-search">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                            <path d="M16 16l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        </svg>
                        <input
                            type="search"
                            placeholder="CARI NOTA, NAMA, ITEM..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>

                    {admin && tokos.length > 0 && (
                        <div className="admin-filter trx-toko-filter">
                            <select value={tokoFilter} onChange={(e) => setTokoFilter(e.target.value)} aria-label="Filter toko">
                                <option value="">SEMUA TOKO</option>
                                {tokos.map((t) => (
                                    <option key={t.id} value={t.id}>{t.nama.toUpperCase()}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    {!admin && (
                        <div className="trx-today-badge">
                            HARI INI · {(user?.toko?.nama || '').toUpperCase()}
                        </div>
                    )}

                    {admin && (<>
                    <div className="trx-periode">
                        {[
                            ['hari', 'HARI INI'],
                            ['bulan', 'BULAN INI'],
                            ['semua', 'SEMUA'],
                        ].map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                className={periodeAktif === key ? 'active' : ''}
                                onClick={() => setPeriode(key)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    <label className="trx-date">
                        <span>DARI</span>
                        <input type="date" value={dari} onChange={(e) => setDari(e.target.value)} />
                    </label>

                    <label className="trx-date">
                        <span>SAMPAI</span>
                        <input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} />
                    </label>
                    <span className="trx-break" aria-hidden="true" />
                    </>)}

                    <button
                        type="button"
                        className="trx-export"
                        onClick={exportXlsx}
                        disabled={rows.length === 0 || exporting}
                    >
                        {exporting ? 'MENYIAPKAN...' : 'EKSPOR EXCEL'}
                    </button>
                </div>

                {error && (
                    <div className="admin-error">
                        <span>!</span>
                        {error}
                    </div>
                )}

                {/* TABEL */}
                {loading ? (
                    <Loader text={`Memuat data ${cfg.title.toLowerCase()}...`} variant="dual" />
                ) : rows.length === 0 ? (
                    <div className="admin-state admin-empty">
                        <strong>BELUM ADA {cfg.title}</strong>
                        <span>
                            Tidak ada transaksi di periode / pencarian ini. Klik
                            &nbsp;<b>{cfg.addLabel}</b>&nbsp; untuk mulai mencatat.
                        </span>
                    </div>
                ) : (
                    <>
                        <div className="trx-table-wrap">
                            <table className="trx-table">
                                <thead>
                                    <tr>
                                        <th>TANGGAL</th>
                                        {admin && <th>TOKO</th>}
                                        <th>NO. NOTA</th>
                                        <th>{cfg.pihakColumn}</th>
                                        <th>ITEM</th>
                                        <th className="num">TOTAL</th>
                                        <th className="act">AKSI</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedRows.map((row) => (
                                        <tr key={row.id}>
                                            <td data-label="Tanggal" className="trx-col-tgl">{formatTanggal(row.tanggal)}</td>
                                            {admin && (
                                                <td data-label="Toko">
                                                    <span className="trx-toko-tag">{row.toko?.kode || '-'}</span>
                                                </td>
                                            )}
                                            <td data-label="No. Nota">
                                                <code className="trx-kode">{row.kode}</code>
                                            </td>
                                            <td data-label={cfg.pihakColumn}>
                                                <strong>{row.pihak_nama}</strong>
                                                {row.pihak_kontak && <small>{row.pihak_kontak}</small>}
                                            </td>
                                            <td data-label="Item" className="trx-col-item">
                                                <ul className="trx-items">
                                                    {(row.items || []).map((item, idx) => (
                                                        <li key={idx}>
                                                            <span className="trx-qty">{item.qty}×</span>
                                                            <span className="trx-item-nama">
                                                                {item.nama}
                                                                {item.kategori && <em>{item.kategori}</em>}
                                                            </span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </td>
                                            <td data-label="Total" className="num">
                                                <strong>{formatRupiah(row.total)}</strong>
                                                <span className="trx-status lunas trx-metode">{row.metode_bayar || 'Tunai'}</span>
                                            </td>
                                            <td className="act">
                                                <div className="trx-actions">
                                                    <IconButton icon="nota" label="Lihat nota" onClick={() => setNota(row)} />
                                                    {jenis === 'penjualan' && (
                                                        <IconButton
                                                            icon="faktur"
                                                            label="Cetak faktur A4"
                                                            variant="primary"
                                                            onClick={() => setFaktur(row)}
                                                        />
                                                    )}
                                                    <IconButton icon="edit" label="Edit" onClick={() => openEdit(row)} />
                                                    {admin && (
                                                        <IconButton
                                                            icon="hapus"
                                                            label="Hapus"
                                                            variant="danger"
                                                            onClick={() => setDeleting(row)}
                                                        />
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr>
                                        <td colSpan={admin ? 5 : 4}>
                                            {meta?.jumlah || 0} transaksi · {meta?.qty || 0} item
                                        </td>
                                        <td className="num">
                                            <strong>{formatRupiah(meta?.total)}</strong>
                                        </td>
                                        <td />
                                    </tr>
                                </tfoot>
                            </table>
                        </div>

                        <Pagination {...paging.props} label="transaksi" />
                    </>
                )}
            </section>

            {/* ===================== FORM MODAL ===================== */}
            {showForm && (
                <div
                    className="admin-modal-overlay"
                    onClick={(e) => e.target === e.currentTarget && closeForm()}
                >
                    <div className="admin-modal trx-modal">
                        <button type="button" className="modal-close" onClick={closeForm} aria-label="Tutup">
                            ×
                        </button>

                        <span className="modal-kicker">
                            // {editing ? `EDIT ${editing.kode}` : cfg.addLabel}
                        </span>
                        <h2>{editing ? `EDIT ${cfg.title}` : cfg.addLabel}</h2>

                        {formError && (
                            <div className="admin-error">
                                <span>!</span>
                                {formError}
                            </div>
                        )}

                        <form onSubmit={handleSubmit}>
                            <div className="trx-form-grid trx-form-grid-head">
                                <div className="form-group">
                                    <label htmlFor="trx-toko">TOKO</label>
                                    {admin && !editing ? (
                                        <select
                                            id="trx-toko"
                                            value={form.toko_id}
                                            onChange={(e) => setField('toko_id', e.target.value)}
                                            required
                                        >
                                            <option value="">Pilih toko</option>
                                            {lokasiForm.map((t) => (
                                                <option key={t.id} value={t.id}>{t.nama}</option>
                                            ))}
                                        </select>
                                    ) : (
                                        <input
                                            id="trx-toko"
                                            type="text"
                                            value={
                                                (editing?.toko?.nama) ||
                                                tokos.find((t) => String(t.id) === String(form.toko_id))?.nama ||
                                                user?.toko?.nama ||
                                                '-'
                                            }
                                            disabled
                                        />
                                    )}
                                </div>

                                <div className="form-group">
                                    <label htmlFor="trx-tanggal">TANGGAL</label>
                                    <input
                                        id="trx-tanggal"
                                        type="date"
                                        value={form.tanggal}
                                        onChange={(e) => setField('tanggal', e.target.value)}
                                        disabled={!admin}
                                        title={!admin ? 'Karyawan hanya bisa mencatat transaksi hari ini' : undefined}
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label htmlFor="trx-pihak">{cfg.pihakLabel}</label>
                                    <input
                                        id="trx-pihak"
                                        type="text"
                                        value={form.pihak_nama}
                                        onChange={(e) => setField('pihak_nama', e.target.value)}
                                        placeholder={cfg.pihakPlaceholder}
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label htmlFor="trx-kontak">NO. HP / WA</label>
                                    <input
                                        id="trx-kontak"
                                        type="tel"
                                        value={form.pihak_kontak}
                                        onChange={(e) => setField('pihak_kontak', e.target.value)}
                                        placeholder="08xxxxxxxxxx"
                                    />
                                </div>
                            </div>

                            {/* ITEMS */}
                            <div className="trx-items-editor">
                                <div className="trx-items-head">
                                    <span>ITEM</span>
                                    <span>KATEGORI</span>
                                    <span>SATUAN</span>
                                    <span>QTY</span>
                                    <span>HARGA SATUAN</span>
                                    <span />
                                </div>

                                {form.items.map((item, index) => (
                                    <div className="trx-item-row" key={index}>
                                        <div className="trx-item-name">
                                            <input
                                                type="text"
                                                value={item.nama}
                                                onChange={(e) => {
                                                    setItem(index, 'nama', e.target.value);
                                                    setSuggestFor(index);
                                                }}
                                                onFocus={() => setSuggestFor(index)}
                                                onBlur={() => setTimeout(() => setSuggestFor((v) => (v === index ? null : v)), 150)}
                                                placeholder={jenis === 'penjualan' ? 'Ketik / pilih barang dari stok' : 'Ketik / pilih barang, atau barang baru'}
                                                aria-label="Nama item"
                                                autoComplete="off"
                                                required
                                            />

                                            {(() => {
                                                const b = findBarang(item);
                                                if (!form.toko_id || !item.nama) return null;
                                                if (tanpaStok(item.kategori)) {
                                                    return <small className="trx-stok-hint">Jasa · tanpa stok</small>;
                                                }
                                                const qty = stokDi(b, form.toko_id);
                                                const kurang = jenis === 'penjualan' && qty < Number(item.qty || 0);
                                                return (
                                                    <small className={`trx-stok-hint ${kurang ? 'kurang' : ''}`}>
                                                        {b ? `Stok toko: ${formatAngka(qty)}` : jenis === 'pembelian' ? 'Barang baru' : 'Belum ada di stok'}
                                                    </small>
                                                );
                                            })()}

                                            {suggestFor === index && (() => {
                                                const q = String(item.nama).trim().toLowerCase();
                                                const list = barangs
                                                    .filter((b) => !q || b.nama.toLowerCase().includes(q))
                                                    .map((b) => ({ ...b, qtyToko: barangTanpaStok(b) ? Infinity : stokDi(b, form.toko_id) }))
                                                    .sort((a, b) => b.qtyToko - a.qtyToko)
                                                    .slice(0, 8);
                                                if (list.length === 0) return null;
                                                return (
                                                    <ul className="trx-suggest">
                                                        {list.map((b) => (
                                                            <li key={b.id}>
                                                                <button
                                                                    type="button"
                                                                    onMouseDown={(e) => e.preventDefault()}
                                                                    onClick={() => pickBarang(index, b)}
                                                                >
                                                                    {b.gambar ? <img className="trx-suggest-img" src={b.gambar} alt="" /> : <i className="trx-suggest-img" />}
                                                                    <span>
                                                                        <strong>{b.nama}</strong>
                                                                        <small>
                                                                            {[b.kategori, b.kondisi].filter(Boolean).join(' · ')}
                                                                            {(jenis === 'penjualan' ? b.harga_jual_terakhir : b.harga_beli_terakhir)
                                                                                ? ` · ${formatRupiah(jenis === 'penjualan' ? b.harga_jual_terakhir : b.harga_beli_terakhir)}`
                                                                                : ''}
                                                                        </small>
                                                                    </span>
                                                                    {barangTanpaStok(b) ? (
                                                                        <em className="jasa">jasa</em>
                                                                    ) : (
                                                                        <em className={b.qtyToko > 0 ? 'ada' : 'habis'}>
                                                                            {b.qtyToko > 0 ? `stok ${formatAngka(b.qtyToko)}` : 'habis'}
                                                                        </em>
                                                                    )}
                                                                </button>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                );
                                            })()}
                                        </div>
                                        <select
                                            value={item.kategori}
                                            onChange={(e) => setItem(index, 'kategori', e.target.value)}
                                            aria-label="Kategori"
                                        >
                                            {KATEGORI.map((k) => (
                                                <option key={k} value={k}>{k}</option>
                                            ))}
                                        </select>
                                        <select
                                            value={item.kondisi}
                                            onChange={(e) => setItem(index, 'kondisi', e.target.value)}
                                            aria-label="Satuan"
                                        >
                                            {KONDISI.map((k) => (
                                                <option key={k} value={k}>{k}</option>
                                            ))}
                                        </select>
                                        <input
                                            type="number"
                                            min="1"
                                            value={item.qty}
                                            onChange={(e) => setItem(index, 'qty', e.target.value)}
                                            aria-label="Jumlah"
                                            required
                                        />
                                        <input
                                            type="number"
                                            min="0"
                                            step="1"
                                            value={item.harga}
                                            onChange={(e) => setItem(index, 'harga', e.target.value)}
                                            placeholder="0"
                                            aria-label="Harga satuan"
                                            required
                                        />
                                        <button
                                            type="button"
                                            className="trx-item-remove"
                                            onClick={() => removeItem(index)}
                                            disabled={form.items.length === 1}
                                            aria-label="Hapus item"
                                        >
                                            ×
                                        </button>
                                    </div>
                                ))}

                                <button type="button" className="trx-add-item" onClick={addItem}>
                                    + TAMBAH ITEM
                                </button>
                            </div>

                            <div className="trx-form-grid trx-form-grid-pay">
                                <div className="form-group">
                                    <label htmlFor="trx-diskon">DISKON (Rp)</label>
                                    <input
                                        id="trx-diskon"
                                        type="number"
                                        min="0"
                                        step="1"
                                        value={form.diskon}
                                        onChange={(e) => setField('diskon', e.target.value)}
                                        placeholder="0"
                                    />
                                </div>

                                <div className="form-group">
                                    <label htmlFor="trx-metode">METODE BAYAR</label>
                                    <select
                                        id="trx-metode"
                                        value={form.metode_bayar}
                                        onChange={(e) => setField('metode_bayar', e.target.value)}
                                    >
                                        {METODE.map((m) => (
                                            <option key={m} value={m}>{m}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="form-group">
                                    <label htmlFor="trx-catatan">CATATAN</label>
                                    <input
                                        id="trx-catatan"
                                        type="text"
                                        value={form.catatan}
                                        onChange={(e) => setField('catatan', e.target.value)}
                                        placeholder="Contoh: titip ambil besok"
                                    />
                                </div>
                            </div>

                            <div className="trx-form-footer">
                                <div className="trx-total-box">
                                    <div className="trx-total-detail">
                                        <span>Subtotal {formatRupiah(subtotal)}</span>
                                        {diskon > 0 && <span>Diskon −{formatRupiah(diskon)}</span>}
                                    </div>
                                    <div className="grand">
                                        <span>TOTAL</span>
                                        <strong>{formatRupiah(total)}</strong>
                                    </div>
                                </div>

                                <button type="submit" className="btn-primary modal-submit" disabled={saving}>
                                    {saving ? 'MENYIMPAN...' : editing ? 'SIMPAN PERUBAHAN' : `SIMPAN ${cfg.title}`}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ===================== NOTA MODAL ===================== */}
            {nota && (
                <div
                    className="admin-modal-overlay trx-nota-overlay"
                    onClick={(e) => e.target === e.currentTarget && setNota(null)}
                >
                    <div className="trx-nota-wrap">
                        <div className="trx-nota" id="trx-nota-print">
                            <div className="trx-nota-brand">
                                <img className="trx-nota-logo" src="/logo-tokoku.png" alt="" />
                                <h3>{(nota.toko?.nama || 'Tokoku').toUpperCase()}</h3>
                                {nota.toko?.alamat && <p>{nota.toko.alamat}</p>}
                                {nota.toko?.telepon && <p>WA {nota.toko.telepon}</p>}
                            </div>

                            <div className="trx-nota-meta">
                                <div>
                                    <span>{jenis === 'penjualan' ? 'NOTA PENJUALAN' : 'BUKTI PEMBELIAN'}</span>
                                    <strong>{nota.kode}</strong>
                                </div>
                                <div>
                                    <span>TANGGAL</span>
                                    <strong>{formatTanggal(nota.tanggal)}</strong>
                                </div>
                                <div>
                                    <span>{cfg.pihakColumn}</span>
                                    <div className="trx-nota-who">
                                        <strong>{nota.pihak_nama}</strong>
                                        {nota.pihak_kontak && <small>{nota.pihak_kontak}</small>}
                                    </div>
                                </div>
                            </div>

                            <table className="trx-nota-items">
                                <tbody>
                                    {(nota.items || []).map((item, idx) => (
                                        <tr key={idx}>
                                            <td>
                                                {item.nama}
                                                <small>
                                                    {item.qty} × {formatRupiah(item.harga)}
                                                    {item.kondisi ? ` · ${item.kondisi}` : ''}
                                                </small>
                                            </td>
                                            <td className="num">{formatRupiah(item.qty * item.harga)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            <div className="trx-nota-total">
                                {nota.diskon > 0 && (
                                    <div><span>Diskon</span><span>−{formatRupiah(nota.diskon)}</span></div>
                                )}
                                <div className="grand"><span>TOTAL</span><span>{formatRupiah(nota.total)}</span></div>
                                <div><span>Pembayaran</span><span>{nota.metode_bayar || 'Tunai'}</span></div>
                                <div className="trx-nota-stamp lunas">LUNAS</div>
                            </div>

                            {nota.catatan && <p className="trx-nota-note">{nota.catatan}</p>}

                            <p className="trx-nota-thanks">
                                {jenis === 'penjualan'
                                    ? nota.toko?.catatan_nota || 'Terima kasih sudah berbelanja!'
                                    : 'Bukti barang masuk · Tokoku'}
                            </p>
                        </div>

                        <div className="trx-nota-actions">
                            <button type="button" onClick={() => window.print()}>
                                CETAK NOTA
                            </button>
                            {jenis === 'penjualan' && (
                                <button
                                    type="button"
                                    className="faktur-btn"
                                    onClick={() => {
                                        setFaktur(nota);
                                        setNota(null);
                                    }}
                                >
                                    FAKTUR A4
                                </button>
                            )}
                            {notaWaLink(nota) && (
                                <a href={notaWaLink(nota)} target="_blank" rel="noopener noreferrer">
                                    KIRIM KE WA
                                </a>
                            )}
                            <button type="button" className="ghost" onClick={() => setNota(null)}>
                                TUTUP
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================== FAKTUR MODAL ===================== */}
            {faktur && (
                <div
                    className="admin-modal-overlay faktur-overlay"
                    onClick={(e) => e.target === e.currentTarget && setFaktur(null)}
                >
                    <div className="faktur-wrap">
                        <div className="faktur-toolbar">
                            <strong>Faktur {faktur.kode}</strong>
                            <div>
                                <button type="button" className="faktur-print" onClick={() => window.print()}>
                                    CETAK FAKTUR
                                </button>
                                <button type="button" className="ghost" onClick={() => setFaktur(null)}>
                                    TUTUP
                                </button>
                            </div>
                        </div>

                        <div className="faktur-paper">
                            <FakturPenjualan data={faktur} />
                        </div>
                    </div>
                </div>
            )}

            {/* ===================== DELETE MODAL ===================== */}
            {deleting && (
                <div
                    className="admin-modal-overlay"
                    onClick={(e) => e.target === e.currentTarget && !deletingBusy && setDeleting(null)}
                >
                    <div className="admin-modal delete-modal">
                        <button
                            type="button"
                            className="modal-close"
                            onClick={() => setDeleting(null)}
                            aria-label="Tutup"
                        >
                            ×
                        </button>

                        <span className="modal-kicker danger-text">// PERINGATAN</span>
                        <h2>HAPUS TRANSAKSI?</h2>
                        <p className="delete-message">Anda akan menghapus:</p>
                        <strong className="delete-game-name">
                            {deleting.kode} · {deleting.pihak_nama}
                        </strong>
                        <p className="delete-warning">
                            Transaksi senilai {formatRupiah(deleting.total)} akan dihapus permanen.
                        </p>

                        <div className="delete-actions">
                            <button type="button" onClick={() => setDeleting(null)} disabled={deletingBusy}>
                                BATAL
                            </button>
                            <button type="button" className="danger" onClick={handleDelete} disabled={deletingBusy}>
                                {deletingBusy ? 'MENGHAPUS...' : 'HAPUS'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}

export default AdminTransaksi;
