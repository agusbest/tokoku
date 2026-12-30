/*
 * Batas versi demo: tiap menu hanya boleh menambah sejumlah data baru.
 * Data contoh bawaan tidak dihitung. Ubah DEMO_LIMIT untuk mengganti batasnya.
 */
import { getDb } from './db';

export const DEMO_LIMIT = 50;

const SUMBER = {
    barang: ['barangs', 'barang'],
    toko: ['tokos', 'toko'],
    user: ['users', 'user'],
    biaya: ['biayas', 'biaya'],
    penjualan: ['transaksis', 'transaksi'],
    pembelian: ['transaksis', 'transaksi'],
};

export function getKuota(nama, db = getDb()) {
    const [tabel, seq] = SUMBER[nama];
    const awal = db.demoBase?.[seq] || 0;
    const terpakai = db[tabel].filter((x) => x.id > awal && (tabel !== 'transaksis' || x.jenis === nama)).length;
    return { terpakai, batas: DEMO_LIMIT, penuh: terpakai >= DEMO_LIMIT };
}

export const pesanPenuh = (nama) => `Batas demo tercapai: maksimal ${DEMO_LIMIT} data ${nama} baru. Data tidak bisa ditambah lagi.`;

export function cekKuota(db, nama) {
    if (getKuota(nama, db).penuh) throw new Error(pesanPenuh(nama));
}
