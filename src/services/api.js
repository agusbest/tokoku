/*
|--------------------------------------------------------------------------
| API Tokoku (versi lokal)
|--------------------------------------------------------------------------
| Nama & bentuk fungsi sama seperti versi yang dulu memanggil server Laravel,
| tetapi sekarang semua dihitung langsung dari database lokal (db.js).
| Jadi halaman admin tidak perlu tahu datanya dari mana.
*/

import { addDays, getDb, nextId, nowIso, saveDb, tx } from './db';
import { cekKuota } from './demo';
import { kategoriTanpaStok, todayJakarta } from '../utils';

const wait = (ms = 80) => new Promise((r) => setTimeout(r, ms));

const run = async (fn) => {
    await wait();
    return fn();
};

const fail = (message) => {
    throw new Error(message);
};

const num = (v) => Number(v || 0);
const sameId = (a, b) => String(a) === String(b);
const lower = (v) => String(v || '').trim().toLowerCase();

export const getToken = () => localStorage.getItem('token');
export const clearApiCache = () => {};

/*
|--------------------------------------------------------------------------
| Login & user yang sedang login
|--------------------------------------------------------------------------
*/

const publicUser = (db, u) => {
    if (!u) return null;
    const { password: _password, ...rest } = u;
    return { ...rest, toko: db.tokos.find((t) => t.id === u.toko_id) || null };
};

const meFromToken = (db) => {
    const token = getToken();
    const id = Number(String(token || '').split('.')[1]);
    const u = db.users.find((x) => x.id === id && x.is_active);
    if (!u) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        if (window.location.pathname !== '/login') window.location.href = '/login';
        fail('Sesi login berakhir. Silakan login ulang.');
    }
    return u;
};

const requireAdmin = (me) => {
    if (me.role !== 'admin') fail('Menu ini khusus admin.');
};

export const getCurrentUser = () => {
    try {
        return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
        return null;
    }
};

export const saveCurrentUser = (user) => {
    if (user) {
        localStorage.setItem('user', JSON.stringify(user));
    } else {
        localStorage.removeItem('user');
    }
    window.dispatchEvent(new Event('user-changed'));
};

export const isAdmin = (user = getCurrentUser()) => user?.role === 'admin';

export const login = (email, password) =>
    run(() => {
        const db = getDb();
        const u = db.users.find((x) => lower(x.email) === lower(email));
        if (!u || u.password !== password) fail('Email atau kata sandi salah.');
        if (!u.is_active) fail('Akun ini sedang dinonaktifkan. Hubungi admin.');

        const token = `tk.${u.id}.${Math.random().toString(36).slice(2)}`;
        localStorage.setItem('token', token);
        const user = publicUser(db, u);
        saveCurrentUser(user);
        return { token, user };
    });

export const fetchMe = () =>
    run(() => {
        const db = getDb();
        const user = publicUser(db, meFromToken(db));
        saveCurrentUser(user);
        return user;
    });

export const logout = async () => {
    localStorage.removeItem('token');
    saveCurrentUser(null);
};

/*
|--------------------------------------------------------------------------
| Upload gambar
|--------------------------------------------------------------------------
| - Saat `npm run dev`: file disimpan ke folder public/uploads (lewat plugin
|   kecil di vite.config.js) dan yang disimpan di database hanya path-nya.
| - Saat online di Vercel (tanpa server): gambar dikecilkan lalu disimpan
|   langsung di database browser (data URL), supaya demo tetap jalan.
*/

const compressImage = (file, max = 640, quality = 0.8) =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca gambar.'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
            img.onload = () => {
                const scale = Math.min(1, max / Math.max(img.width, img.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });

export const uploadImage = async (file, folder = 'produk') => {
    if (!file) fail('Pilih gambar dulu.');
    if (!file.type.startsWith('image/')) fail('File harus berupa gambar (JPG, PNG, WEBP).');
    if (file.size > 8 * 1024 * 1024) fail('Ukuran gambar maksimal 8 MB.');

    const dataUrl = await compressImage(file);

    if (import.meta.env.DEV) {
        try {
            const res = await fetch('/__upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ folder, name: file.name, dataUrl }),
            });
            if (res.ok) {
                const data = await res.json();
                if (data.path) return { path: data.path };
            }
        } catch {
            // lanjut ke cadangan
        }
    }

    return { path: dataUrl };
};

/*
|--------------------------------------------------------------------------
| Toko / lokasi
|--------------------------------------------------------------------------
*/

const tokoInfo = (db, id) => {
    const t = db.tokos.find((x) => x.id === Number(id));
    return t ? { id: t.id, nama: t.nama, kode: t.kode, jenis: t.jenis, alamat: t.alamat, telepon: t.telepon, catatan_nota: t.catatan_nota } : null;
};

export const getTokos = () =>
    run(() => {
        const db = getDb();
        const me = meFromToken(db);
        const list = me.role === 'admin' ? db.tokos : db.tokos.filter((t) => t.id === me.toko_id);
        return {
            data: list.map((t) => ({
                ...t,
                users_count: db.users.filter((u) => u.toko_id === t.id).length,
                transaksis_count: db.transaksis.filter((x) => x.toko_id === t.id).length,
            })),
        };
    });

const validToko = (db, payload, ignoreId) => {
    if (!String(payload.nama || '').trim()) fail('Nama toko wajib diisi.');
    const kode = String(payload.kode || '').trim().toUpperCase();
    if (!kode) fail('Kode toko wajib diisi.');
    if (db.tokos.some((t) => t.kode === kode && t.id !== ignoreId)) fail(`Kode ${kode} sudah dipakai toko lain.`);
    return {
        nama: String(payload.nama).trim(),
        kode,
        jenis: 'toko',
        alamat: payload.alamat || '',
        telepon: payload.telepon || '',
        catatan_nota: payload.catatan_nota || '',
        is_active: payload.is_active !== false,
    };
};

export const createToko = (payload) =>
    run(() =>
        tx((db) => {
            requireAdmin(meFromToken(db));
            cekKuota(db, 'toko');
            const toko = { id: nextId(db, 'toko'), ...validToko(db, payload), created_at: nowIso() };
            db.tokos.push(toko);
            Object.values(db.stok).forEach((s) => {
                s[toko.id] = 0;
            });
            return { message: `Toko ${toko.nama} ditambahkan.`, data: toko };
        }),
    );

export const updateToko = (id, payload) =>
    run(() =>
        tx((db) => {
            requireAdmin(meFromToken(db));
            const t = db.tokos.find((x) => x.id === Number(id)) || fail('Toko tidak ditemukan.');
            Object.assign(t, validToko(db, payload, t.id));
            return { message: 'Data toko diperbarui.', data: t };
        }),
    );

export const deleteToko = (id) =>
    run(() =>
        tx((db) => {
            requireAdmin(meFromToken(db));
            const tid = Number(id);
            if (db.users.some((u) => u.toko_id === tid) || db.transaksis.some((t) => t.toko_id === tid)) {
                fail('Toko masih punya user atau transaksi. Nonaktifkan saja.');
            }
            db.tokos = db.tokos.filter((t) => t.id !== tid);
            Object.values(db.stok).forEach((s) => delete s[tid]);
            return { message: 'Toko dihapus.' };
        }),
    );

/*
|--------------------------------------------------------------------------
| User
|--------------------------------------------------------------------------
*/

export const getUsers = () =>
    run(() => {
        const db = getDb();
        requireAdmin(meFromToken(db));
        return { data: db.users.map((u) => publicUser(db, u)) };
    });

const validUser = (db, payload, editing) => {
    const name = String(payload.name || '').trim();
    const email = lower(payload.email);
    if (!name) fail('Nama wajib diisi.');
    if (!/^\S+@\S+\.\S+$/.test(email)) fail('Format email tidak valid.');
    if (db.users.some((u) => lower(u.email) === email && u.id !== editing?.id)) fail('Email sudah dipakai user lain.');
    const role = payload.role === 'admin' ? 'admin' : 'karyawan';
    const toko_id = payload.toko_id ? Number(payload.toko_id) : null;
    if (role === 'karyawan' && !toko_id) fail('Karyawan wajib punya toko.');
    if (!editing && String(payload.password || '').length < 6) fail('Kata sandi minimal 6 karakter.');
    if (payload.password && String(payload.password).length < 6) fail('Kata sandi minimal 6 karakter.');
    return { name, email, role, toko_id, is_active: payload.is_active !== false };
};

export const createUser = (payload) =>
    run(() =>
        tx((db) => {
            requireAdmin(meFromToken(db));
            cekKuota(db, 'user');
            const u = { id: nextId(db, 'user'), ...validUser(db, payload), password: payload.password, created_at: nowIso() };
            db.users.push(u);
            return { message: `User ${u.name} ditambahkan.`, data: publicUser(db, u) };
        }),
    );

export const updateUser = (id, payload) =>
    run(() =>
        tx((db) => {
            const me = meFromToken(db);
            requireAdmin(me);
            const u = db.users.find((x) => x.id === Number(id)) || fail('User tidak ditemukan.');
            const data = validUser(db, payload, u);
            if (u.id === me.id) {
                data.role = 'admin';
                data.is_active = true;
            }
            Object.assign(u, data);
            if (payload.password) u.password = payload.password;
            if (u.id === me.id) saveCurrentUser(publicUser(db, u));
            return { message: 'Data user diperbarui.', data: publicUser(db, u) };
        }),
    );

export const deleteUser = (id) =>
    run(() =>
        tx((db) => {
            const me = meFromToken(db);
            requireAdmin(me);
            if (me.id === Number(id)) fail('Tidak bisa menghapus akun sendiri.');
            db.users = db.users.filter((u) => u.id !== Number(id));
            return { message: 'User dihapus.' };
        }),
    );

/*
|--------------------------------------------------------------------------
| Barang & stok
|--------------------------------------------------------------------------
*/

const stokOf = (db, barangId) => {
    if (!db.stok[barangId]) db.stok[barangId] = {};
    return db.stok[barangId];
};

const totalStok = (db, barangId, tokoIds) =>
    tokoIds.reduce((s, id) => s + num(db.stok[barangId]?.[id]), 0);

const matchSearch = (b, search, kategori) =>
    (!search || lower(b.nama).includes(lower(search)) || lower(b.kategori).includes(lower(search))) &&
    (!kategori || b.kategori === kategori);

export const getBarangs = (filters = {}) =>
    run(() => {
        const db = getDb();
        requireAdmin(meFromToken(db));
        const ids = db.tokos.map((t) => t.id);
        const data = db.barangs
            .filter((b) => matchSearch(b, filters.search, filters.kategori))
            .map((b) => ({ ...b, tanpa_stok: kategoriTanpaStok(b.kategori), total_stok: totalStok(db, b.id, ids) }))
            .sort((a, b) => a.nama.localeCompare(b.nama));
        return { data };
    });

const validBarang = (db, payload, ignoreId) => {
    const nama = String(payload.nama || '').trim();
    if (!nama) fail('Nama barang wajib diisi.');
    const kategori = payload.kategori || 'Lainnya';
    const kondisi = payload.kondisi || 'Pcs';
    if (db.barangs.some((b) => b.id !== ignoreId && lower(b.nama) === lower(nama) && b.kategori === kategori && b.kondisi === kondisi)) {
        fail('Barang dengan nama, kategori & satuan yang sama sudah ada.');
    }
    return {
        nama,
        kategori,
        kondisi,
        sku: String(payload.sku || '').trim(),
        harga_beli_terakhir: num(payload.harga_beli_terakhir),
        harga_jual_terakhir: num(payload.harga_jual_terakhir),
        stok_minimum: num(payload.stok_minimum),
        is_active: payload.is_active !== false,
        gambar: payload.gambar || '',
    };
};

export const createBarang = (payload) =>
    run(() =>
        tx((db) => {
            requireAdmin(meFromToken(db));
            cekKuota(db, 'barang');
            const b = { id: nextId(db, 'barang'), ...validBarang(db, payload), created_at: nowIso() };
            db.barangs.push(b);
            const s = stokOf(db, b.id);
            db.tokos.forEach((t) => {
                s[t.id] = 0;
            });
            return { message: `Barang ${b.nama} ditambahkan.`, data: b };
        }),
    );

export const updateBarang = (id, payload) =>
    run(() =>
        tx((db) => {
            requireAdmin(meFromToken(db));
            const b = db.barangs.find((x) => x.id === Number(id)) || fail('Barang tidak ditemukan.');
            Object.assign(b, validBarang(db, payload, b.id));
            return { message: 'Barang diperbarui.', data: b };
        }),
    );

export const deleteBarang = (id) =>
    run(() =>
        tx((db) => {
            requireAdmin(meFromToken(db));
            const bid = Number(id);
            const dipakai =
                db.transaksis.some((t) => t.items.some((i) => i.barang_id === bid)) ||
                db.kirims.some((k) => k.items.some((i) => i.barang_id === bid));
            if (dipakai) fail('Barang sudah punya riwayat transaksi. Nonaktifkan saja supaya riwayat tetap rapi.');
            db.barangs = db.barangs.filter((b) => b.id !== bid);
            delete db.stok[bid];
            return { message: 'Barang dihapus.' };
        }),
    );

export const getStok = (filters = {}) =>
    run(() => {
        const db = getDb();
        const me = meFromToken(db);
        const admin = me.role === 'admin';
        const tokos = db.tokos.filter((t) => t.is_active && (admin || t.id === me.toko_id));
        const ids = tokos.map((t) => t.id);
        const gudangIds = tokos.filter((t) => t.jenis === 'gudang').map((t) => t.id);
        const tokoIds = tokos.filter((t) => t.jenis !== 'gudang').map((t) => t.id);

        const data = db.barangs
            .filter((b) => matchSearch(b, filters.search, filters.kategori))
            .map((b) => {
                const tanpa = kategoriTanpaStok(b.kategori);
                const stok = Object.fromEntries(ids.map((id) => [id, num(db.stok[b.id]?.[id])]));
                const min = Math.max(1, num(b.stok_minimum));
                return {
                    ...b,
                    tanpa_stok: tanpa,
                    stok,
                    total: totalStok(db, b.id, ids),
                    stok_gudang: totalStok(db, b.id, gudangIds),
                    perlu_kirim: tanpa || !b.is_active ? [] : tokoIds.filter((id) => stok[id] < min),
                };
            })
            .sort((a, b) => a.nama.localeCompare(b.nama));

        const stokRows = data.filter((b) => !b.tanpa_stok);
        return {
            data,
            tokos,
            meta: {
                total_unit: stokRows.reduce((s, b) => s + Math.max(0, b.total), 0),
                jenis_barang: stokRows.length,
                perlu_kirim: stokRows.filter((b) => b.perlu_kirim.length > 0).length,
                habis: stokRows.filter((b) => b.total <= 0).length,
                nilai_stok: stokRows.reduce((s, b) => s + Math.max(0, b.total) * num(b.harga_beli_terakhir), 0),
            },
        };
    });

export const updateStok = (id, payload) =>
    run(() =>
        tx((db) => {
            requireAdmin(meFromToken(db));
            const b = db.barangs.find((x) => x.id === Number(id)) || fail('Barang tidak ditemukan.');
            const s = stokOf(db, b.id);
            Object.entries(payload.stok || {}).forEach(([tokoId, qty]) => {
                if (qty === null || qty === '' || Number.isNaN(Number(qty))) return;
                if (Number(qty) < 0) fail('Stok tidak boleh minus.');
                s[tokoId] = Number(qty);
            });
            return { message: `Stok ${b.nama} disimpan.` };
        }),
    );

/*
|--------------------------------------------------------------------------
| Transaksi: penjualan & pembelian
|--------------------------------------------------------------------------
*/

const userInfo = (db, id) => {
    const u = db.users.find((x) => x.id === id);
    return u ? { id: u.id, name: u.name } : null;
};

const withRelasi = (db, t) => ({ ...t, toko: tokoInfo(db, t.toko_id), user: userInfo(db, t.user_id) });

const inRange = (tanggal, dari, sampai) => (!dari || tanggal >= dari) && (!sampai || tanggal <= sampai);

// Karyawan hanya melihat tokonya sendiri & transaksi hari ini
const scopeFilter = (me, filters) => {
    if (me.role === 'admin') return filters;
    const today = todayJakarta();
    return { ...filters, toko_id: me.toko_id, dari: today, sampai: today };
};

const filterTransaksi = (db, filters) =>
    db.transaksis.filter(
        (t) =>
            (!filters.jenis || t.jenis === filters.jenis) &&
            (!filters.toko_id || sameId(t.toko_id, filters.toko_id)) &&
            inRange(t.tanggal, filters.dari, filters.sampai),
    );

export const getTransaksis = (filters = {}) =>
    run(() => {
        const db = getDb();
        const f = scopeFilter(meFromToken(db), filters);
        const q = lower(f.search);
        let rows = filterTransaksi(db, f)
            .filter(
                (t) =>
                    !q ||
                    lower(t.kode).includes(q) ||
                    lower(t.pihak_nama).includes(q) ||
                    lower(t.pihak_kontak).includes(q) ||
                    t.items.some((i) => lower(i.nama).includes(q)),
            )
            .sort((a, b) => (b.tanggal + b.created_at).localeCompare(a.tanggal + a.created_at));

        const meta = {
            jumlah: rows.length,
            qty: rows.reduce((s, t) => s + t.items.reduce((a, i) => a + num(i.qty), 0), 0),
            total: rows.reduce((s, t) => s + num(t.total), 0),
        };
        if (f.limit) rows = rows.slice(0, Number(f.limit));

        return { data: rows.map((t) => withRelasi(db, t)), meta };
    });

const filterBiaya = (db, f) =>
    db.biayas.filter(
        (b) => inRange(b.tanggal, f.dari, f.sampai) && (!f.toko_id || sameId(b.toko_id, f.toko_id)),
    );

const hppTrx = (t) => t.items.reduce((s, i) => s + num(i.qty) * num(i.modal), 0);

export const getRingkasanTransaksi = (dari = '', sampai = '', tokoId = '') =>
    run(() => {
        const db = getDb();
        const f = scopeFilter(meFromToken(db), { dari, sampai, toko_id: tokoId });
        const rows = filterTransaksi(db, f);
        const sum = (jenis) => {
            const list = rows.filter((t) => t.jenis === jenis);
            return {
                total: list.reduce((s, t) => s + num(t.total), 0),
                jumlah: list.length,
                qty: list.reduce((s, t) => s + t.items.reduce((a, i) => a + num(i.qty), 0), 0),
            };
        };
        const penjualan = sum('penjualan');
        const pembelian = sum('pembelian');
        const hpp = rows.filter((t) => t.jenis === 'penjualan').reduce((s, t) => s + hppTrx(t), 0);
        const biayaList = filterBiaya(db, f);
        const biaya = { total: biayaList.reduce((s, b) => s + num(b.jumlah), 0), jumlah: biayaList.length };

        // Grafik harian (maks. 31 hari terakhir dari periode)
        const harianMap = {};
        rows.forEach((t) => {
            harianMap[t.tanggal] = harianMap[t.tanggal] || { tanggal: t.tanggal, penjualan: 0, pembelian: 0 };
            harianMap[t.tanggal][t.jenis] += num(t.total);
        });
        const harian = Object.values(harianMap)
            .sort((a, b) => a.tanggal.localeCompare(b.tanggal))
            .slice(-31);

        const per_toko = db.tokos
            .filter((t) => t.is_active && t.jenis !== 'gudang')
            .map((t) => {
                const list = rows.filter((r) => r.toko_id === t.id);
                return {
                    toko_id: t.id,
                    kode: t.kode,
                    nama: t.nama,
                    penjualan: list.filter((r) => r.jenis === 'penjualan').reduce((s, r) => s + num(r.total), 0),
                    pembelian: list.filter((r) => r.jenis === 'pembelian').reduce((s, r) => s + num(r.total), 0),
                    jumlah: list.length,
                };
            });

        return {
            data: {
                penjualan,
                pembelian,
                selisih: penjualan.total - pembelian.total,
                hpp,
                laba_kotor: penjualan.total - hpp,
                biaya,
                laba_bersih: penjualan.total - hpp - biaya.total,
                harian,
                per_toko,
            },
        };
    });

const nextKode = (list, prefix, tanggal) => {
    const tgl = tanggal.replace(/-/g, '').slice(2);
    const head = `${prefix}-${tgl}-`;
    const max = list
        .filter((x) => String(x.kode).startsWith(head))
        .reduce((m, x) => Math.max(m, Number(String(x.kode).slice(head.length)) || 0), 0);
    return `${head}${String(max + 1).padStart(3, '0')}`;
};

// Terapkan (arah = 1) atau batalkan (arah = -1) efek transaksi ke stok
const applyStok = (db, trx, arah) => {
    trx.items.forEach((i) => {
        if (!i.barang_id || kategoriTanpaStok(i.kategori)) return;
        const s = stokOf(db, i.barang_id);
        const delta = (trx.jenis === 'pembelian' ? 1 : -1) * num(i.qty) * arah;
        s[trx.toko_id] = num(s[trx.toko_id]) + delta;
    });
};

const cekStokCukup = (db, trx) => {
    if (trx.jenis !== 'penjualan') return;
    const butuh = {};
    trx.items.forEach((i) => {
        if (kategoriTanpaStok(i.kategori)) return;
        butuh[i.barang_id] = (butuh[i.barang_id] || 0) + num(i.qty);
    });
    Object.entries(butuh).forEach(([barangId, qty]) => {
        const ada = num(db.stok[barangId]?.[trx.toko_id]);
        if (ada < qty) {
            const b = db.barangs.find((x) => x.id === Number(barangId));
            fail(`Stok "${b?.nama}" di toko ini tinggal ${ada}, tidak cukup untuk ${qty}.`);
        }
    });
};

const buildTrx = (db, me, payload, existing) => {
    const jenis = existing?.jenis || (payload.jenis === 'pembelian' ? 'pembelian' : 'penjualan');
    const today = todayJakarta();
    const toko_id = me.role === 'admin' ? Number(payload.toko_id || existing?.toko_id) : me.toko_id;
    const toko = db.tokos.find((t) => t.id === toko_id) || fail('Pilih toko dulu.');
    if (jenis === 'penjualan' && toko.jenis === 'gudang') fail('Penjualan dicatat di toko, bukan di gudang.');

    const tanggal = me.role === 'admin' ? payload.tanggal || today : existing?.tanggal || today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) fail('Tanggal tidak valid.');
    if (!String(payload.pihak_nama || '').trim()) fail(jenis === 'penjualan' ? 'Nama pembeli wajib diisi.' : 'Nama pemasok wajib diisi.');

    const rawItems = (payload.items || []).filter((i) => String(i.nama || '').trim());
    if (!rawItems.length) fail('Isi minimal 1 barang.');

    const items = rawItems.map((i) => {
        const qty = num(i.qty);
        const harga = num(i.harga);
        if (qty <= 0) fail(`Jumlah "${i.nama}" harus lebih dari 0.`);
        if (harga < 0) fail(`Harga "${i.nama}" tidak boleh minus.`);

        const nama = String(i.nama).trim();
        const kategori = i.kategori || 'Lainnya';
        const kondisi = i.kondisi || 'Pcs';
        let b = db.barangs.find((x) => lower(x.nama) === lower(nama) && x.kategori === kategori && x.kondisi === kondisi);

        if (!b) {
            // Barang baru otomatis masuk daftar barang
            cekKuota(db, 'barang');
            b = {
                id: nextId(db, 'barang'),
                nama,
                kategori,
                kondisi,
                sku: '',
                harga_beli_terakhir: jenis === 'pembelian' ? harga : 0,
                harga_jual_terakhir: jenis === 'penjualan' ? harga : 0,
                stok_minimum: 2,
                is_active: true,
                gambar: '',
                created_at: nowIso(),
            };
            db.barangs.push(b);
            const s = stokOf(db, b.id);
            db.tokos.forEach((t) => {
                s[t.id] = 0;
            });
        }

        // Modal (HPP) dipakai untuk menghitung laba di laporan
        const lama = existing?.items.find((x) => x.barang_id === b.id);
        const modal = jenis === 'pembelian' ? harga : lama ? num(lama.modal) : num(b.harga_beli_terakhir);

        return { barang_id: b.id, nama: b.nama, kategori: b.kategori, kondisi: b.kondisi, qty, harga, modal };
    });

    const subtotal = items.reduce((s, i) => s + i.qty * i.harga, 0);
    const diskon = Math.min(Math.max(0, num(payload.diskon)), subtotal);

    return {
        jenis,
        toko_id,
        tanggal,
        pihak_nama: String(payload.pihak_nama).trim(),
        pihak_kontak: payload.pihak_kontak || '',
        items,
        subtotal,
        diskon,
        total: subtotal - diskon,
        metode_bayar: payload.metode_bayar || 'Tunai',
        catatan: payload.catatan || '',
    };
};

const updateHargaTerakhir = (db, trx) => {
    trx.items.forEach((i) => {
        const b = db.barangs.find((x) => x.id === i.barang_id);
        if (!b || !i.harga) return;
        if (trx.jenis === 'pembelian') b.harga_beli_terakhir = i.harga;
        else b.harga_jual_terakhir = i.harga;
    });
};

export const createTransaksi = (payload) =>
    run(() =>
        tx((db) => {
            const me = meFromToken(db);
            const data = buildTrx(db, me, payload);
            cekKuota(db, data.jenis);
            cekStokCukup(db, data);
            const trx = {
                id: nextId(db, 'transaksi'),
                kode: nextKode(db.transaksis, data.jenis === 'penjualan' ? 'JL' : 'BL', data.tanggal),
                ...data,
                user_id: me.id,
                created_at: nowIso(),
            };
            db.transaksis.push(trx);
            applyStok(db, trx, 1);
            updateHargaTerakhir(db, trx);
            return {
                message: trx.jenis === 'penjualan' ? `Penjualan ${trx.kode} tersimpan. Stok berkurang otomatis.` : `Pembelian ${trx.kode} tersimpan. Stok bertambah otomatis.`,
                data: withRelasi(db, trx),
            };
        }),
    );

export const updateTransaksi = (id, payload) =>
    run(() =>
        tx((db) => {
            const me = meFromToken(db);
            const trx = db.transaksis.find((t) => t.id === Number(id)) || fail('Transaksi tidak ditemukan.');
            if (me.role !== 'admin' && (trx.toko_id !== me.toko_id || trx.tanggal !== todayJakarta())) {
                fail('Karyawan hanya bisa mengubah transaksi hari ini di tokonya.');
            }
            applyStok(db, trx, -1);
            const data = buildTrx(db, me, payload, trx);
            cekStokCukup(db, data);
            Object.assign(trx, data, { updated_at: nowIso() });
            applyStok(db, trx, 1);
            updateHargaTerakhir(db, trx);
            return { message: `Transaksi ${trx.kode} diperbarui. Stok sudah disesuaikan.`, data: withRelasi(db, trx) };
        }),
    );

export const deleteTransaksi = (id) =>
    run(() =>
        tx((db) => {
            requireAdmin(meFromToken(db));
            const trx = db.transaksis.find((t) => t.id === Number(id)) || fail('Transaksi tidak ditemukan.');
            applyStok(db, trx, -1);
            if (trx.jenis === 'pembelian') {
                trx.items.forEach((i) => {
                    if (num(db.stok[i.barang_id]?.[trx.toko_id]) < 0) {
                        fail(`Tidak bisa dihapus: "${i.nama}" sudah terjual/terkirim sehingga stok jadi minus.`);
                    }
                });
            }
            db.transaksis = db.transaksis.filter((t) => t.id !== trx.id);
            return { message: 'Transaksi dihapus.' };
        }),
    );

/*
|--------------------------------------------------------------------------
| Kirim stok antar lokasi (gudang -> toko)
|--------------------------------------------------------------------------
*/

const kirimRelasi = (db, k) => ({ ...k, dari: tokoInfo(db, k.dari_toko_id), ke: tokoInfo(db, k.ke_toko_id), user: userInfo(db, k.user_id) });

export const getKirimStok = (filters = {}) =>
    run(() => {
        const db = getDb();
        const me = meFromToken(db);
        const rows = db.kirims
            .filter(
                (k) =>
                    inRange(k.tanggal, filters.dari, filters.sampai) &&
                    (me.role === 'admin' || k.ke_toko_id === me.toko_id || k.dari_toko_id === me.toko_id),
            )
            .sort((a, b) => (b.tanggal + b.created_at).localeCompare(a.tanggal + a.created_at));
        return {
            data: rows.map((k) => kirimRelasi(db, k)),
            meta: { jumlah: rows.length, qty: rows.reduce((s, k) => s + k.items.reduce((a, i) => a + num(i.qty), 0), 0) },
        };
    });

export const createKirimStok = (payload) =>
    run(() =>
        tx((db) => {
            const me = meFromToken(db);
            requireAdmin(me);
            const dari = Number(payload.dari_toko_id);
            const ke = Number(payload.ke_toko_id);
            if (!dari || !ke) fail('Pilih lokasi asal dan tujuan.');
            if (dari === ke) fail('Lokasi asal dan tujuan tidak boleh sama.');
            const items = (payload.items || []).filter((i) => i.barang_id && num(i.qty) > 0);
            if (!items.length) fail('Isi minimal 1 barang yang dikirim.');

            const id = nextId(db, 'kirim');
            const tanggal = payload.tanggal || todayJakarta();
            const k = {
                id,
                kode: nextKode(db.kirims, 'KS', tanggal),
                tanggal,
                dari_toko_id: dari,
                ke_toko_id: ke,
                catatan: payload.catatan || '',
                user_id: me.id,
                created_at: nowIso(),
                items: items.map((i) => {
                    const b = db.barangs.find((x) => x.id === Number(i.barang_id)) || fail('Barang tidak ditemukan.');
                    const s = stokOf(db, b.id);
                    if (num(s[dari]) < num(i.qty)) fail(`Stok "${b.nama}" di lokasi asal tinggal ${num(s[dari])}.`);
                    s[dari] = num(s[dari]) - num(i.qty);
                    s[ke] = num(s[ke]) + num(i.qty);
                    return { barang_id: b.id, nama: b.nama, kondisi: b.kondisi, qty: num(i.qty) };
                }),
            };
            db.kirims.push(k);
            return { message: `Kiriman ${k.kode} tercatat. Stok sudah dipindahkan.`, data: kirimRelasi(db, k) };
        }),
    );

export const deleteKirimStok = (id) =>
    run(() =>
        tx((db) => {
            requireAdmin(meFromToken(db));
            const k = db.kirims.find((x) => x.id === Number(id)) || fail('Kiriman tidak ditemukan.');
            k.items.forEach((i) => {
                const s = stokOf(db, i.barang_id);
                if (num(s[k.ke_toko_id]) < num(i.qty)) fail(`Tidak bisa dibatalkan: "${i.nama}" di lokasi tujuan sudah terjual.`);
                s[k.ke_toko_id] = num(s[k.ke_toko_id]) - num(i.qty);
                s[k.dari_toko_id] = num(s[k.dari_toko_id]) + num(i.qty);
            });
            db.kirims = db.kirims.filter((x) => x.id !== k.id);
            return { message: `Kiriman ${k.kode} dibatalkan. Stok dikembalikan.` };
        }),
    );

/*
|--------------------------------------------------------------------------
| Biaya operasional
|--------------------------------------------------------------------------
*/

const biayaRelasi = (db, b) => ({ ...b, toko: tokoInfo(db, b.toko_id), user: userInfo(db, b.user_id) });

export const getBiayas = (filters = {}) =>
    run(() => {
        const db = getDb();
        const me = meFromToken(db);
        const f = me.role === 'admin' ? filters : { ...filters, toko_id: me.toko_id };
        const q = lower(f.search);
        const rows = filterBiaya(db, f)
            .filter((b) => !f.kategori || b.kategori === f.kategori)
            .filter((b) => !q || lower(b.keterangan).includes(q) || lower(b.kategori).includes(q) || lower(b.kode).includes(q))
            .sort((a, b) => (b.tanggal + b.created_at).localeCompare(a.tanggal + a.created_at));

        const perKategori = {};
        rows.forEach((b) => {
            perKategori[b.kategori] = (perKategori[b.kategori] || 0) + num(b.jumlah);
        });

        return {
            data: rows.map((b) => biayaRelasi(db, b)),
            meta: {
                jumlah: rows.length,
                total: rows.reduce((s, b) => s + num(b.jumlah), 0),
                per_kategori: Object.entries(perKategori)
                    .map(([kategori, total]) => ({ kategori, total }))
                    .sort((a, b) => b.total - a.total),
            },
        };
    });

const validBiaya = (db, me, payload) => {
    const jumlah = num(payload.jumlah);
    if (jumlah <= 0) fail('Jumlah biaya harus lebih dari 0.');
    if (!payload.kategori) fail('Pilih kategori biaya.');
    const toko_id = me.role === 'admin' ? (payload.toko_id ? Number(payload.toko_id) : null) : me.toko_id;
    return {
        tanggal: me.role === 'admin' ? payload.tanggal || todayJakarta() : todayJakarta(),
        toko_id,
        kategori: payload.kategori,
        keterangan: String(payload.keterangan || '').trim(),
        jumlah,
        metode_bayar: payload.metode_bayar || 'Tunai',
        bukti: payload.bukti || '',
    };
};

export const createBiaya = (payload) =>
    run(() =>
        tx((db) => {
            const me = meFromToken(db);
            const data = validBiaya(db, me, payload);
            cekKuota(db, 'biaya');
            const b = { id: nextId(db, 'biaya'), kode: nextKode(db.biayas, 'BY', data.tanggal), ...data, user_id: me.id, created_at: nowIso() };
            db.biayas.push(b);
            return { message: `Biaya ${b.kode} tersimpan.`, data: biayaRelasi(db, b) };
        }),
    );

export const updateBiaya = (id, payload) =>
    run(() =>
        tx((db) => {
            const me = meFromToken(db);
            const b = db.biayas.find((x) => x.id === Number(id)) || fail('Biaya tidak ditemukan.');
            if (me.role !== 'admin' && (b.toko_id !== me.toko_id || b.tanggal !== todayJakarta())) {
                fail('Karyawan hanya bisa mengubah biaya hari ini di tokonya.');
            }
            Object.assign(b, validBiaya(db, me, payload), { updated_at: nowIso() });
            return { message: 'Biaya diperbarui.', data: biayaRelasi(db, b) };
        }),
    );

export const deleteBiaya = (id) =>
    run(() =>
        tx((db) => {
            requireAdmin(meFromToken(db));
            db.biayas = db.biayas.filter((b) => b.id !== Number(id));
            return { message: 'Biaya dihapus.' };
        }),
    );

/*
|--------------------------------------------------------------------------
| Laporan laba rugi & analisa penjualan
|--------------------------------------------------------------------------
*/

export const getLaporan = (dari = '', sampai = '', tokoId = '') =>
    run(() => {
        const db = getDb();
        requireAdmin(meFromToken(db));
        const f = { dari, sampai, toko_id: tokoId };
        const rows = filterTransaksi(db, f);
        const jual = rows.filter((t) => t.jenis === 'penjualan');
        const beli = rows.filter((t) => t.jenis === 'pembelian');
        const biayaList = filterBiaya(db, f);

        const penjualan_kotor = jual.reduce((s, t) => s + num(t.subtotal), 0);
        const diskon = jual.reduce((s, t) => s + num(t.diskon), 0);
        const penjualan_bersih = penjualan_kotor - diskon;
        const hpp = jual.reduce((s, t) => s + hppTrx(t), 0);
        const laba_kotor = penjualan_bersih - hpp;
        const total_biaya = biayaList.reduce((s, b) => s + num(b.jumlah), 0);
        const laba_bersih = laba_kotor - total_biaya;
        const total_pembelian = beli.reduce((s, t) => s + num(t.total), 0);

        const groupBy = (list, keyFn, valFn) => {
            const map = {};
            list.forEach((x) => {
                const k = keyFn(x);
                map[k] = (map[k] || 0) + valFn(x);
            });
            return map;
        };

        const biaya_per_kategori = Object.entries(groupBy(biayaList, (b) => b.kategori, (b) => num(b.jumlah)))
            .map(([kategori, total]) => ({ kategori, total }))
            .sort((a, b) => b.total - a.total);

        // Produk: qty, omzet, laba per barang
        const produk = {};
        jual.forEach((t) => {
            const faktor = t.subtotal ? (t.subtotal - t.diskon) / t.subtotal : 1;
            t.items.forEach((i) => {
                const key = i.barang_id || i.nama;
                const p = (produk[key] = produk[key] || { barang_id: i.barang_id, nama: i.nama, kategori: i.kategori, satuan: i.kondisi, qty: 0, omzet: 0, modal: 0 });
                p.qty += num(i.qty);
                p.omzet += num(i.qty) * num(i.harga) * faktor;
                p.modal += num(i.qty) * num(i.modal);
            });
        });
        const produkList = Object.values(produk).map((p) => {
            const b = db.barangs.find((x) => x.id === p.barang_id);
            return { ...p, omzet: Math.round(p.omzet), laba: Math.round(p.omzet - p.modal), gambar: b?.gambar || '' };
        });

        const per_kategori = Object.values(
            produkList.reduce((acc, p) => {
                const k = p.kategori || 'Lainnya';
                acc[k] = acc[k] || { kategori: k, qty: 0, omzet: 0, laba: 0 };
                acc[k].qty += p.qty;
                acc[k].omzet += p.omzet;
                acc[k].laba += p.laba;
                return acc;
            }, {}),
        ).sort((a, b) => b.omzet - a.omzet);

        const per_metode = Object.entries(groupBy(jual, (t) => t.metode_bayar || 'Tunai', (t) => num(t.total)))
            .map(([metode, total]) => ({ metode, total, jumlah: jual.filter((t) => (t.metode_bayar || 'Tunai') === metode).length }))
            .sort((a, b) => b.total - a.total);

        // Harian: lengkapi setiap tanggal dalam periode (maks 92 hari terakhir)
        const tanggalList = [...rows.map((t) => t.tanggal), ...biayaList.map((b) => b.tanggal)].sort();
        const awal = dari || tanggalList[0] || todayJakarta();
        const akhir = sampai || todayJakarta();
        const harian = [];
        for (let d = awal, n = 0; d <= akhir && n < 400; d = addDays(d, 1), n += 1) {
            const j = jual.filter((t) => t.tanggal === d);
            const pj = j.reduce((s, t) => s + num(t.total), 0);
            const hp = j.reduce((s, t) => s + hppTrx(t), 0);
            const by = biayaList.filter((b) => b.tanggal === d).reduce((s, b) => s + num(b.jumlah), 0);
            harian.push({ tanggal: d, penjualan: pj, hpp: hp, biaya: by, laba: pj - hp - by, transaksi: j.length });
        }

        const per_toko = db.tokos.map((t) => {
            const tj = jual.filter((x) => x.toko_id === t.id);
            const pj = tj.reduce((s, x) => s + num(x.total), 0);
            const hp = tj.reduce((s, x) => s + hppTrx(x), 0);
            const by = biayaList.filter((b) => b.toko_id === t.id).reduce((s, b) => s + num(b.jumlah), 0);
            return { toko_id: t.id, kode: t.kode, nama: t.nama, jenis: t.jenis, penjualan: pj, hpp: hp, biaya: by, laba: pj - hp - by, transaksi: tj.length };
        });
        const biaya_umum = biayaList.filter((b) => !b.toko_id).reduce((s, b) => s + num(b.jumlah), 0);

        return {
            data: {
                periode: { dari: awal, sampai: akhir },
                penjualan_kotor,
                diskon,
                penjualan_bersih,
                hpp,
                laba_kotor,
                total_biaya,
                laba_bersih,
                margin: penjualan_bersih ? laba_bersih / penjualan_bersih : 0,
                total_pembelian,
                jumlah_transaksi: jual.length,
                rata_transaksi: jual.length ? penjualan_bersih / jual.length : 0,
                qty_terjual: jual.reduce((s, t) => s + t.items.reduce((a, i) => a + num(i.qty), 0), 0),
                kas_masuk: penjualan_bersih,
                kas_keluar: total_pembelian + total_biaya,
                biaya_per_kategori,
                produk_terlaris: [...produkList].sort((a, b) => b.qty - a.qty),
                produk_terlaba: [...produkList].sort((a, b) => b.laba - a.laba),
                per_kategori,
                per_metode,
                per_toko,
                biaya_umum,
                harian,
                transaksi: jual.map((t) => withRelasi(db, t)),
                biaya: biayaList.map((b) => biayaRelasi(db, b)),
            },
        };
    });

/*
|--------------------------------------------------------------------------
| Data demo: backup, restore & reset
|--------------------------------------------------------------------------
*/

export { exportDbJson, importDbJson, resetDb } from './db';

export const getDbInfo = () => {
    const db = getDb();
    let bytes = 0;
    try {
        bytes = (localStorage.getItem('tokoku_db_v1') || '').length * 2;
    } catch {
        bytes = 0;
    }
    return {
        barang: db.barangs.length,
        transaksi: db.transaksis.length,
        biaya: db.biayas.length,
        kirim: db.kirims.length,
        bytes,
    };
};

// Simpan ulang (dipakai setelah import)
export const persist = () => saveDb();
