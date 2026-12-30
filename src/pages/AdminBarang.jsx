import { useCallback, useEffect, useRef, useState } from "react";
import AdminNavbar from "../components/AdminNavbar";
import Pagination from "../components/Pagination";
import usePagination from "../hooks/usePagination";
import IconButton from '../components/IconButton';
import {
  createBarang,
  deleteBarang,
  getBarangs,
  logout,
  updateBarang,
  uploadImage,
} from "../services/api";
import { formatAngka, formatRupiah, kategoriTanpaStok } from "../utils";
import { KATEGORI, SATUAN } from "../constants";

import Loader from '../components/Loader';
import KuotaDemo from '../components/KuotaDemo';
import { getKuota } from '../services/demo';

const KONDISI = SATUAN;

const emptyForm = {
  nama: "",
  kategori: KATEGORI[0],
  kondisi: SATUAN[0],
  sku: "",
  gambar: "",
  harga_beli_terakhir: "",
  harga_jual_terakhir: "",
  stok_minimum: 2,
  is_active: true,
};

/*
 * Master Barang (khusus admin).
 * Barang di sini yang dipilih saat Pembelian, Penjualan & Stok Awal.
 * Foto barang bisa di-upload (disimpan ke folder public/uploads saat dev).
 */
function AdminBarang() {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");
  const [kategori, setKategori] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const res = await getBarangs({ search, kategori });
      setRows(res.data || []);
    } catch (err) {
      setError(err.message || "Gagal memuat barang.");
    } finally {
      setLoading(false);
    }
  }, [search, kategori]);

  // Langsung muat saat dibuka; jeda hanya saat mengetik di kolom cari
  const firstLoad = useRef(true);
  useEffect(() => {
    const t = setTimeout(load, firstLoad.current ? 0 : 250);
    firstLoad.current = false;
    return () => clearTimeout(t);
  }, [load]);

  const flash = (msg) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(""), 4000);
  };

  const openCreate = (prefill = {}) => {
    setEditing(null);
    setForm({ ...emptyForm, ...prefill });
    setFormError("");
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      nama: row.nama,
      kategori: row.kategori || "",
      kondisi: row.kondisi || "",
      harga_beli_terakhir: row.harga_beli_terakhir || "",
      harga_jual_terakhir: row.harga_jual_terakhir || "",
      stok_minimum: row.stok_minimum ?? 1,
      is_active: row.is_active,
      sku: row.sku || "",
      gambar: row.gambar || "",
    });
    setFormError("");
  };

  // Upload foto barang
  const pilihGambar = async (file) => {
    if (!file) return;
    try {
      setUploading(true);
      setFormError("");
      const res = await uploadImage(file, "produk");
      setForm((f) => ({ ...f, gambar: res.path }));
    } catch (err) {
      setFormError(err.message || "Gagal upload gambar.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const payload = {
      ...form,
      harga_beli_terakhir: Number(form.harga_beli_terakhir || 0),
      harga_jual_terakhir: Number(form.harga_jual_terakhir || 0),
      stok_minimum: Number(form.stok_minimum || 0),
    };

    try {
      setSaving(true);
      setFormError("");
      const res = editing
        ? await updateBarang(editing.id, payload)
        : await createBarang(payload);
      setForm(null);
      flash(res.message);
      await load();
    } catch (err) {
      setFormError(err.message || "Gagal menyimpan barang.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row) => {
    if (!window.confirm(`Hapus barang "${row.nama}"?`)) return;

    try {
      const res = await deleteBarang(row.id);
      flash(res.message);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      window.location.href = "/login";
    }
  };

  // 10 baris per halaman (bisa diubah), kembali ke halaman 1 saat cari / filter berubah
  const paging = usePagination(rows, { perPage: 10, resetKey: `${search}|${kategori}` });
  const pageRows = paging.rows;

  const kuota = getKuota('barang');

  return (
    <main className="admin-page">
      <AdminNavbar onLogout={handleLogout} />

      <section className="admin-container">
        <div className="admin-heading">
          <div>
            <span>// PERSEDIAAN</span>
            <h2>DAFTAR BARANG</h2>
            <p>
              Semua barang yang Anda jual. Isi harga beli (modal) & harga jual
              supaya laba terhitung otomatis. Barang di sini yang dipilih saat
              Penjualan, Pembelian dan Stok Awal.
            </p>
          </div>

          <button
            type="button"
            className="btn-primary"
            onClick={() => openCreate()} disabled={kuota.penuh}
          >
            + TAMBAH BARANG
          </button>
        </div>

        <KuotaDemo nama="barang" kuota={kuota} />

        {success && (
          <div className="admin-success">
            <span className="admin-success-icon">✓</span>
            <span>{success}</span>
          </div>
        )}

        <div className="trx-toolbar">
          <div className="admin-search">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle
                cx="11"
                cy="11"
                r="6.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path
                d="M16 16l5 5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <input
              type="search"
              placeholder="CARI BARANG..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="admin-filter">
            <select
              value={kategori}
              onChange={(e) => setKategori(e.target.value)}
            >
              <option value="">SEMUA KATEGORI</option>
              {KATEGORI.map((k) => (
                <option key={k} value={k}>
                  {k.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="admin-error">
            <span>!</span>
            {error}
          </div>
        )}

        {loading ? (
          <Loader text="Memuat barang..." variant="dual" />
        ) : rows.length === 0 ? (
          <div className="admin-state admin-empty">
            <strong>BELUM ADA BARANG</strong>
            <span>
              Klik TAMBAH BARANG untuk mulai mengisi daftar barang Anda.
            </span>
          </div>
        ) : (
          <div className="trx-table-wrap">
            <table className="trx-table">
              <thead>
                <tr>
                  <th>NAMA BARANG</th>
                  <th>KATEGORI</th>
                  <th>SATUAN</th>
                  <th className="num">HARGA BELI</th>
                  <th className="num">HARGA JUAL</th>
                  <th className="num">STOK MIN.</th>
                  <th className="num">TOTAL STOK</th>
                  <th>STATUS</th>
                  <th className="act">AKSI</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.id}>
                    <td data-label="Barang">
                      <div className="brg-cell">
                        {row.gambar ? (
                          <img src={row.gambar} alt="" className="brg-thumb" />
                        ) : (
                          <span className="brg-thumb brg-thumb-empty">{row.nama.slice(0, 1)}</span>
                        )}
                        <span>
                          <strong>{row.nama}</strong>
                          {row.sku && <small>SKU {row.sku}</small>}
                        </span>
                      </div>
                    </td>
                    <td data-label="Kategori">{row.kategori || "-"}</td>
                    <td data-label="Satuan">{row.kondisi || "-"}</td>
                    <td className="num" data-label="Harga beli">
                      {row.harga_beli_terakhir
                        ? formatRupiah(row.harga_beli_terakhir)
                        : "-"}
                    </td>
                    <td className="num" data-label="Harga jual">
                      {row.harga_jual_terakhir
                        ? formatRupiah(row.harga_jual_terakhir)
                        : "-"}
                    </td>
                    <td className="num" data-label="Stok minimum">
                      {row.stok_minimum}
                    </td>
                    <td className="num" data-label="Total stok">
                      {kategoriTanpaStok(row.kategori) ? (
                        <small title="Jasa tidak dihitung stoknya">
                          tanpa stok
                        </small>
                      ) : (
                        <strong>{formatAngka(row.total_stok)}</strong>
                      )}
                    </td>
                    <td data-label="Status">
                      <span
                        className={`trx-status ${row.is_active ? "lunas" : "belum"}`}
                      >
                        {row.is_active ? "AKTIF" : "NONAKTIF"}
                      </span>
                    </td>
                    <td className="act">
                      <div className="trx-actions">
                        <IconButton
                          icon="edit"
                          label="Edit"
                          onClick={() => openEdit(row)}
                        />
                        <IconButton
                          icon="hapus"
                          label="Hapus"
                          variant="danger"
                          onClick={() => handleDelete(row)}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...paging.props} label="barang" />
      </section>

      {form && (
        <div
          className="admin-modal-overlay"
          onClick={(e) =>
            e.target === e.currentTarget && !saving && setForm(null)
          }
        >
          <div className="admin-modal pnl-modal">
            <button
              type="button"
              className="modal-close"
              onClick={() => setForm(null)}
              aria-label="Tutup"
            >
              ×
            </button>
            <h2>{editing ? "EDIT BARANG" : "TAMBAH BARANG"}</h2>

            {formError && (
              <div className="admin-error">
                <span>!</span>
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="brg-photo">
                <div className="brg-photo-preview">
                  {form.gambar ? (
                    <img src={form.gambar} alt="Foto barang" />
                  ) : (
                    <span>Belum ada foto</span>
                  )}
                </div>
                <div className="brg-photo-actions">
                  <label className="btn-upload">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        pilihGambar(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                      disabled={uploading}
                    />
                    {uploading ? "MENGUNGGAH..." : form.gambar ? "GANTI FOTO" : "UPLOAD FOTO"}
                  </label>
                  {form.gambar && (
                    <button type="button" className="btn-link-danger" onClick={() => setForm({ ...form, gambar: "" })}>
                      Hapus foto
                    </button>
                  )}
                  <small>JPG/PNG/WEBP, otomatis dikecilkan. Opsional.</small>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="brg-nama">NAMA BARANG</label>
                <input
                  id="brg-nama"
                  value={form.nama}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  placeholder="Contoh: Minyak Goreng 2 L"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="brg-sku">KODE / SKU (OPSIONAL)</label>
                <input
                  id="brg-sku"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="Contoh: MG-2L atau barcode"
                />
              </div>

              <div className="pnl-grid-3">
                <div className="form-group">
                  <label htmlFor="brg-kat">KATEGORI</label>
                  <select
                    id="brg-kat"
                    value={form.kategori}
                    onChange={(e) =>
                      setForm({ ...form, kategori: e.target.value })
                    }
                  >
                    {KATEGORI.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="brg-kon">SATUAN</label>
                  <select
                    id="brg-kon"
                    value={form.kondisi}
                    onChange={(e) =>
                      setForm({ ...form, kondisi: e.target.value })
                    }
                  >
                    {KONDISI.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="brg-min">STOK MINIMUM DI TOKO</label>
                  <input
                    id="brg-min"
                    type="number"
                    min="0"
                    value={form.stok_minimum}
                    onChange={(e) =>
                      setForm({ ...form, stok_minimum: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="pnl-grid-2">
                <div className="form-group">
                  <label htmlFor="brg-beli">HARGA BELI / MODAL (Rp)</label>
                  <input
                    id="brg-beli"
                    type="number"
                    min="0"
                    step="1"
                    value={form.harga_beli_terakhir}
                    onChange={(e) =>
                      setForm({ ...form, harga_beli_terakhir: e.target.value })
                    }
                    placeholder="0"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="brg-jual">HARGA JUAL (Rp)</label>
                  <input
                    id="brg-jual"
                    type="number"
                    min="0"
                    step="1"
                    value={form.harga_jual_terakhir}
                    onChange={(e) =>
                      setForm({ ...form, harga_jual_terakhir: e.target.value })
                    }
                    placeholder="0"
                  />
                </div>
              </div>

              <label className="brg-active">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) =>
                    setForm({ ...form, is_active: e.target.checked })
                  }
                />
                <span>
                  <b>Barang masih dijual</b>
                  <small>
                    Hilangkan centang bila barang sudah tidak dijual lagi.
                    Barang disembunyikan dari pilihan transaksi tanpa menghapus
                    riwayatnya.
                  </small>
                </span>
              </label>

              <small className="modal-note">
                Stok minimum: bila stok di toko di bawah angka ini, barang
                ditandai “Perlu restok” di menu Stok. Harga beli & jual terisi
                otomatis dari transaksi terakhir.
              </small>

              <button
                type="submit"
                className="btn-primary modal-submit"
                disabled={saving || uploading}
              >
                {saving
                  ? "MENYIMPAN..."
                  : editing
                    ? "SIMPAN PERUBAHAN"
                    : "TAMBAH BARANG"}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

export default AdminBarang;
