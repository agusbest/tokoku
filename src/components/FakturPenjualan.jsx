/*
 * Faktur penjualan ukuran A4 (siap cetak).
 * Dipakai di halaman admin Penjualan.
 */

import { APP_TAGLINE, WHATSAPP_NUMBER } from '../constants';

const TOKO = {
    nama: 'TOKOKU',
    tagline: APP_TAGLINE,
    alamat: [],
    wa: `+${WHATSAPP_NUMBER}`,
};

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
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}

/* Angka -> kata (bahasa Indonesia), untuk baris "Terbilang" */
const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];

function terbilang(n) {
    n = Math.floor(Math.abs(Number(n) || 0));

    if (n < 12) return SATUAN[n];
    if (n < 20) return `${terbilang(n - 10)} belas`;
    if (n < 100) return `${terbilang(Math.floor(n / 10))} puluh ${terbilang(n % 10)}`.trim();
    if (n < 200) return `seratus ${terbilang(n - 100)}`.trim();
    if (n < 1000) return `${terbilang(Math.floor(n / 100))} ratus ${terbilang(n % 100)}`.trim();
    if (n < 2000) return `seribu ${terbilang(n - 1000)}`.trim();
    if (n < 1e6) return `${terbilang(Math.floor(n / 1000))} ribu ${terbilang(n % 1000)}`.trim();
    if (n < 1e9) return `${terbilang(Math.floor(n / 1e6))} juta ${terbilang(n % 1e6)}`.trim();
    if (n < 1e12) return `${terbilang(Math.floor(n / 1e9))} miliar ${terbilang(n % 1e9)}`.trim();

    return `${terbilang(Math.floor(n / 1e12))} triliun ${terbilang(n % 1e12)}`.trim();
}

function terbilangRupiah(n) {
    const kata = Number(n) > 0 ? terbilang(n) : 'nol';
    return `${kata.charAt(0).toUpperCase()}${kata.slice(1)} rupiah`;
}

function FakturPenjualan({ data }) {
    const items = data.items || [];
    // Kop faktur memakai data toko transaksi (Pengaturan Toko), fallback ke default
    const toko = data.toko
        ? {
              nama: data.toko.nama.toUpperCase(),
              tagline: TOKO.tagline,
              alamat: [data.toko.alamat].filter(Boolean),
              wa: data.toko.telepon || TOKO.wa,
              catatan: data.toko.catatan_nota,
          }
        : TOKO;

    return (
        <div className="faktur" id="trx-faktur-print">
            {/* KOP */}
            <header className="faktur-kop">
                <div className="faktur-brand">
                    <img src="/logo-tokoku.png" alt="" />
                    <div>
                        <h1>{toko.nama}</h1>
                        <p className="faktur-tagline">{toko.tagline}</p>
                        {toko.alamat.map((a) => (
                            <p key={a}>{a}</p>
                        ))}
                        <p>WhatsApp: {toko.wa}</p>
                    </div>
                </div>

                <div className="faktur-title">
                    <h2>FAKTUR</h2>
                    <table>
                        <tbody>
                            <tr>
                                <td>No. Faktur</td>
                                <td>{data.kode}</td>
                            </tr>
                            <tr>
                                <td>Tanggal</td>
                                <td>{formatTanggal(data.tanggal)}</td>
                            </tr>
                            <tr>
                                <td>Pembayaran</td>
                                <td>{data.metode_bayar}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </header>

            {/* PEMBELI */}
            <section className="faktur-to">
                <span>Kepada Yth.</span>
                <strong>{data.pihak_nama}</strong>
                {data.pihak_kontak && <p>Telp/WA: {data.pihak_kontak}</p>}
            </section>

            {/* ITEM */}
            <table className="faktur-items">
                <thead>
                    <tr>
                        <th className="no">No</th>
                        <th>Nama Barang</th>
                        <th>Kategori</th>
                        <th>Satuan</th>
                        <th className="num">Qty</th>
                        <th className="num">Harga Satuan</th>
                        <th className="num">Jumlah</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((item, idx) => (
                        <tr key={idx}>
                            <td className="no">{idx + 1}</td>
                            <td>{item.nama}</td>
                            <td>{item.kategori || '-'}</td>
                            <td>{item.kondisi || '-'}</td>
                            <td className="num">{item.qty}</td>
                            <td className="num">{formatRupiah(item.harga)}</td>
                            <td className="num">{formatRupiah(item.qty * item.harga)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>

            {/* RINGKASAN */}
            <section className="faktur-summary">
                <div className="faktur-words">
                    <span>Terbilang</span>
                    <p>{terbilangRupiah(data.total)}</p>

                    {data.catatan && (
                        <>
                            <span>Catatan</span>
                            <p>{data.catatan}</p>
                        </>
                    )}
                </div>

                <table className="faktur-totals">
                    <tbody>
                        <tr>
                            <td>Subtotal</td>
                            <td>{formatRupiah(data.subtotal)}</td>
                        </tr>
                        {data.diskon > 0 && (
                            <tr>
                                <td>Diskon</td>
                                <td>−{formatRupiah(data.diskon)}</td>
                            </tr>
                        )}
                        <tr className="grand">
                            <td>TOTAL</td>
                            <td>{formatRupiah(data.total)}</td>
                        </tr>
                    </tbody>
                </table>
            </section>

            <div className="faktur-status lunas">LUNAS</div>

            {/* KETENTUAN + TTD */}
            <section className="faktur-foot">
                <div className="faktur-terms">
                    <span>Ketentuan</span>
                    <ol>
                        {toko.catatan && <li>{toko.catatan}</li>}
                        <li>Periksa kembali barang sebelum meninggalkan toko.</li>
                        <li>Barang yang sudah dibeli tidak dapat dikembalikan dalam bentuk uang.</li>
                    </ol>
                </div>

                <div className="faktur-sign">
                    <div>
                        <span>Penerima,</span>
                        <div className="line" />
                        <p>{data.pihak_nama}</p>
                    </div>
                    <div>
                        <span>Hormat kami,</span>
                        <div className="line" />
                        <p>{toko.nama}</p>
                    </div>
                </div>
            </section>

            <p className="faktur-thanks">Terima kasih telah berbelanja 🙏 · Dibuat dengan Tokoku</p>
        </div>
    );
}

export default FakturPenjualan;
