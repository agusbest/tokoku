/* Pengaturan umum Tokoku. Ubah di sini supaya semua halaman ikut berubah. */

export const APP_NAME = 'Tokoku';
export const APP_TAGLINE = 'Catat stok, biaya & penjualan jadi gampang';

// Kategori barang (bebas diubah sesuai usaha Anda)
export const KATEGORI = [
    'Sembako',
    'Makanan',
    'Minuman',
    'Kebutuhan Rumah',
    'Perawatan Diri',
    'Gas & Isi Ulang',
    'Lainnya',
    'Jasa',
];

// Kategori yang tidak dihitung stoknya (layanan / jasa)
export const KATEGORI_TANPA_STOK = ['Jasa'];

// Satuan barang (disimpan di kolom "kondisi" pada data lama)
export const SATUAN = ['Pcs', 'Pack', 'Dus', 'Renceng', 'Kg', 'Liter', 'Karung', 'Tabung', 'Botol', 'Kali'];

export const METODE_BAYAR = ['Tunai', 'Transfer', 'QRIS', 'E-Wallet', 'Hutang/Tempo'];

// Kategori biaya operasional
export const KATEGORI_BIAYA = [
    'Gaji Karyawan',
    'Sewa Tempat',
    'Listrik & Air',
    'Internet & Pulsa',
    'Transportasi & Ongkir',
    'Kemasan & Plastik',
    'Promosi & Iklan',
    'Perawatan & Perbaikan',
    'Pajak & Retribusi',
    'Lain-lain',
];

export const WHATSAPP_NUMBER = '6281234567890';

export const buildWaLink = (message) =>
    `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
