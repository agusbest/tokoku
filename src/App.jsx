import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';

// Setiap halaman dipecah per file (lazy) supaya aplikasi cepat terbuka.
import Loader from './components/Loader';
import InstallPrompt from './components/InstallPrompt';

const pages = {
    Login: () => import('./pages/Login'),
    AdminTransaksi: () => import('./pages/AdminTransaksi'),
    AdminDashboard: () => import('./pages/AdminDashboard'),
    AdminStok: () => import('./pages/AdminStok'),
    AdminUsers: () => import('./pages/AdminUsers'),
    AdminToko: () => import('./pages/AdminToko'),
    AdminBarang: () => import('./pages/AdminBarang'),
    AdminBiaya: () => import('./pages/AdminBiaya'),
    AdminLaporan: () => import('./pages/AdminLaporan'),
};

const Login = lazy(pages.Login);
const AdminTransaksi = lazy(pages.AdminTransaksi);
const AdminDashboard = lazy(pages.AdminDashboard);
const AdminStok = lazy(pages.AdminStok);
const AdminUsers = lazy(pages.AdminUsers);
const AdminToko = lazy(pages.AdminToko);
const AdminBarang = lazy(pages.AdminBarang);
const AdminBiaya = lazy(pages.AdminBiaya);
const AdminLaporan = lazy(pages.AdminLaporan);

/** Setelah login, unduh halaman panel lain di belakang layar supaya pindah menu instan. */
function usePrefetchPanel() {
    useEffect(() => {
        if (!localStorage.getItem('token')) return undefined;

        const run = () => Object.entries(pages)
            .filter(([name]) => name.startsWith('Admin'))
            .forEach(([, load]) => load().catch(() => {}));

        if ('requestIdleCallback' in window) {
            const id = window.requestIdleCallback(run, { timeout: 4000 });
            return () => window.cancelIdleCallback(id);
        }

        const t = setTimeout(run, 2000);
        return () => clearTimeout(t);
    }, []);
}

function PageLoading() {
    return <Loader text="Memuat halaman..." variant="dual" size="lg" fill />;
}

import { getCurrentUser } from './services/api';

/** Wajib login (admin atau karyawan). */
function ProtectedRoute({ children }) {
    const token = localStorage.getItem('token');

    if (!token) {
        return <Navigate to="/login" replace />;
    }

    return children;
}

/** Khusus admin; karyawan diarahkan ke dashboard. */
function AdminRoute({ children }) {
    const token = localStorage.getItem('token');

    if (!token) {
        return <Navigate to="/login" replace />;
    }

    if (getCurrentUser()?.role !== 'admin') {
        return <Navigate to="/admin/dashboard" replace />;
    }

    return children;
}

/** Halaman awal: langsung ke dashboard bila sudah login. */
function HomeRedirect() {
    return <Navigate to={localStorage.getItem('token') ? '/admin/dashboard' : '/login'} replace />;
}

function App() {
    usePrefetchPanel();

    return (
        <>
        <InstallPrompt />
        <Suspense fallback={<PageLoading />}>
        <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<Login />} />

            {/* PANEL: ADMIN & KARYAWAN */}
            <Route path="/admin/dashboard" element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />
            <Route
                path="/admin/penjualan"
                element={<ProtectedRoute><AdminTransaksi key="penjualan" jenis="penjualan" /></ProtectedRoute>}
            />
            <Route
                path="/admin/pembelian"
                element={<ProtectedRoute><AdminTransaksi key="pembelian" jenis="pembelian" /></ProtectedRoute>}
            />
            <Route path="/admin/stok" element={<ProtectedRoute><AdminStok /></ProtectedRoute>} />
            <Route path="/admin/biaya" element={<ProtectedRoute><AdminBiaya /></ProtectedRoute>} />

            {/* PANEL: KHUSUS ADMIN */}
            <Route path="/admin/toko" element={<AdminRoute><AdminToko /></AdminRoute>} />
            <Route path="/admin/barang" element={<AdminRoute><AdminBarang /></AdminRoute>} />
            <Route path="/admin/users" element={<AdminRoute><AdminUsers /></AdminRoute>} />
            <Route path="/admin/laporan" element={<AdminRoute><AdminLaporan /></AdminRoute>} />

            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </>
    );
}

export default App;
