import { useRef, useState } from 'react';
import { exportDbJson, getDbInfo, importDbJson, resetDb } from '../services/api';
import { todayJakarta } from '../utils';

/*
 * Kelola data yang tersimpan di browser:
 * backup ke file, pulihkan dari file, isi ulang data contoh, atau mulai dari nol.
 */
export default function DataPanel() {
    const fileRef = useRef(null);
    const [info, setInfo] = useState(() => getDbInfo());
    const [pesan, setPesan] = useState('');

    const selesai = (msg) => {
        setInfo(getDbInfo());
        setPesan(msg);
        setTimeout(() => window.location.reload(), 900);
    };

    const backup = () => {
        const blob = new Blob([exportDbJson()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `backup-tokoku-${todayJakarta()}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setPesan('File backup sudah diunduh. Simpan baik-baik ya.');
    };

    const restore = async (file) => {
        if (!file) return;
        try {
            const text = await file.text();
            if (!window.confirm('Data sekarang akan diganti dengan isi file backup. Lanjutkan?')) return;
            importDbJson(text);
            selesai('Data berhasil dipulihkan dari backup.');
        } catch (err) {
            setPesan(err.message || 'File backup tidak bisa dibaca.');
        }
    };

    const reset = (kosong) => {
        const tanya = kosong
            ? 'Semua data akan dihapus dan dimulai dari nol (tersisa 1 gudang, 1 toko & akun admin). Backup dulu bila perlu. Lanjutkan?'
            : 'Semua data akan diganti dengan data contoh. Lanjutkan?';
        if (!window.confirm(tanya)) return;
        resetDb({ kosong });
        selesai(kosong ? 'Data dikosongkan. Silakan mulai isi barang Anda.' : 'Data contoh berhasil dimuat ulang.');
    };

    return (
        <section className="data-panel">
            <div className="data-panel-head">
                <div>
                    <h3>Data & Backup</h3>
                    <p>
                        Versi demo ini menyimpan semua data di browser perangkat ini (localStorage).
                        Rutin unduh backup agar data aman bila browser dibersihkan.
                    </p>
                </div>
                <div className="data-stats">
                    <span><b>{info.barang}</b> barang</span>
                    <span><b>{info.transaksi}</b> transaksi</span>
                    <span><b>{info.biaya}</b> biaya</span>
                    <span><b>{(info.bytes / 1024).toFixed(0)} KB</b> terpakai</span>
                </div>
            </div>

            <div className="data-actions">
                <button type="button" onClick={backup}>⬇️ Unduh Backup</button>
                <button type="button" onClick={() => fileRef.current?.click()}>⬆️ Pulihkan dari Backup</button>
                <button type="button" onClick={() => reset(false)}>🔄 Isi Ulang Data Contoh</button>
                <button type="button" className="danger" onClick={() => reset(true)}>🧹 Mulai dari Nol</button>
                <input
                    ref={fileRef}
                    type="file"
                    accept="application/json,.json"
                    hidden
                    onChange={(e) => {
                        restore(e.target.files?.[0]);
                        e.target.value = '';
                    }}
                />
            </div>

            {pesan && <p className="data-msg">{pesan}</p>}
        </section>
    );
}
