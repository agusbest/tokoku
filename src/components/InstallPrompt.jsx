import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

const KUNCI = 'tokoku-install-ditunda';
const TUNDA_HARI = 3;

const sudahTerpasang = () =>
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

const masihDitunda = () => {
    try {
        const t = Number(localStorage.getItem(KUNCI) || 0);
        return t && Date.now() - t < TUNDA_HARI * 86400000;
    } catch {
        return false;
    }
};

/**
 * Pop up ajakan "Pasang Aplikasi" (modal di tengah / bottom sheet di HP).
 * Tampil di halaman login & admin saat browser mengizinkan install.
 * Tombol "Nanti" menyembunyikannya selama beberapa hari.
 */
export default function InstallPrompt() {
    const { pathname } = useLocation();
    const [promptEvent, setPromptEvent] = useState(
        () => window.__fgInstallPrompt || null,
    );
    const [buka, setBuka] = useState(false);
    const [terpasang, setTerpasang] = useState(() => sudahTerpasang());

    const iOS =
        /iphone|ipad|ipod/i.test(window.navigator.userAgent) && !window.MSStream;
    const halamanTarget =
        pathname.startsWith('/admin') || pathname === '/login';
    const bisa = !terpasang && (promptEvent || iOS);

    useEffect(() => {
        const onReady = () => setPromptEvent(window.__fgInstallPrompt || null);
        const onInstalled = () => {
            setTerpasang(true);
            setBuka(false);
        };
        window.addEventListener('fg-install-ready', onReady);
        window.addEventListener('appinstalled', onInstalled);
        return () => {
            window.removeEventListener('fg-install-ready', onReady);
            window.removeEventListener('appinstalled', onInstalled);
        };
    }, []);

    // Munculkan sebentar setelah halaman siap, bukan langsung saat dibuka.
    useEffect(() => {
        if (!bisa || !halamanTarget || masihDitunda()) return undefined;
        const t = setTimeout(() => setBuka(true), 2500);
        return () => clearTimeout(t);
    }, [bisa, halamanTarget]);

    if (!buka || !bisa || !halamanTarget) return null;

    const nanti = () => {
        try {
            localStorage.setItem(KUNCI, String(Date.now()));
        } catch {
            /* abaikan */
        }
        setBuka(false);
    };

    const pasang = async () => {
        if (!promptEvent) return;
        promptEvent.prompt();
        await promptEvent.userChoice.catch(() => null);
        window.__fgInstallPrompt = null;
        setPromptEvent(null);
        setBuka(false);
    };

    return (
        <div className="pwa-overlay" role="dialog" aria-modal="true" aria-labelledby="pwa-judul" onClick={nanti}>
            <div className="pwa-sheet" onClick={(e) => e.stopPropagation()}>
                <button type="button" className="pwa-close" onClick={nanti} aria-label="Tutup">×</button>
                <img src="/icons/icon-192.png" alt="" className="pwa-logo" />
                <h3 id="pwa-judul">Pasang Tokoku</h3>
                <p className="pwa-desc">
                    Buka lebih cepat langsung dari layar utama, tampil layar penuh
                    seperti aplikasi biasa.
                </p>
                <ul className="pwa-list">
                    <li>Akses cepat tanpa mengetik alamat web</li>
                    <li>Tampilan layar penuh, lebih nyaman di HP</li>
                </ul>
                {promptEvent ? (
                    <div className="pwa-actions">
                        <button type="button" className="pwa-ghost" onClick={nanti}>Nanti</button>
                        <button type="button" className="pwa-primary" onClick={pasang}>Pasang Sekarang</button>
                    </div>
                ) : (
                    <>
                        <p className="pwa-ios">
                            Ketuk tombol <b>Bagikan</b> di Safari, lalu pilih
                            <b> "Tambah ke Layar Utama"</b>.
                        </p>
                        <div className="pwa-actions">
                            <button type="button" className="pwa-primary" onClick={nanti}>Mengerti</button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
