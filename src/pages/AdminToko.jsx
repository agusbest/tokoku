import { useCallback, useEffect, useState } from 'react';
import AdminNavbar from '../components/AdminNavbar';
import IconButton from '../components/IconButton';
import { createToko, deleteToko, getTokos, logout, updateToko } from '../services/api';

import Loader from '../components/Loader';
import DataPanel from '../components/DataPanel';
const emptyForm = {
    nama: '',
    kode: '',
    jenis: 'toko',
    alamat: '',
    telepon: '',
    catatan_nota: '',
    is_active: true,
};

/*
 * Pengaturan toko / cabang (khusus admin).
 * Data toko dipakai untuk memisahkan transaksi, stok & karyawan,
 * serta tampil di kop nota dan faktur.
 */
function AdminToko() {
    const [tokos, setTokos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const [form, setForm] = useState(null);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');

    const load = useCallback(async () => {
        try {
            setError('');
            const res = await getTokos();
            setTokos(res.data || []);
        } catch (err) {
            setError(err.message || 'Gagal memuat toko.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const flash = (msg) => {
        setSuccess(msg);
        setTimeout(() => setSuccess(''), 4000);
    };

    const openCreate = () => {
        setEditing(null);
        setForm(emptyForm);
        setFormError('');
    };

    const openEdit = (t) => {
        setEditing(t);
        setForm({
            nama: t.nama || '',
            kode: t.kode || '',
            jenis: t.jenis || 'toko',
            alamat: t.alamat || '',
            telepon: t.telepon || '',
            catatan_nota: t.catatan_nota || '',
            is_active: t.is_active,
        });
        setFormError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            setSaving(true);
            setFormError('');
            const res = editing ? await updateToko(editing.id, form) : await createToko(form);
            setForm(null);
            flash(res.message);
            await load();
        } catch (err) {
            setFormError(err.message || 'Gagal menyimpan toko.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (t) => {
        if (!window.confirm(`Hapus toko "${t.nama}"?`)) return;

        try {
            const res = await deleteToko(t.id);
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

    return (
        <main className="admin-page">
            <AdminNavbar onLogout={handleLogout} />

            <section className="admin-container">
                <div className="admin-heading">
                    <div>
                        <span>// PENGATURAN</span>
                        <h2>TOKO & GUDANG</h2>
                        <p>
                            Gudang & cabang usaha Anda. Setiap toko punya transaksi, stok dan karyawan sendiri.
                            Nama, alamat & nomor WA toko tampil di nota dan faktur.
                        </p>
                    </div>

                    <button type="button" className="btn-primary" onClick={openCreate}>
                        + TAMBAH TOKO
                    </button>
                </div>

                {success && (
                    <div className="admin-success">
                        <span className="admin-success-icon">✓</span>
                        <span>{success}</span>
                    </div>
                )}

                {error && (
                    <div className="admin-error">
                        <span>!</span>
                        {error}
                    </div>
                )}

                {loading ? (
                    <Loader text="Memuat toko..." variant="dual" />
                ) : (
                    <div className="pnl-toko-grid">
                        {tokos.map((t) => (
                            <article className={`pnl-toko ${t.is_active ? '' : 'off'}`} key={t.id}>
                                <div className="pnl-toko-top">
                                    <span className="pnl-toko-badges">
                                        <span className={`trx-toko-tag ${t.jenis === 'gudang' ? 'gudang' : ''}`}>{t.kode}</span>
                                        <span className="pnl-muted">{t.jenis === 'gudang' ? 'Gudang stok' : 'Toko'}</span>
                                    </span>
                                    <span className={`trx-status ${t.is_active ? 'lunas' : 'belum'}`}>
                                        {t.is_active ? 'AKTIF' : 'NONAKTIF'}
                                    </span>
                                </div>
                                <h3>{t.nama}</h3>
                                <p>{t.alamat || 'Alamat belum diisi'}</p>
                                <p className="pnl-muted">WA: {t.telepon || '-'}</p>
                                {t.catatan_nota && <p className="pnl-note">“{t.catatan_nota}”</p>}

                                <div className="pnl-toko-stats">
                                    <span><b>{t.users_count}</b> user</span>
                                    <span><b>{t.transaksis_count}</b> transaksi</span>
                                </div>

                                <div className="trx-actions">
                                    <IconButton icon="edit" label="Edit" onClick={() => openEdit(t)} />
                                    {t.users_count === 0 && t.transaksis_count === 0 && (
                                        <IconButton icon="hapus" label="Hapus" variant="danger" onClick={() => handleDelete(t)} />
                                    )}
                                </div>
                            </article>
                        ))}
                    </div>
                )}

                <DataPanel />
            </section>

            {form && (
                <div className="admin-modal-overlay" onClick={(e) => e.target === e.currentTarget && !saving && setForm(null)}>
                    <div className="admin-modal pnl-modal">
                        <button type="button" className="modal-close" onClick={() => setForm(null)} aria-label="Tutup">×</button>
                        <h2>{editing ? 'EDIT TOKO' : 'TAMBAH TOKO'}</h2>

                        {formError && (
                            <div className="admin-error">
                                <span>!</span>
                                {formError}
                            </div>
                        )}

                        <form onSubmit={handleSubmit}>
                            <div className="pnl-grid-2 pnl-grid-name">
                                <div className="form-group">
                                    <label htmlFor="t-nama">NAMA TOKO</label>
                                    <input id="t-nama" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} placeholder="Tokoku Cabang Bekasi" required />
                                </div>
                                <div className="form-group">
                                    <label htmlFor="t-kode">KODE (UNTUK NO. NOTA)</label>
                                    <input
                                        id="t-kode"
                                        value={form.kode}
                                        onChange={(e) => setForm({ ...form, kode: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
                                        maxLength={10}
                                        placeholder="DPK"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label>JENIS LOKASI</label>
                                <div className="pnl-role-pick">
                                    {[
                                        ['toko', 'Toko', 'Tempat berjualan: bisa penjualan, pembelian & punya karyawan.'],
                                        ['gudang', 'Gudang', 'Tempat simpan stok (mis. di rumah): pembelian & kirim stok ke toko, tidak untuk penjualan.'],
                                    ].map(([value, label, desc]) => (
                                        <label key={value} className={`pnl-role ${form.jenis === value ? 'active' : ''}`}>
                                            <input
                                                type="radio"
                                                name="jenis"
                                                value={value}
                                                checked={form.jenis === value}
                                                onChange={() => setForm({ ...form, jenis: value })}
                                            />
                                            <strong>{label}</strong>
                                            <small>{desc}</small>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="t-alamat">ALAMAT</label>
                                <textarea id="t-alamat" rows="2" value={form.alamat} onChange={(e) => setForm({ ...form, alamat: e.target.value })} />
                            </div>

                            <div className="pnl-grid-2">
                                <div className="form-group">
                                    <label htmlFor="t-telp">NO. WA / TELEPON</label>
                                    <input id="t-telp" value={form.telepon} onChange={(e) => setForm({ ...form, telepon: e.target.value })} placeholder="0853xxxxxxxx" />
                                </div>
                                <div className="form-group">
                                    <label>STATUS</label>
                                    <label className="trx-check">
                                        <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                                        <span>Toko aktif</span>
                                    </label>
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="t-catatan">CATATAN DI NOTA / FAKTUR</label>
                                <input
                                    id="t-catatan"
                                    value={form.catatan_nota}
                                    onChange={(e) => setForm({ ...form, catatan_nota: e.target.value })}
                                    maxLength={255}
                                    placeholder="Garansi 1 bulan tukar unit. Simpan nota ini sebagai bukti garansi."
                                />
                            </div>

                            {editing && editing.kode !== form.kode && (
                                <small className="modal-note">Nomor nota lama tetap memakai kode lama.</small>
                            )}

                            <button type="submit" className="btn-primary modal-submit" disabled={saving}>
                                {saving ? 'MENYIMPAN...' : 'SIMPAN TOKO'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </main>
    );
}

export default AdminToko;
