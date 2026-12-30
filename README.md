# Tokoku — Catat Stok, Biaya & Penjualan

Aplikasi kasir & pembukuan sederhana untuk usaha kecil (warung, toko kelontong, minimarket, toko online kecil).
Tampilan ramah pemula, bisa dipasang di HP (PWA), dan **tidak butuh server**: semua data tersimpan di browser
(localStorage), jadi bisa langsung di-deploy ke Vercel sebagai demo.

## Fitur

| Menu | Isi |
| --- | --- |
| **Dashboard** | Penjualan, biaya, laba bersih & stok hari ini / bulan ini, transaksi terbaru, stok hampir habis, tombol cepat + Penjualan / + Pembelian / + Biaya |
| **Penjualan (Kasir)** | Catat penjualan multi-barang, saran barang + sisa stok, diskon, metode bayar, nota struk 80 mm, faktur A4, kirim nota ke WhatsApp, ekspor Excel |
| **Pembelian Stok** | Belanja stok dari pemasok; stok bertambah & harga modal tersimpan otomatis |
| **Biaya Operasional** | Gaji, sewa, listrik, bensin, plastik, iklan, dll. + foto nota/struk |
| **Daftar Barang** | Master barang dengan foto, SKU, kategori, satuan, harga beli/jual, stok minimum |
| **Stok Barang** | Stok per gudang & toko, tanda "perlu kirim", stok awal / koreksi, ekspor Excel |
| **Kirim Stok** | Pindahkan barang dari gudang ke toko (atau antar toko) |
| **Laporan Keuangan** | Laba rugi (penjualan − modal − biaya), grafik harian, uang masuk/keluar, produk terlaris & paling untung, per kategori, per metode bayar, per toko. Cetak/PDF & ekspor Excel |
| **Toko & Data** | Kelola gudang/cabang, backup & pulihkan data (JSON), isi ulang data contoh, mulai dari nol |
| **Kelola User** | Admin (semua toko) & karyawan (hanya toko sendiri, transaksi hari ini) |

## Akun demo

| Peran | Email | Kata sandi |
| --- | --- | --- |
| Admin / pemilik | admin@tokoku.id | admin123 |
| Kasir Tokoku Pusat | kasir@tokoku.id | kasir123 |
| Kasir Cabang | cabang@tokoku.id | kasir123 |

Data contoh (17 barang, ±2 bulan transaksi & biaya) dibuat otomatis saat aplikasi pertama dibuka.

## Menjalankan

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # hasil di folder dist/
```

## Deploy ke Vercel

Import repo ini di Vercel → Framework **Vite** → Deploy. Tidak perlu environment variable.
`vercel.json` sudah mengarahkan semua halaman ke `index.html`.

## Upload gambar

- Saat `npm run dev`: foto barang & foto nota biaya disimpan ke **`public/uploads/<folder>/`**
  (lewat plugin kecil di `vite.config.js`). Commit folder ini bila ingin gambarnya ikut ter-deploy.
- Saat online di Vercel (tanpa server): gambar otomatis dikecilkan lalu disimpan di database browser.
- Gambar contoh produk ada di `public/images/produk/`.

## Struktur penting

```
src/
  constants.js          kategori barang, satuan, metode bayar, kategori biaya
  services/db.js        database lokal (localStorage) + data contoh
  services/api.js       semua fungsi data (login, barang, stok, transaksi, biaya, laporan)
  pages/                halaman admin
  tokoku.css            tema & komponen Tokoku
public/
  logo-tokoku.png, favicon.*, icons/   logo & ikon PWA
  images/produk/        gambar contoh barang
  uploads/              hasil upload saat development
```

## Catatan

- Data demo hanya ada di browser yang dipakai. Gunakan **Toko & Data → Unduh Backup** secara berkala.
- Laba dihitung dari harga beli (modal) barang saat terjual. Pastikan harga beli barang terisi.
- Ingin pakai server sungguhan nanti? Cukup ganti isi `src/services/api.js`; halaman lain tidak perlu diubah.
