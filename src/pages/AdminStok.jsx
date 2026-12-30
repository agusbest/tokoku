import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminNavbar from '../components/AdminNavbar';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';
import IconButton from '../components/IconButton';
import useCurrentUser from '../hooks/useCurrentUser';
import { getStok, logout, updateStok } from '../services/api';
import { barangTanpaStok, exportExcel, formatAngka, formatRupiah, todayJakarta } from '../utils';

import Loader from '../components/Loader';
import { KATEGORI as SEMUA_KATEGORI, KATEGORI_TANPA_STOK } from '../constants';

// Jasa tidak dihitung stoknya, jadi tidak tampil di sini
const KATEGORI = SEMUA_KATEGORI.filter((k) => !KATEGORI_TANPA_STOK.includes(k));

/*
 * Stok barang per lokasi: Gudang + toko-toko.
 * - Admin    : semua lokasi + total, tanda "perlu kirim", stok awal / koreksi.
 * - Karyawan : stok tokonya saja (lihat).
 * Stok berubah otomatis dari Pembelian (+) dan Penjualan (−).
 */
function AdminStok() {
    const user = useCurrentUser();
    const admin = user?.role === 'admin';

    const [rows, setRows] = useState([]);
    const [tokos, setTokos] = useState([]);
    const [meta, setMeta] = useState(null);
    const [search, setSearch] = useState('');
    const [kategori, setKategori] = useState('');
    const [filter, setFilter] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const [form, setForm] = useState(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');
    const [exporting, setExporting] = useState(false);

    const load = useCallback(async () => {
        try {
            setError('');
            const res = await getStok({ search, kategori });
            setRows((res.data || []).filter((b) => !barangTanpaStok(b)));
            setTokos(res.tokos || []);
            setMeta(res.meta || null);
        } catch (err) {
            setError(err.message || 'Gagal memuat stok.');
        } finally {
            setLoading(false);
        }
    }, [search, kategori]);

    // Langsung muat saat dibuka; jeda hanya saat mengetik di kolom cari
    const firstLoad = useRef(true);
    useEffect(() => {
        const t = setTimeout(load, firstLoad.current ? 0 : 250);
        firstLoad.current = false;
        return () => clearTimeout(t);
    }, [load]);

    const gudangIds = tokos.filter((t) => t.jenis === 'gudang').map((t) => t.id);

    const shown = useMemo(() => {
        if (filter === 'ada') return rows.filter((r) => r.total > 0);
        if (filter === 'kirim') return rows.filter((r) => r.perlu_kirim.length > 0);
        if (filter === 'habis') return rows.filter((r) => r.total <= 0);
        return rows;
    }, [rows, filter]);

    const totalPerToko = useMemo(() => {
        const result = {};
        tokos.forEach((t) => {
            result[t.id] = rows.reduce((sum, r) => sum + Math.max(0, r.stok?.[t.id] || 0), 0);
        });
        return result;
    }, [rows, tokos]);

    const flash = (msg) => {
        setSuccess(msg);
        setTimeout(() => setSuccess(''), 4000);
    };

    // Stok awal / koreksi: pilih barang lalu isi jumlah SAAT INI di tiap lokasi
    const openAtur = (row) => {
        setForm({
            barang_id: row ? String(row.id) : '',
            stok: Object.fromEntries(tokos.map((t) => [t.id, row ? row.stok?.[t.id] ?? 0 : ''])),
        });
        setFormError('');
    };

    const pilihBarang = (id) => {
        const row = rows.find((r) => String(r.id) === String(id));
        setForm({
            barang_id: id,
            stok: Object.fromEntries(tokos.map((t) => [t.id, row ? row.stok?.[t.id] ?? 0 : ''])),
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!form.barang_id) {
            setFormError('Pilih barang dulu.');
            return;
        }

        try {
            setSaving(true);
            setFormError('');
            const res = await updateStok(form.barang_id, {
                stok: Object.fromEntries(
                    Object.entries(form.stok).map(([id, qty]) => [id, qty === '' ? null : Number(qty)])
                ),
            });
            setForm(null);
            flash(res.message);
            await load();
        } catch (err) {
            setFormError(err.message || 'Gagal menyimpan stok.');
        } finally {
            setSaving(false);
        }
    };

    const exportXlsx = async () => {
        const columns = [
            { header: 'Nama Barang', key: 'nama', width: 32 },
            { header: 'Kategori', key: 'kategori', width: 13 },
            { header: 'Satuan', key: 'kondisi', width: 14 },
            ...tokos.map((t) => ({ header: `Stok ${t.nama}`, key: `t${t.id}`, width: 20, type: 'number' })),
            ...(admin ? [{ header: 'Total Stok', key: 'total', width: 11, type: 'number' }] : []),
            { header: 'Stok Minimum', key: 'min', width: 13, type: 'number' },
            { header: 'Perlu Dikirim Ke', key: 'kirim', width: 24 },
            { header: 'Harga Jual', key: 'harga', width: 16, type: 'rupiah' },
        ];

        const data = shown.map((r) => {
            const row = {
                nama: r.nama,
                kategori: r.kategori || '',
                kondisi: r.kondisi || '',
                total: r.total,
                min: r.stok_minimum,
                kirim: r.perlu_kirim.map((id) => tokos.find((t) => t.id === id)?.nama).filter(Boolean).join(', '),
                harga: Number(r.harga_jual_terakhir || 0),
            };
            tokos.forEach((t) => {
                row[`t${t.id}`] = Number(r.stok?.[t.id] || 0);
            });
            return row;
        });

        const totals = { nama: 'TOTAL', total: data.reduce((s, r) => s + Math.max(0, r.total), 0) };
        tokos.forEach((t) => {
            totals[`t${t.id}`] = data.reduce((s, r) => s + Math.max(0, r[`t${t.id}`]), 0);
        });

        try {
            setExporting(true);
            await exportExcel(`stok-barang-${todayJakarta()}`, [{ name: 'Stok Barang', columns, rows: data, totals }]);
        } catch (err) {
            console.error(err);
            setError('Gagal membuat file Excel.');
        } finally {
            setExporting(false);
        }
    };

    const handleLogout = async () => {
        try {
            await logout();
        } finally {
            window.location.href = '/login';
        }
    };

    const qtyClass = (q, min) => (q <= 0 ? 'habis' : q < Math.max(1, min) ? 'tipis' : 'ada');
    const totalGudang = gudangIds.reduce((s, id) => s + (totalPerToko[id] || 0), 0);

    // 10 baris per halaman (bisa diubah), kembali ke halaman 1 saat cari / filter berubah
    const paging = usePagination(shown, { perPage: 10, resetKey: `${search}|${kategori}|${filter}` });
    const pageRows = paging.rows;

    return (
        <main className="admin-page">
            <AdminNavbar onLogout={handleLogout} />

            <section className="admin-container">
                <div className="admin-heading">
                    <div>
                        <span>{admin ? '// STOK SEMUA LOKASI' : '// STOK TOKO'}</span>
                        <h2>STOK BARANG</h2>
                        <p>
                            {admin
                                ? 'Stok di gudang dan tiap toko. Bertambah dari Pembelian, berkurang dari Penjualan. Kategori Jasa tidak dihitung stoknya.'
                                : `Stok di ${user?.toko?.nama || 'toko Anda'}. Barang yang hampir habis perlu segera dibeli lagi.`}
                        </p>
                    </div>

                    {admin && (
                        <div className="stk-head-actions">
                            <button type="button" className="btn-primary" onClick={() => openAtur(null)}>
                                + STOK AWAL / KOREKSI
                            </button>
                        </div>
                    )}
                </div>

                {success && (
                    <div className="admin-success">
                        <span className="admin-success-icon">✓</span>
                        <span>{success}</span>
                    </div>
                )}

                <div className="dash-stats">
                    <div className="dash-stat jual">
                        <span>Total unit {admin ? '(semua lokasi)' : ''}</span>
                        <strong>{formatAngka(meta?.total_unit)} unit</strong>
                        <small>{formatAngka(meta?.jenis_barang)} jenis barang</small>
                    </div>
                    {admin && gudangIds.length > 0 && (
                        <div className="dash-stat">
                            <span>Di Gudang Pusat</span>
                            <strong>{formatAngka(totalGudang)} unit</strong>
                            <small>Siap dikirim ke toko</small>
                        </div>
                    )}
                    <button
                        type="button"
                        className={`dash-stat stk-filter-card ${filter === 'kirim' ? 'active' : ''}`}
                        onClick={() => setFilter(filter === 'kirim' ? '' : 'kirim')}
                    >
                        <span>{admin ? 'Perlu dikirim ke toko' : 'Hampir habis'}</span>
                        <strong className={meta?.perlu_kirim ? 'neg' : ''}>{meta?.perlu_kirim || 0} barang</strong>
                        <small>Di bawah stok minimum</small>
                    </button>
                    <button
                        type="button"
                        className={`dash-stat stk-filter-card ${filter === 'habis' ? 'active' : ''}`}
                        onClick={() => setFilter(filter === 'habis' ? '' : 'habis')}
                    >
                        <span>Stok habis</span>
                        <strong className={meta?.habis ? 'neg' : ''}>{meta?.habis || 0} barang</strong>
                        <small>{admin ? 'Perlu dibeli lagi' : 'Kosong di toko'}</small>
                    </button>
                </div>

                <div className="trx-toolbar">
                    <div className="admin-search">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                            <path d="M16 16l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                        </svg>
                        <input type="search" placeholder="CARI BARANG..." value={search} onChange={(e) => setSearch(e.target.value)} />
                    </div>

                    <div className="admin-filter">
                        <select value={kategori} onChange={(e) => setKategori(e.target.value)}>
                            <option value="">SEMUA KATEGORI</option>
                            {KATEGORI.map((k) => (
                                <option key={k} value={k}>{k.toUpperCase()}</option>
                            ))}
                        </select>
                    </div>

                    <div className="admin-filter">
                        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
                            <option value="">SEMUA BARANG</option>
                            <option value="ada">YANG ADA STOK</option>
                            <option value="kirim">{admin ? 'PERLU DIKIRIM' : 'HAMPIR HABIS'}</option>
                            <option value="habis">STOK HABIS</option>
                        </select>
                    </div>

                    <button type="button" className="trx-export" onClick={exportXlsx} disabled={shown.length === 0 || exporting}>
                        {exporting ? 'MENYIAPKAN...' : 'EKSPOR EXCEL'}
                    </button>
                </div>

                {error && (
                    <div className="admin-error">
                        <span>!</span>
                        {error}
                    </div>
                )}

                {loading ? (
                    <Loader text="Memuat stok..." variant="dual" />
                ) : shown.length === 0 ? (
                    <div className="admin-state admin-empty">
                        <strong>TIDAK ADA BARANG</strong>
                        <span>
                            {admin ? 'Tambah barang di menu Barang, lalu isi stok lewat Pembelian atau Stok Awal.' : 'Belum ada stok di toko ini.'}
                        </span>
                    </div>
                ) : (
                    <div className="trx-table-wrap">
                        <table className="trx-table">
                            <thead>
                                <tr>
                                    <th>BARANG</th>
                                    {tokos.map((t) => (
                                        <th className={`num ${t.jenis === 'gudang' ? 'stk-col-gudang' : ''}`} key={t.id} title={t.nama}>
                                            {admin ? (t.jenis === 'gudang' ? 'GUDANG' : t.kode) : 'STOK'}
                                        </th>
                                    ))}
                                    {admin && <th className="num">TOTAL</th>}
                                    <th className="num">MIN.</th>
                                    <th>KETERANGAN</th>
                                    {admin && <th className="act">AKSI</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {pageRows.map((row) => (
                                    <tr key={row.id} className={row.is_active ? '' : 'stk-row-off'}>
                                        <td data-label="Barang">
                                            <div className="brg-cell">
                                                {row.gambar ? (
                                                    <img src={row.gambar} alt="" className="brg-thumb" />
                                                ) : (
                                                    <span className="brg-thumb brg-thumb-empty">{row.nama.slice(0, 1)}</span>
                                                )}
                                                <span>
                                                    <strong>{row.nama}</strong>
                                                    <small>
                                                        {[row.kategori, row.kondisi].filter(Boolean).join(' · ')}
                                                        {row.harga_jual_terakhir ? ` · ${formatRupiah(row.harga_jual_terakhir)}` : ''}
                                                    </small>
                                                </span>
                                            </div>
                                        </td>
                                        {tokos.map((t) => {
                                            const q = row.stok?.[t.id] || 0;
                                            const gudang = t.jenis === 'gudang';
                                            return (
                                                <td className={`num ${gudang ? 'stk-col-gudang' : ''}`} data-label={t.nama} key={t.id}>
                                                    <span className={`pnl-qty ${gudang ? (q > 0 ? 'ada' : 'habis') : qtyClass(q, row.stok_minimum)}`}>
                                                        {formatAngka(q)}
                                                    </span>
                                                </td>
                                            );
                                        })}
                                        {admin && (
                                            <td className="num" data-label="Total"><strong>{formatAngka(row.total)}</strong></td>
                                        )}
                                        <td className="num" data-label="Minimum">{row.stok_minimum}</td>
                                        <td data-label="Keterangan">
                                            {!row.is_active ? (
                                                <span className="pnl-muted">Nonaktif</span>
                                            ) : row.perlu_kirim.length > 0 ? (
                                                <span className="stk-warn">
                                                    {admin
                                                        ? `Perlu kirim ke ${row.perlu_kirim.map((id) => tokos.find((t) => t.id === id)?.kode).join(', ')}`
                                                        : 'Hampir habis'}
                                                </span>
                                            ) : (
                                                <span className="stk-ok">Aman</span>
                                            )}
                                        </td>
                                        {admin && (
                                            <td className="act">
                                                <div className="trx-actions">
                                                    <IconButton icon="atur" label="Atur stok" onClick={() => openAtur(row)} />
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <Pagination {...paging.props} label="barang" />
            </section>

            {form && (
                <div className="admin-modal-overlay" onClick={(e) => e.target === e.currentTarget && !saving && setForm(null)}>
                    <div className="admin-modal pnl-modal">
                        <button type="button" className="modal-close" onClick={() => setForm(null)} aria-label="Tutup">×</button>
                        <h2>STOK AWAL / KOREKSI</h2>
                        <p className="modal-description">
                            Isi jumlah stok <b>saat ini</b> di setiap lokasi, misalnya saat pertama memakai aplikasi atau setelah hitung fisik.
                            Untuk barang baru, tambahkan dulu di menu <Link to="/admin/barang">Barang</Link>.
                        </p>

                        {formError && (
                            <div className="admin-error">
                                <span>!</span>
                                {formError}
                            </div>
                        )}

                        <form onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label htmlFor="stk-barang">BARANG</label>
                                <select id="stk-barang" value={form.barang_id} onChange={(e) => pilihBarang(e.target.value)} required>
                                    <option value="">Pilih barang</option>
                                    {rows.map((r) => (
                                        <option key={r.id} value={r.id}>
                                            {r.nama}{r.kondisi ? ` (${r.kondisi})` : ''}{r.kategori ? ` · ${r.kategori}` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="pnl-stok-inputs">
                                {tokos.map((t) => (
                                    <div className="form-group" key={t.id}>
                                        <label htmlFor={`stk-${t.id}`}>STOK {t.nama.toUpperCase()}</label>
                                        <input
                                            id={`stk-${t.id}`}
                                            type="number"
                                            min="0"
                                            value={form.stok[t.id] ?? ''}
                                            onChange={(e) => setForm({ ...form, stok: { ...form.stok, [t.id]: e.target.value } })}
                                            placeholder="0"
                                        />
                                    </div>
                                ))}
                            </div>

                            <button type="submit" className="btn-primary modal-submit" disabled={saving}>
                                {saving ? 'MENYIMPAN...' : 'SIMPAN STOK'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </main>
    );
}

export default AdminStok;
