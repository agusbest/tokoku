import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import App from './App';
import './index.css';
import './App.css';
import './tokoku.css';

ReactDOM.createRoot(
    document.getElementById('root')
).render(
    <React.StrictMode>
        <BrowserRouter>
            <App />
        </BrowserRouter>
    </React.StrictMode>
);

// PWA: daftarkan service worker (online maupun localhost, agar bisa di-install).
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
}

// PWA: tangkap sinyal "bisa diinstal" sejak awal (Chrome hanya mengirimnya sekali,
// sering sebelum sidebar admin selesai dimuat), lalu simpan untuk tombol Pasang Aplikasi.
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.__fgInstallPrompt = e;
    window.dispatchEvent(new Event('fg-install-ready'));
});
window.addEventListener('appinstalled', () => {
    window.__fgInstallPrompt = null;
});
