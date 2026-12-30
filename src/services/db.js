/*
|--------------------------------------------------------------------------
| Database lokal Tokoku (localStorage)
|--------------------------------------------------------------------------
| Semua data (toko, user, barang, stok, transaksi, kirim stok, biaya)
| disimpan di browser. Tidak butuh server, jadi bisa langsung di-deploy
| ke Vercel sebagai demo. Data contoh dibuat otomatis saat pertama dibuka
| dan bisa di-reset dari menu Pengaturan > Toko.
*/

import { todayJakarta } from '../utils';

const DB_KEY = 'tokoku_db_v1';

let cache = null;

/* ----------------------------- Helper ----------------------------- */

export const nowIso = () => new Date().toISOString();

export const addDays = (ymd, n) => {
    const d = new Date(`${ymd}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};

// Angka acak yang selalu sama setiap reset (data demo konsisten)
function rng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

/* --------------------------- Data contoh --------------------------- */

const TOKOS = [
    { id: 1, nama: 'Gudang Pusat', kode: 'GDG', jenis: 'gudang', alamat: 'Jl. Melati No. 8, Bekasi', telepon: '081234567890', catatan_nota: '', is_active: true },
    { id: 2, nama: 'Tokoku Pusat', kode: 'TK1', jenis: 'toko', alamat: 'Jl. Merdeka No. 12, Bekasi', telepon: '081234567891', catatan_nota: 'Barang yang sudah dibeli tidak dapat ditukar kecuali rusak dari pabrik.', is_active: true },
    { id: 3, nama: 'Tokoku Cabang Cikarang', kode: 'TK2', jenis: 'toko', alamat: 'Jl. Raya Industri No. 45, Cikarang', telepon: '081234567892', catatan_nota: 'Terima kasih sudah belanja di Tokoku!', is_active: true },
];

const USERS = [
    { id: 1, name: 'Admin Tokoku', email: 'admin@tokoku.id', password: 'admin123', role: 'admin', toko_id: 2, is_active: true },
    { id: 2, name: 'Sari Kasir', email: 'kasir@tokoku.id', password: 'kasir123', role: 'karyawan', toko_id: 2, is_active: true },
    { id: 3, name: 'Dodi Cabang', email: 'cabang@tokoku.id', password: 'kasir123', role: 'karyawan', toko_id: 3, is_active: true },
];

// [nama, kategori, satuan, harga beli, harga jual, stok minimum, gambar, laku per hari (bobot)]
const BARANGS = [
    ['Beras Premium 5 kg', 'Sembako', 'Karung', 62000, 75000, 5, 'beras', 3],
    ['Minyak Goreng 2 L', 'Sembako', 'Botol', 31000, 38000, 6, 'minyak', 4],
    ['Gula Pasir 1 kg', 'Sembako', 'Pack', 15500, 19000, 8, 'gula', 4],
    ['Telur Ayam 1 kg', 'Sembako', 'Kg', 26000, 32000, 6, 'telur', 5],
    ['Mie Instan Goreng', 'Makanan', 'Dus', 105000, 122000, 3, 'mie', 2],
    ['Kopi Sachet', 'Minuman', 'Renceng', 11000, 15000, 10, 'kopi', 6],
    ['Air Mineral 600 ml', 'Minuman', 'Dus', 38000, 48000, 4, 'air', 3],
    ['Teh Botol 350 ml', 'Minuman', 'Pcs', 3500, 5500, 24, 'teh', 8],
    ['Susu Kental Manis', 'Makanan', 'Pcs', 10500, 14000, 10, 'susu', 3],
    ['Roti Tawar', 'Makanan', 'Pcs', 13000, 17500, 6, 'roti', 3],
    ['Keripik Singkong', 'Makanan', 'Pack', 7000, 11000, 10, 'keripik', 4],
    ['Sabun Mandi Batang', 'Perawatan Diri', 'Pcs', 3200, 5000, 12, 'sabun', 4],
    ['Deterjen Bubuk 800 g', 'Kebutuhan Rumah', 'Pack', 19000, 24500, 6, 'deterjen', 2],
    ['Tisu Wajah 250 lembar', 'Kebutuhan Rumah', 'Pack', 11000, 15500, 6, 'tisu', 2],
    ['Gas LPG 3 kg (isi ulang)', 'Gas & Isi Ulang', 'Tabung', 19000, 24000, 5, 'gas', 3],
    ['Galon Air Isi Ulang', 'Gas & Isi Ulang', 'Pcs', 5000, 8000, 8, 'galon', 4],
    ['Jasa Antar ke Rumah', 'Jasa', 'Kali', 0, 5000, 0, 'antar', 1],
];

const PEMBELI = ['Bu Rina', 'Pak Joko', 'Mbak Dewi', 'Pak Ahmad', 'Bu Siti', 'Mas Bayu', 'Pelanggan Umum', 'Pelanggan Umum', 'Pelanggan Umum', 'Warung Bu Tini', 'Pak RT Hasan', 'Kak Nisa'];
const PEMASOK = ['CV Sumber Pangan', 'Toko Grosir Makmur', 'PT Distribusi Jaya', 'Agen Gas Pak Udin'];
const METODE = ['Tunai', 'Tunai', 'Tunai', 'QRIS', 'Transfer', 'E-Wallet'];

const pad = (n, w = 3) => String(n).padStart(w, '0');

function seedDb() {
    const rand = rng(20261230);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const randInt = (a, b) => a + Math.floor(rand() * (b - a + 1));

    const today = todayJakarta();
    const HARI = 60;
    const start = addDays(today, -HARI);

    const db = {
        version: 1,
        seq: { toko: 3, user: 3, barang: 0, transaksi: 0, kirim: 0, biaya: 0 },
        tokos: TOKOS.map((t) => ({ ...t, created_at: `${start}T01:00:00.000Z` })),
        users: USERS.map((u) => ({ ...u, created_at: `${start}T01:00:00.000Z` })),
        barangs: [],
        stok: {},
        transaksis: [],
        kirims: [],
        biayas: [],
    };

    BARANGS.forEach(([nama, kategori, satuan, beli, jual, min, img]) => {
        const id = ++db.seq.barang;
        db.barangs.push({
            id,
            nama,
            kategori,
            kondisi: satuan,
            harga_beli_terakhir: beli,
            harga_jual_terakhir: jual,
            stok_minimum: min,
            is_active: true,
            gambar: `/images/produk/${img}.svg`,
            created_at: `${start}T01:00:00.000Z`,
        });
        db.stok[id] = { 1: 0, 2: 0, 3: 0 };
    });

    const stokBarang = db.barangs.filter((b) => b.kategori !== 'Jasa');
    const kodeCount = {};
    const nextKode = (prefix, tanggal) => {
        const key = `${prefix}${tanggal}`;
        kodeCount[key] = (kodeCount[key] || 0) + 1;
        return `${prefix}-${tanggal.replace(/-/g, '').slice(2)}-${pad(kodeCount[key])}`;
    };
    const jam = (tanggal, h, m) => {
        // Jam WIB -> UTC
        const d = new Date(`${tanggal}T${pad(h, 2)}:${pad(m, 2)}:00+07:00`);
        return d.toISOString();
    };

    const addTrx = (trx) => {
        const subtotal = trx.items.reduce((s, i) => s + i.qty * i.harga, 0);
        const diskon = Math.min(trx.diskon || 0, subtotal);
        db.transaksis.push({
            id: ++db.seq.transaksi,
            kode: nextKode(trx.jenis === 'penjualan' ? 'JL' : 'BL', trx.tanggal),
            pihak_kontak: '',
            catatan: '',
            ...trx,
            subtotal,
            diskon,
            total: subtotal - diskon,
        });
    };

    // Stok awal di gudang & toko
    stokBarang.forEach((b) => {
        db.stok[b.id][1] = randInt(90, 140);
        db.stok[b.id][2] = randInt(30, 45);
        db.stok[b.id][3] = randInt(22, 35);
    });

    for (let d = 0; d <= HARI; d += 1) {
        const tanggal = addDays(start, d);
        const isToday = d === HARI;
        const nowHour = isToday ? Math.max(9, new Date(Date.now() + 7 * 3600e3).getUTCHours()) : 21;

        // Pembelian ke gudang 2x seminggu
        if (d % 7 === 1 || d % 7 === 4) {
            const items = stokBarang
                .filter((b) => db.stok[b.id][1] < 90)
                .map((b) => ({ b, qty: randInt(60, 100) }));
            if (items.length) {
                addTrx({
                    jenis: 'pembelian',
                    toko_id: 1,
                    user_id: 1,
                    tanggal,
                    pihak_nama: pick(PEMASOK),
                    metode_bayar: 'Transfer',
                    items: items.map(({ b, qty }) => {
                        db.stok[b.id][1] += qty;
                        return { barang_id: b.id, nama: b.nama, kategori: b.kategori, kondisi: b.kondisi, qty, harga: b.harga_beli_terakhir, modal: b.harga_beli_terakhir };
                    }),
                    created_at: jam(tanggal, 8, randInt(0, 50)),
                });
            }
        }

        // Kirim stok gudang -> toko setiap 2 hari (kecuali hari ini)
        if (d % 2 === 0 && !isToday) {
            [2, 3].forEach((tokoId) => {
                const items = stokBarang
                    .filter((b) => db.stok[b.id][tokoId] < b.stok_minimum * 4 && db.stok[b.id][1] > 10)
                    .map((b) => ({ b, qty: Math.min(db.stok[b.id][1] - 5, randInt(20, 35)) }))
                    .filter((x) => x.qty > 0);
                if (!items.length) return;
                const id = ++db.seq.kirim;
                const tgl = tanggal.replace(/-/g, '').slice(2);
                db.kirims.push({
                    id,
                    kode: `KS-${tgl}-${pad(id)}`,
                    tanggal,
                    dari_toko_id: 1,
                    ke_toko_id: tokoId,
                    catatan: 'Restock rutin',
                    user_id: 1,
                    items: items.map(({ b, qty }) => {
                        db.stok[b.id][1] -= qty;
                        db.stok[b.id][tokoId] += qty;
                        return { barang_id: b.id, nama: b.nama, kondisi: b.kondisi, qty };
                    }),
                    created_at: jam(tanggal, 7, randInt(0, 40)),
                });
            });
        }

        // Penjualan harian di toko
        [2, 3].forEach((tokoId) => {
            const weekend = [0, 6].includes(new Date(`${tanggal}T00:00:00Z`).getUTCDay());
            const jumlah = (tokoId === 2 ? randInt(11, 17) : randInt(7, 11)) + (weekend ? 3 : 0);
            for (let n = 0; n < jumlah; n += 1) {
                const h = 8 + Math.floor((n / jumlah) * 13);
                if (isToday && h > nowHour) break;
                const nItem = randInt(1, 4);
                const chosen = new Set();
                const items = [];
                for (let k = 0; k < nItem; k += 1) {
                    const weighted = BARANGS.flatMap((x, idx) => Array(x[7]).fill(idx + 1));
                    const id = pick(weighted);
                    if (chosen.has(id)) continue;
                    chosen.add(id);
                    const b = db.barangs.find((x) => x.id === id);
                    const tanpa = b.kategori === 'Jasa';
                    const qty = tanpa ? 1 : Math.min(randInt(1, b.kondisi === 'Pcs' ? 4 : 2), db.stok[id][tokoId]);
                    if (qty <= 0) continue;
                    if (!tanpa) db.stok[id][tokoId] -= qty;
                    items.push({ barang_id: id, nama: b.nama, kategori: b.kategori, kondisi: b.kondisi, qty, harga: b.harga_jual_terakhir, modal: b.harga_beli_terakhir });
                }
                if (!items.length) continue;
                addTrx({
                    jenis: 'penjualan',
                    toko_id: tokoId,
                    user_id: tokoId === 2 ? 2 : 3,
                    tanggal,
                    pihak_nama: pick(PEMBELI),
                    metode_bayar: pick(METODE),
                    diskon: rand() < 0.08 ? 1000 * randInt(1, 3) : 0,
                    items,
                    created_at: jam(tanggal, h, randInt(0, 59)),
                });
            }
        });

        // Biaya operasional
        const [, , dd] = tanggal.split('-').map(Number);
        const biaya = (toko_id, kategori, keterangan, jumlah, metode = 'Transfer') => {
            const id = ++db.seq.biaya;
            db.biayas.push({
                id,
                kode: `BY-${tanggal.replace(/-/g, '').slice(2)}-${pad(id)}`,
                tanggal,
                toko_id,
                kategori,
                keterangan,
                jumlah,
                metode_bayar: metode,
                bukti: '',
                user_id: 1,
                created_at: jam(tanggal, 10, randInt(0, 59)),
            });
        };
        if (dd === 1) {
            biaya(2, 'Sewa Tempat', 'Sewa ruko bulanan', 1750000);
            biaya(3, 'Sewa Tempat', 'Sewa kios bulanan', 1000000);
        }
        if (dd === 5) {
            biaya(2, 'Listrik & Air', 'Token listrik & PDAM', randInt(30, 40) * 10000);
            biaya(3, 'Listrik & Air', 'Token listrik', randInt(15, 22) * 10000);
            biaya(null, 'Internet & Pulsa', 'Wifi toko & pulsa admin', 250000);
        }
        if (dd === 25) {
            biaya(2, 'Gaji Karyawan', 'Gaji kasir (Sari)', 1900000);
            biaya(3, 'Gaji Karyawan', 'Gaji penjaga cabang (Dodi)', 1700000);
        }
        if (d % 7 === 3) {
            biaya(1, 'Transportasi & Ongkir', 'Bensin pickup antar stok', randInt(6, 10) * 10000, 'Tunai');
        }
        if (d % 10 === 4) {
            biaya(pick([2, 3]), 'Kemasan & Plastik', 'Kantong plastik & lakban', randInt(5, 9) * 10000, 'Tunai');
        }
        if (d % 30 === 12) {
            biaya(null, 'Promosi & Iklan', 'Iklan Facebook & cetak brosur', 200000);
        }
    }

    // Buat beberapa stok sengaja menipis supaya fitur "hampir habis" terlihat
    const tipis = [[3, 3, 2], [8, 3, 5], [12, 2, 3], [6, 3, 0]];
    tipis.forEach(([barangId, tokoId, qty]) => {
        if (db.stok[barangId]) db.stok[barangId][tokoId] = qty;
    });

    return db;
}

/* ----------------------------- Akses DB ----------------------------- */

export function getDb() {
    if (cache) return cache;

    try {
        const raw = localStorage.getItem(DB_KEY);
        if (raw) {
            cache = JSON.parse(raw);
            return cache;
        }
    } catch {
        // data rusak: buat ulang
    }

    cache = seedDb();
    saveDb();
    return cache;
}

export function saveDb() {
    if (!cache) return;
    try {
        localStorage.setItem(DB_KEY, JSON.stringify(cache));
    } catch {
        throw new Error('Penyimpanan browser penuh. Hapus beberapa gambar atau ekspor & reset data.');
    }
}

/** Jalankan perubahan; kalau gagal, data dikembalikan seperti semula. */
export function tx(fn) {
    const db = getDb();
    const backup = JSON.stringify(db);
    try {
        const result = fn(db);
        saveDb();
        return result;
    } catch (err) {
        cache = JSON.parse(backup);
        throw err;
    }
}

export function nextId(db, name) {
    db.seq[name] = (db.seq[name] || 0) + 1;
    return db.seq[name];
}

export function resetDb({ kosong = false } = {}) {
    if (kosong) {
        const fresh = seedDb();
        cache = {
            ...fresh,
            seq: { toko: 2, user: 1, barang: 0, transaksi: 0, kirim: 0, biaya: 0 },
            tokos: fresh.tokos.slice(0, 2).map((t) => (t.id === 2 ? { ...t, nama: 'Toko Saya', kode: 'TK1' } : t)),
            users: fresh.users.slice(0, 1),
            barangs: [],
            stok: {},
            transaksis: [],
            kirims: [],
            biayas: [],
        };
    } else {
        cache = seedDb();
    }
    saveDb();
}

export function exportDbJson() {
    return JSON.stringify(getDb(), null, 2);
}

export function importDbJson(text) {
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.tokos) || !Array.isArray(data.barangs) || !Array.isArray(data.transaksis)) {
        throw new Error('File backup tidak dikenali.');
    }
    data.kirims = data.kirims || [];
    data.biayas = data.biayas || [];
    data.stok = data.stok || {};
    cache = data;
    saveDb();
}
