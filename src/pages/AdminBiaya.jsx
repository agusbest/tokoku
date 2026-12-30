import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminNavbar from '../components/AdminNavbar';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';
import IconButton from '../components/IconButton';
import Loader from '../components/Loader';
import useCurrentUser from '../hooks/useCurrentUser';
import { createBiaya, deleteBiaya, getBiayas, getTokos, logout, updateBiaya, uploadImage } from '../services/api';
import { KATEGORI_BIAYA, METODE_BAYAR } from '../constants';
import { exportExcel, formatAngka, formatRupiah, todayJakarta } from '../utils';
import KuotaDemo from '../components/KuotaDemo';
import { getKuota } from '../services/demo';

/*
 * Biaya operasional: gaji, sewa, listrik, bensin, plastik, iklan, dll.
 * Biaya mengurangi laba di Laporan Keuangan.
 * - Admin    : semua toko, bisa pilih periode, hapus & ekspor.
 * - Karyawan : catat biaya hari ini di tokonya (mis. beli plastik, bensin).
 */


const IKON = {
    'Gaji Karyawan': '👥',
    'Sewa Tempat': '🏠',
    'Listrik & Air': '💡',
    'Internet & Pulsa': '📶',
    'Transportasi & Ongkir': '🚚',
    'Kemasan & Plastik': '🛍️',
    'Promosi & Iklan': '📣',
    'Perawatan & Perbaikan': '🔧',
    'Pajak & Retribusi': '🧾',
    'Lain-lain': '📌',
};

const awalBulan = () => `${todayJakarta().slice(0, 8)}01`;

const formatTanggal = (v) =>
    v ? new Date(`${v}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

const emptyForm = (tokoId = '') => ({
    tanggal: todayJakarta(),
    toko_id: tokoId,
    kategori: KATEGORI_BIAYA[0],
    keterangan: '',
    jumlah: '',
    metode_bayar: 'Tunai',
    bukti: '',
});

export default function AdminBiaya() {
    const user = useCurrentUser();
    const admin = user?.role === 'admin';
    const [searchParams, setSearchParams] = useSearchParams();

    const [rows, setRows] = useState([]);
    const [meta, setMeta] = useState(null);
    const [tokos, setTokos] = useState([]);
    const [search, setSearch] = useState('');
    const [kategori, setKategori] = useState('');
    const [tokoFilter, setTokoFilter] = useState('');
    const [dari, setDari] = useState(awalBulan());
    const [sampai, setSampai] = useState(todayJakarta());

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const [form, setForm] = useState(null);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [formError, setFormError] = useState('');
    const [preview, setPreview] = useState(null);
    const [exporting, setExporting] = useState(false);

    const load = useCallback(async () => {
        try {
            setError('');
            const res = await getBiayas({ search, kategori, toko_id: tokoFilter, dari, sampai });
            setRows(res.data || []);
            setMeta(res.meta || null);
        } catch (err) {
            setError(err.message || 'Gagal memuat biaya.');
        } finally {
            setLoading(false);
        }
    }, [search, kategori, tokoFilter, dari, sampai]);

    const firstLoad = useRef(true);
    useEffect(() => {
        const t = setTimeout(load, firstLoad.current ? 0 : 250);
        firstLoad.current = false;
        return () => clearTimeout(t);
    }, [load]);

    useEffect(() => {
        getTokos()
            .then((r) => setTokos(r.data || []))
            .catch(() => setTokos([]));
    }, []);

    const flash = (msg) => {
        setSuccess(msg);
        setTimeout(() => setSuccess(''), 4000);
    };

    const openCreate = useCallback(() => {
        if (getKuota('biaya').penuh) return;
        setEditing(null);
        setForm(emptyForm(admin ? '' : String(user?.toko_id || '')));
        setFormError('');
    }, [admin, user?.toko_id]);

    // Dari dashboard: /admin/biaya?baru=1 langsung buka form
    useEffect(() => {
        if (searchParams.get('baru') === '1' && user) {
            openCreate();
            setSearchParams({}, { replace: true });
        }
    }, [searchParams, user, openCreate, setSearchParams]);

    const openEdit = (row) => {
        setEditing(row);
        setForm({
            tanggal: row.tanggal,
            toko_id: row.toko_id ? String(row.toko_id) : '',
            kategori: row.kategori,
            keterangan: row.keterangan || '',
            jumlah: row.jumlah,
            metode_bayar: row.metode_bayar || 'Tunai',
            bukti: row.bukti || '',
        });
        setFormError('');
    };

    const pilihBukti = async (file) => {
        if (!file) return;
        try {
            setUploading(true);
            setFormError('');
            const res = await uploadImage(file, 'bukti');
            setForm((f) => ({ ...f, bukti: res.path }));
        } catch (err) {
            setFormError(err.message);
        } finally {
            setUploading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            setSaving(true);
            setFormError('');
            const res = editing ? await updateBiaya(editing.id, form) : await createBiaya(form);
            setForm(null);
            setEditing(null);
            flash(res.message);
            await load();
        } catch (err) {
            setFormError(err.message || 'Gagal menyimpan biaya.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (row) => {
        if (!window.confirm(`Hapus biaya ${row.kode} (${formatRupiah(row.jumlah)})?`)) return;
        try {
            const res = await deleteBiaya(row.id);
            flash(res.message);
            await load();
        } catch (err) {
            setError(err.message);
        }
    };

    const handleLogout = async () => {
        try {
            await logout();
        } finally {
            window.location.href = '/login';
        }
    };

    const setPeriode = (key) => {
        const today = todayJakarta();
        if (key === 'hari') {
            setDari(today);
            setSampai(today);
        } else if (key === 'bulan') {
            setDari(awalBulan());
            setSampai(today);
        } else {
            setDari('');
            setSampai('');
        }
    };

    const periodeAktif =
        dari === todayJakarta() && sampai === todayJakarta()
            ? 'hari'
            : dari === awalBulan() && sampai === todayJakarta()
              ? 'bulan'
              : !dari && !sampai
                ? 'semua'
                : '';

    const exportXlsx = async () => {
        try {
            setExporting(true);
            const data = rows.map((r) => ({
                tanggal: r.tanggal,
                kode: r.kode,
                toko: r.toko?.nama || 'Umum (semua toko)',
                kategori: r.kategori,
                keterangan: r.keterangan,
                metode: r.metode_bayar,
                jumlah: Number(r.jumlah || 0),
                oleh: r.user?.name || '',
            }));
            await exportExcel(`biaya-${dari || 'awal'}-sd-${sampai || 'akhir'}`, [
                {
                    name: 'Biaya Operasional',
                    columns: [
                        { header: 'Tanggal', key: 'tanggal', width: 12 },
                        { header: 'No. Biaya', key: 'kode', width: 18 },
                        { header: 'Toko', key: 'toko', width: 24 },
                        { header: 'Kategori', key: 'kategori', width: 22 },
                        { header: 'Keterangan', key: 'keterangan', width: 34 },
                        { header: 'Pembayaran', key: 'metode', width: 13 },
                        { header: 'Jumlah', key: 'jumlah', width: 16, type: 'rupiah' },
                        { header: 'Dicatat oleh', key: 'oleh', width: 18 },
                    ],
                    rows: data,
                    totals: { tanggal: 'TOTAL', jumlah: data.reduce((s, r) => s + r.jumlah, 0) },
                },
                {
                    name: 'Per Kategori',
                    columns: [
                        { header: 'Kategori', key: 'kategori', width: 26 },
                        { header: 'Total', key: 'total', width: 18, type: 'rupiah' },
                    ],
                    rows: meta?.per_kategori || [],
                    totals: { kategori: 'TOTAL', total: meta?.total || 0 },
                },
            ]);
        } catch {
            setError('Gagal membuat file Excel.');
        } finally {
            setExporting(false);
        }
    };

    const paging = usePagination(rows, { perPage: 10, resetKey: `${search}|${kategori}|${tokoFilter}|${dari}|${sampai}` });
    const pageRows = paging.rows;
    const maxKat = Math.max(1, ...(meta?.per_kategori || []).map((k) => k.total));

    const kuota = getKuota('biaya');

    return (
        <main className="admin-page trx-page trx-biaya">
            <AdminNavbar onLogout={handleLogout} />

            <section className="admin-container">
                <div className="admin-heading">
                    <div>
                        <span>// PENGELUARAN</span>
                        <h2>BIAYA OPERASIONAL</h2>
                        <p>
                            {admin
                                ? 'Catat semua pengeluaran di luar belanja barang: gaji, sewa, listrik, bensin, plastik, iklan. Biaya ini otomatis mengurangi laba di Laporan Keuangan.'
                                : `Catat pengeluaran hari ini di ${user?.toko?.nama || 'toko Anda'}, misalnya beli plastik atau bensin antar barang.`}
                        </p>
                    </div>
                    <button type="button" className="btn-primary" onClick={openCreate} disabled={kuota.penuh}>
                        + CATAT BIAYA
                    </button>
                </div>

                <KuotaDemo nama="biaya" kuota={kuota} />

                {success && (
                    <div className="admin-success">
                        <span className="admin-success-icon">✓</span>
                        <span>{success}</span>
                    </div>
                )}

                <div className="by-top">
                    <div className="trx-card is-current by-total">
                        <span className="trx-card-label">TOTAL BIAYA</span>
                        <strong>{formatRupiah(meta?.total)}</strong>
                        <small>{formatAngka(meta?.jumlah)} catatan pengeluaran</small>
                    </div>

                    <div className="by-kat">
                        <span className="by-kat-title">Biaya terbesar per kategori</span>
                        {(meta?.per_kategori || []).length === 0 ? (
                            <p className="dash-empty">Belum ada biaya di periode ini.</p>
                        ) : (
                            <ul>
                                {meta.per_kategori.slice(0, 5).map((k) => (
                                    <li key={k.kategori}>
                                        <button type="button" onClick={() => setKategori(kategori === k.kategori ? '' : k.kategori)} className={kategori === k.kategori ? 'active' : ''}>
                                            <span className="by-kat-name">
                                                {IKON[k.kategori] || '📌'} {k.kategori}
                                            </span>
                                            <span className="by-bar">
                                                <i style={{ width: `${(k.total / maxKat) * 100}%` }} />
                                            </span>
                                            <b>{formatRupiah(k.total)}</b>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                <div className="trx-toolbar">
                    <div className="admin-search">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                            <path d="M16 16l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        </svg>
                        <input type="search" placeholder="CARI KETERANGAN..." value={search} onChange={(e) => setSearch(e.target.value)} />
                    </div>

                    <div className="admin-filter">
                        <select value={kategori} onChange={(e) => setKategori(e.target.value)} aria-label="Filter kategori">
                            <option value="">SEMUA KATEGORI</option>
                            {KATEGORI_BIAYA.map((k) => (
                                <option key={k} value={k}>{k.toUpperCase()}</option>
                            ))}
                        </select>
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

                    {admin && (
                        <>
                            <div className="trx-periode">
                                {[
                                    ['hari', 'HARI INI'],
                                    ['bulan', 'BULAN INI'],
                                    ['semua', 'SEMUA'],
                                ].map(([key, label]) => (
                                    <button key={key} type="button" className={periodeAktif === key ? 'active' : ''} onClick={() => setPeriode(key)}>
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
                            <button type="button" className="trx-export" onClick={exportXlsx} disabled={!rows.length || exporting}>
                                {exporting ? 'MENYIAPKAN...' : 'EKSPOR EXCEL'}
                            </button>
                        </>
                    )}
                </div>

                {error && (
                    <div className="admin-error">
                        <span>!</span>
                        {error}
                    </div>
                )}

                {loading ? (
                    <Loader text="Memuat biaya..." variant="dual" />
                ) : rows.length === 0 ? (
                    <div className="admin-state admin-empty">
                        <strong>BELUM ADA BIAYA</strong>
                        <span>Tidak ada pengeluaran di periode / pencarian ini. Klik + CATAT BIAYA untuk mulai.</span>
                    </div>
                ) : (
                    <>
                        <div className="trx-table-wrap">
                            <table className="trx-table">
                                <thead>
                                    <tr>
                                        <th>TANGGAL</th>
                                        {admin && <th>TOKO</th>}
                                        <th>KATEGORI</th>
                                        <th>KETERANGAN</th>
                                        <th className="num">JUMLAH</th>
                                        <th className="act">AKSI</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pageRows.map((row) => (
                                        <tr key={row.id}>
                                            <td data-label="Tanggal" className="trx-col-tgl">
                                                {formatTanggal(row.tanggal)}
                                                <small className="by-kode">{row.kode}</small>
                                            </td>
                                            {admin && (
                                                <td data-label="Toko">
                                                    <span className="trx-toko-tag">{row.toko?.kode || 'UMUM'}</span>
                                                </td>
                                            )}
                                            <td data-label="Kategori">
                                                <span className="by-chip">
                                                    {IKON[row.kategori] || '📌'} {row.kategori}
                                                </span>
                                            </td>
                                            <td data-label="Keterangan">
                                                <strong>{row.keterangan || '-'}</strong>
                                                <small>
                                                    {row.metode_bayar} · {row.user?.name || '-'}
                                                </small>
                                            </td>
                                            <td data-label="Jumlah" className="num">
                                                <strong className="by-amount">{formatRupiah(row.jumlah)}</strong>
                                            </td>
                                            <td className="act">
                                                <div className="trx-actions">
                                                    {row.bukti && <IconButton icon="nota" label="Lihat bukti" onClick={() => setPreview(row)} />}
                                                    <IconButton icon="edit" label="Edit" onClick={() => openEdit(row)} />
                                                    {admin && <IconButton icon="hapus" label="Hapus" variant="danger" onClick={() => handleDelete(row)} />}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr>
                                        <td colSpan={admin ? 4 : 3}>{formatAngka(meta?.jumlah)} catatan</td>
                                        <td className="num">
                                            <strong>{formatRupiah(meta?.total)}</strong>
                                        </td>
                                        <td />
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                        <Pagination {...paging.props} label="catatan biaya" />
                    </>
                )}
            </section>

            {form && (
                <div className="admin-modal-overlay" onClick={(e) => e.target === e.currentTarget && !saving && setForm(null)}>
                    <div className="admin-modal pnl-modal">
                        <button type="button" className="modal-close" onClick={() => setForm(null)} aria-label="Tutup">
                            ×
                        </button>
                        <h2>{editing ? `EDIT ${editing.kode}` : 'CATAT BIAYA'}</h2>

                        {formError && (
                            <div className="admin-error">
                                <span>!</span>
                                {formError}
                            </div>
                        )}

                        <form onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label>KATEGORI BIAYA</label>
                                <div className="by-pick">
                                    {KATEGORI_BIAYA.map((k) => (
                                        <button
                                            type="button"
                                            key={k}
                                            className={form.kategori === k ? 'active' : ''}
                                            onClick={() => setForm({ ...form, kategori: k })}
                                        >
                                            <span>{IKON[k] || '📌'}</span>
                                            {k}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="pnl-grid-2">
                                <div className="form-group">
                                    <label htmlFor="by-jumlah">JUMLAH (Rp)</label>
                                    <input
                                        id="by-jumlah"
                                        type="number"
                                        min="1"
                                        step="1"
                                        inputMode="numeric"
                                        value={form.jumlah}
                                        onChange={(e) => setForm({ ...form, jumlah: e.target.value })}
                                        placeholder="Contoh: 50000"
                                        required
                                        autoFocus
                                    />
                                    {Number(form.jumlah) > 0 && <small className="by-hint">{formatRupiah(form.jumlah)}</small>}
                                </div>
                                <div className="form-group">
                                    <label htmlFor="by-tgl">TANGGAL</label>
                                    <input
                                        id="by-tgl"
                                        type="date"
                                        value={form.tanggal}
                                        onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                                        disabled={!admin}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="by-ket">KETERANGAN</label>
                                <input
                                    id="by-ket"
                                    value={form.keterangan}
                                    onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                                    placeholder="Contoh: Token listrik bulan ini"
                                />
                            </div>

                            <div className="pnl-grid-2">
                                <div className="form-group">
                                    <label htmlFor="by-toko">TOKO</label>
                                    {admin ? (
                                        <select id="by-toko" value={form.toko_id} onChange={(e) => setForm({ ...form, toko_id: e.target.value })}>
                                            <option value="">Umum (semua toko)</option>
                                            {tokos.map((t) => (
                                                <option key={t.id} value={t.id}>{t.nama}</option>
                                            ))}
                                        </select>
                                    ) : (
                                        <input id="by-toko" value={user?.toko?.nama || '-'} disabled />
                                    )}
                                </div>
                                <div className="form-group">
                                    <label htmlFor="by-metode">DIBAYAR DENGAN</label>
                                    <select id="by-metode" value={form.metode_bayar} onChange={(e) => setForm({ ...form, metode_bayar: e.target.value })}>
                                        {METODE_BAYAR.map((m) => (
                                            <option key={m} value={m}>{m}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="brg-photo">
                                <div className="brg-photo-preview small">
                                    {form.bukti ? <img src={form.bukti} alt="Bukti" /> : <span>Foto nota (opsional)</span>}
                                </div>
                                <div className="brg-photo-actions">
                                    <label className="btn-upload">
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={(e) => {
                                                pilihBukti(e.target.files?.[0]);
                                                e.target.value = '';
                                            }}
                                            disabled={uploading}
                                        />
                                        {uploading ? 'MENGUNGGAH...' : form.bukti ? 'GANTI FOTO NOTA' : 'UPLOAD FOTO NOTA'}
                                    </label>
                                    {form.bukti && (
                                        <button type="button" className="btn-link-danger" onClick={() => setForm({ ...form, bukti: '' })}>
                                            Hapus foto
                                        </button>
                                    )}
                                    <small>Simpan foto struk/kuitansi sebagai bukti.</small>
                                </div>
                            </div>

                            <button type="submit" className="btn-primary modal-submit" disabled={saving || uploading}>
                                {saving ? 'MENYIMPAN...' : editing ? 'SIMPAN PERUBAHAN' : 'SIMPAN BIAYA'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {preview && (
                <div className="admin-modal-overlay" onClick={() => setPreview(null)}>
                    <div className="by-preview">
                        <img src={preview.bukti} alt={`Bukti ${preview.kode}`} />
                        <p>
                            {preview.kode} · {preview.kategori} · <b>{formatRupiah(preview.jumlah)}</b>
                        </p>
                    </div>
                </div>
            )}
        </main>
    );
}
