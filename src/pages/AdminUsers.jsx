import { useCallback, useEffect, useState } from 'react';
import AdminNavbar from '../components/AdminNavbar';
import IconButton from '../components/IconButton';
import Pagination from '../components/Pagination';
import usePagination from '../hooks/usePagination';
import useCurrentUser from '../hooks/useCurrentUser';
import { createUser, deleteUser, getTokos, getUsers, logout, updateUser } from '../services/api';

import Loader from '../components/Loader';
import KuotaDemo from '../components/KuotaDemo';
import { getKuota } from '../services/demo';
const emptyForm = {
    name: '',
    email: '',
    password: '',
    role: 'karyawan',
    toko_id: '',
    is_active: true,
};

/*
 * Kelola user (khusus admin).
 * Admin    : akses semua fitur & semua toko.
 * Karyawan : dashboard & transaksi tokonya (hari ini), stok tokonya, upload paket & games.
 */
function AdminUsers() {
    const me = useCurrentUser();

    const [users, setUsers] = useState([]);
    const [tokos, setTokos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const [form, setForm] = useState(null);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');
    const [deleting, setDeleting] = useState(null);
    const paging = usePagination(users, { perPage: 10 });

    const load = useCallback(async () => {
        try {
            setError('');
            const [u, t] = await Promise.all([getUsers(), getTokos()]);
            setUsers(u.data || []);
            setTokos(t.data || []);
        } catch (err) {
            setError(err.message || 'Gagal memuat user.');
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
        setForm({ ...emptyForm, toko_id: tokos[0]?.id ? String(tokos[0].id) : '' });
        setFormError('');
    };

    const openEdit = (u) => {
        setEditing(u);
        setForm({
            name: u.name,
            email: u.email,
            password: '',
            role: u.role,
            toko_id: u.toko_id ? String(u.toko_id) : '',
            is_active: u.is_active,
        });
        setFormError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const payload = {
            ...form,
            toko_id: form.toko_id ? Number(form.toko_id) : null,
            password: form.password || null,
        };

        try {
            setSaving(true);
            setFormError('');
            const res = editing ? await updateUser(editing.id, payload) : await createUser(payload);
            setForm(null);
            flash(res.message);
            await load();
        } catch (err) {
            setFormError(err.message || 'Gagal menyimpan user.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        try {
            const res = await deleteUser(deleting.id);
            setDeleting(null);
            flash(res.message);
            await load();
        } catch (err) {
            setDeleting(null);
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

    const isSelf = editing && me && editing.id === me.id;

    const kuota = getKuota('user');

    return (
        <main className="admin-page">
            <AdminNavbar onLogout={handleLogout} />

            <section className="admin-container">
                <div className="admin-heading">
                    <div>
                        <span>// PENGATURAN</span>
                        <h2>KELOLA USER</h2>
                        <p>
                            Admin bisa mengakses semua fitur dan semua toko. Karyawan hanya melihat
                            transaksi & stok tokonya sendiri (hari ini).
                        </p>
                    </div>

                    <button type="button" className="btn-primary" onClick={openCreate} disabled={kuota.penuh}>
                        + TAMBAH USER
                    </button>
                </div>

                <KuotaDemo nama="user" kuota={kuota} />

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
                    <Loader text="Memuat user..." variant="dual" />
                ) : (
                    <>
                    <div className="trx-table-wrap">
                        <table className="trx-table">
                            <thead>
                                <tr>
                                    <th>NAMA</th>
                                    <th>EMAIL</th>
                                    <th>PERAN</th>
                                    <th>TOKO</th>
                                    <th>STATUS</th>
                                    <th className="act">AKSI</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paging.rows.map((u) => (
                                    <tr key={u.id}>
                                        <td data-label="Nama">
                                            <strong>{u.name}</strong>
                                            {me?.id === u.id && <small>Akun Anda</small>}
                                        </td>
                                        <td data-label="Email">{u.email}</td>
                                        <td data-label="Peran">
                                            <span className={`sb-role ${u.role}`}>
                                                {u.role === 'admin' ? 'ADMIN' : 'KARYAWAN'}
                                            </span>
                                        </td>
                                        <td data-label="Toko">
                                            {u.role === 'admin' ? <span className="pnl-muted">Semua toko</span> : u.toko?.nama || '-'}
                                        </td>
                                        <td data-label="Status">
                                            <span className={`trx-status ${u.is_active ? 'lunas' : 'belum'}`}>
                                                {u.is_active ? 'AKTIF' : 'NONAKTIF'}
                                            </span>
                                        </td>
                                        <td className="act">
                                            <div className="trx-actions">
                                                <IconButton icon="edit" label="Edit" onClick={() => openEdit(u)} />
                                                {me?.id !== u.id && (
                                                    <IconButton icon="hapus" label="Hapus" variant="danger" onClick={() => setDeleting(u)} />
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <Pagination {...paging.props} label="user" />
                    </>
                )}
            </section>

            {form && (
                <div className="admin-modal-overlay" onClick={(e) => e.target === e.currentTarget && !saving && setForm(null)}>
                    <div className="admin-modal pnl-modal">
                        <button type="button" className="modal-close" onClick={() => setForm(null)} aria-label="Tutup">×</button>
                        <h2>{editing ? 'EDIT USER' : 'TAMBAH USER'}</h2>

                        {formError && (
                            <div className="admin-error">
                                <span>!</span>
                                {formError}
                            </div>
                        )}

                        <form onSubmit={handleSubmit}>
                            <div className="pnl-grid-2">
                                <div className="form-group">
                                    <label htmlFor="u-name">NAMA</label>
                                    <input id="u-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                                </div>
                                <div className="form-group">
                                    <label htmlFor="u-email">EMAIL (UNTUK LOGIN)</label>
                                    <input id="u-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="u-pass">{editing ? 'PASSWORD BARU (KOSONGKAN JIKA TIDAK DIUBAH)' : 'PASSWORD'}</label>
                                <input
                                    id="u-pass"
                                    type="password"
                                    value={form.password}
                                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                                    minLength={6}
                                    placeholder="Minimal 6 karakter"
                                    required={!editing}
                                    autoComplete="new-password"
                                />
                            </div>

                            <div className="form-group">
                                <label>PERAN</label>
                                <div className="pnl-role-pick">
                                    {[
                                        ['karyawan', 'Karyawan', 'Hanya toko yang dipilih: transaksi & dashboard hari ini, stok toko, upload paket, games & testimoni.'],
                                        ['admin', 'Admin', 'Semua fitur, semua toko, laporan, kelola user & pengaturan toko.'],
                                    ].map(([value, label, desc]) => (
                                        <label key={value} className={`pnl-role ${form.role === value ? 'active' : ''} ${isSelf ? 'disabled' : ''}`}>
                                            <input
                                                type="radio"
                                                name="role"
                                                value={value}
                                                checked={form.role === value}
                                                disabled={isSelf}
                                                onChange={() => setForm({ ...form, role: value })}
                                            />
                                            <strong>{label}</strong>
                                            <small>{desc}</small>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div className="pnl-grid-2">
                                <div className="form-group">
                                    <label htmlFor="u-toko">{form.role === 'karyawan' ? 'TOKO (WAJIB)' : 'TOKO DEFAULT (OPSIONAL)'}</label>
                                    <select
                                        id="u-toko"
                                        value={form.toko_id}
                                        onChange={(e) => setForm({ ...form, toko_id: e.target.value })}
                                        required={form.role === 'karyawan'}
                                    >
                                        <option value="">{form.role === 'karyawan' ? 'Pilih toko' : '— Tidak ada —'}</option>
                                        {tokos.map((t) => (
                                            <option key={t.id} value={t.id}>{t.nama}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="form-group">
                                    <label>STATUS AKUN</label>
                                    <label className="trx-check">
                                        <input
                                            type="checkbox"
                                            checked={form.is_active}
                                            disabled={isSelf}
                                            onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                                        />
                                        <span>Aktif (bisa login)</span>
                                    </label>
                                </div>
                            </div>

                            <button type="submit" className="btn-primary modal-submit" disabled={saving}>
                                {saving ? 'MENYIMPAN...' : editing ? 'SIMPAN PERUBAHAN' : 'TAMBAH USER'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {deleting && (
                <div className="admin-modal-overlay" onClick={(e) => e.target === e.currentTarget && setDeleting(null)}>
                    <div className="admin-modal delete-modal">
                        <button type="button" className="modal-close" onClick={() => setDeleting(null)} aria-label="Tutup">×</button>
                        <span className="modal-kicker danger-text">// PERINGATAN</span>
                        <h2>HAPUS USER?</h2>
                        <strong className="delete-game-name">{deleting.name} · {deleting.email}</strong>
                        <p className="delete-warning">
                            User tidak bisa login lagi. Transaksi yang pernah dicatat tetap tersimpan.
                            Kalau hanya ingin memblokir sementara, gunakan status Nonaktif.
                        </p>
                        <div className="delete-actions">
                            <button type="button" onClick={() => setDeleting(null)}>BATAL</button>
                            <button type="button" className="danger" onClick={handleDelete}>HAPUS</button>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}

export default AdminUsers;
