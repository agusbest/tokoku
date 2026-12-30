import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import useCurrentUser from '../hooks/useCurrentUser';

/*
 * Sidebar panel admin / karyawan.
 * (Nama komponen tetap AdminNavbar agar semua halaman admin lama
 *  otomatis memakai sidebar ini.)
 */

const Icon = ({ d }) => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

const ICONS = {
    dashboard: 'M4 13h6V4H4v9Zm10 7h6V11h-6v9ZM4 20h6v-4H4v4Zm10-16v4h6V4h-6Z',
    jual: 'M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2M9 21h.01M18 21h.01',
    beli: 'M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
    stok: 'M21 8 12 3 3 8m18 0-9 5m9-5v8l-9 5m0-8L3 8m9 5v8M3 8v8l9 5',
    kirim: 'M3 7h11v9H3V7Zm11 3h4l3 3v3h-7v-6ZM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
    barang: 'M4 6h16M4 12h16M4 18h10M18 16l2 2 3-3',
    biaya: 'M4 7h16v12H4V7Zm0 4h16M8 15h3M7 7V5h10v2',
    laporan: 'M4 20V4m0 16h16M8 16v-5m4 5V8m4 8v-3',
    toko: 'M3 9 4.5 4h15L21 9M3 9v11h18V9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9 20v-5h6v5',
    user: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm13 9v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8',
    logout: 'M10 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h5M14 8l4 4-4 4M18 12H9',
    menu: 'M4 6h16M4 12h16M4 18h16',
    close: 'M6 6l12 12M18 6 6 18',
};

const MENU = [
    {
        title: 'Utama',
        items: [{ to: '/admin/dashboard', label: 'Dashboard', icon: 'dashboard' }],
    },
    {
        title: 'Persediaan',
        items: [
            { to: '/admin/barang', label: 'Daftar Barang', icon: 'barang', adminOnly: true },
            { to: '/admin/stok', label: 'Stok Barang', icon: 'stok' },
        ],
    },
    {
        title: 'Transaksi',
        items: [
            { to: '/admin/pembelian', label: 'Pembelian', icon: 'beli' },
            { to: '/admin/penjualan', label: 'Penjualan', icon: 'jual' },
            { to: '/admin/biaya', label: 'Biaya Operasional', icon: 'biaya' },
        ],
    },
    {
        title: 'Laporan',
        adminOnly: true,
        items: [{ to: '/admin/laporan', label: 'Laporan Keuangan', icon: 'laporan', adminOnly: true }],
    },
    {
        title: 'Pengaturan',
        adminOnly: true,
        items: [
            { to: '/admin/toko', label: 'Toko & Data', icon: 'toko', adminOnly: true },
            { to: '/admin/users', label: 'Kelola User', icon: 'user', adminOnly: true },
        ],
    },
];

function AdminNavbar({ onLogout }) {
    const user = useCurrentUser();
    const location = useLocation();
    const [open, setOpen] = useState(false);

    const admin = user?.role === 'admin';
    // Sesi lama (login sebelum fitur peran ada) / server belum diperbarui:
    // data peran belum diketahui, jangan tampilkan sebagai karyawan.
    const roleKnown = Boolean(user?.role);

    useEffect(() => {
        setOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        document.body.classList.add('has-admin-sidebar');
        return () => document.body.classList.remove('has-admin-sidebar');
    }, []);

    const initials = (user?.name || '?')
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

    return (
        <>
            {/* Topbar HP */}
            <header className="sb-topbar">
                <button type="button" className="sb-burger" onClick={() => setOpen(true)} aria-label="Buka menu">
                    <Icon d={ICONS.menu} />
                </button>
                <img src="/logo-tokoku.png" alt="" className="sb-topbar-logo" />
                <strong>TOKO<span>KU</span></strong>
            </header>

            {open && <div className="sb-backdrop" onClick={() => setOpen(false)} />}

            <aside className={`sb ${open ? 'open' : ''}`} aria-label="Menu panel">
                <div className="sb-brand">
                    <img src="/logo-tokoku.png" alt="Logo Tokoku" />
                    <div>
                        <strong>Toko<span>ku</span></strong>
                        <small>{roleKnown ? `Panel ${admin ? 'Admin' : 'Toko'}` : 'Panel'}</small>
                    </div>
                    <button type="button" className="sb-close" onClick={() => setOpen(false)} aria-label="Tutup menu">
                        <Icon d={ICONS.close} />
                    </button>
                </div>

                {roleKnown ? (
                    <div className="sb-store">
                        <span className={`sb-role ${admin ? 'admin' : 'karyawan'}`}>
                            {admin ? 'ADMIN' : 'KARYAWAN'}
                        </span>
                        <strong>{admin ? 'Semua Toko' : user?.toko?.nama || 'Belum ada toko'}</strong>
                    </div>
                ) : (
                    <div className="sb-store sb-store-warn">
                        <strong>Peran akun belum terbaca</strong>
                        <small>Logout lalu login ulang.</small>
                    </div>
                )}

                <nav className="sb-nav">
                    {MENU.filter((g) => admin || !g.adminOnly).map((group) => (
                        <div className="sb-group" key={group.title}>
                            <span className="sb-group-title">{group.title}</span>
                            {group.items
                                .filter((item) => admin || !item.adminOnly)
                                .map((item) => (
                                    <NavLink
                                        key={item.to}
                                        to={item.to}
                                        className={({ isActive }) => `sb-link ${isActive ? 'active' : ''}`}
                                    >
                                        <Icon d={ICONS[item.icon]} />
                                        {!admin && item.labelKaryawan ? item.labelKaryawan : item.label}
                                    </NavLink>
                                ))}
                        </div>
                    ))}
                </nav>

                <div className="sb-user">
                    <span className="sb-avatar">{initials}</span>
                    <div>
                        <strong>{user?.name || 'User'}</strong>
                        <small>{user?.email}</small>
                    </div>
                    <button type="button" className="sb-logout" onClick={onLogout} title="Logout" aria-label="Logout">
                        <Icon d={ICONS.logout} />
                    </button>
                </div>
            </aside>
        </>
    );
}

export default AdminNavbar;
