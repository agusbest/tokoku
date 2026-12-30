import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AdminNavbar from "../components/AdminNavbar";
import useCurrentUser from "../hooks/useCurrentUser";
import {
  getRingkasanTransaksi,
  getStok,
  getTokos,
  getTransaksis,
  logout,
} from "../services/api";
import {
  barangTanpaStok,
  formatAngka,
  formatJam,
  formatRupiah,
  formatTanggalPanjang,
  todayJakarta,
} from "../utils";
import Loader from "../components/Loader";

const AWAL_DATA = "2000-01-01";

const formatTglPendek = (value) =>
  value
    ? new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

/*
 * Dashboard harian.
 * - Karyawan : ringkasan HARI INI untuk tokonya saja.
 * - Admin    : ringkasan semua toko (bisa pilih per toko) + rincian per toko,
 *              periode bisa dipilih: hari ini, bulan ini, semua, atau rentang tanggal.
 */
function AdminDashboard() {
  const user = useCurrentUser();
  const admin = user?.role === "admin";
  const today = todayJakarta();
  const awalBulan = `${today.slice(0, 8)}01`;

  const [tokos, setTokos] = useState([]);
  const [tokoId, setTokoId] = useState("");
  // Periode (admin). Karyawan selalu hari ini.
  const [dari, setDari] = useState(today);
  const [sampai, setSampai] = useState(today);
  const [ringkasan, setRingkasan] = useState(null);
  const [transaksis, setTransaksis] = useState([]);
  const [stok, setStok] = useState({ data: [], tokos: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");

      const pDari = admin ? dari || AWAL_DATA : today;
      const pSampai = admin ? sampai || today : today;

      const [r, t, s] = await Promise.all([
        getRingkasanTransaksi(pDari, pSampai, tokoId),
        getTransaksis({
          dari: pDari,
          sampai: pSampai,
          toko_id: tokoId,
          limit: 10,
        }),
        getStok(),
      ]);

      setRingkasan(r.data);
      setTransaksis(t.data || []);
      setStok({ data: s.data || [], tokos: s.tokos || [] });
    } catch (err) {
      setError(err.message || "Gagal memuat dashboard.");
    } finally {
      setLoading(false);
    }
  }, [today, tokoId, admin, dari, sampai]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (admin) {
      getTokos()
        .then((res) => setTokos(res.data || []))
        .catch(() => {});
    }
  }, [admin]);

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      window.location.href = "/login";
    }
  };

  // Stok: total untuk toko yang dipilih (atau semua toko)
  const stokRows = stok.data
    .filter((b) => !barangTanpaStok(b))
    .map((b) => ({
    ...b,
    qty: tokoId ? (b.stok?.[tokoId] ?? 0) : b.total,
  }));
  const totalUnit = stokRows.reduce((sum, b) => sum + Math.max(0, b.qty), 0);
  // Nilai stok = jumlah unit x harga beli terakhir (modal yang tertanam di stok).
  const nilaiStok = stokRows.reduce(
    (sum, b) =>
      sum + Math.max(0, b.qty) * Number(b.harga_beli_terakhir || 0),
    0,
  );
  // Barang yang stoknya di bawah minimum di toko yang dipilih (atau di toko mana pun)
  const stokMenipis = stok.data
    .filter((b) => b.is_active && !barangTanpaStok(b))
    .filter((b) =>
      tokoId
        ? (b.stok?.[tokoId] ?? 0) < Math.max(1, b.stok_minimum)
        : b.perlu_kirim?.length > 0,
    )
    .map((b) => ({
      ...b,
      qty: tokoId
        ? (b.stok?.[tokoId] ?? 0)
        : Math.min(...b.perlu_kirim.map((id) => b.stok?.[id] ?? 0)),
    }))
    .sort((a, b) => a.qty - b.qty)
    .slice(0, 6);

  const periode = !admin
    ? "hari"
    : dari === today && sampai === today
      ? "hari"
      : dari === awalBulan && sampai === today
        ? "bulan"
        : !dari && !sampai
          ? "semua"
          : "";
  const labelPeriode =
    periode === "hari"
      ? "hari ini"
      : periode === "bulan"
        ? "bulan ini"
        : periode === "semua"
          ? "semua waktu"
          : `${formatTglPendek(dari || AWAL_DATA)} – ${formatTglPendek(sampai || today)}`;

  const pilihPeriode = (key) => {
    if (key === "hari") {
      setDari(today);
      setSampai(today);
    } else if (key === "bulan") {
      setDari(awalBulan);
      setSampai(today);
    } else {
      setDari("");
      setSampai("");
    }
  };

  const jual = ringkasan?.penjualan;
  const beli = ringkasan?.pembelian;
  const totalTransaksi = (jual?.jumlah || 0) + (beli?.jumlah || 0);
  const namaToko = admin
    ? tokoId
      ? tokos.find((t) => String(t.id) === String(tokoId))?.nama
      : "Semua Toko"
    : user?.toko?.nama;

  return (
    <main className="admin-page dash-page">
      <AdminNavbar onLogout={handleLogout} />

      <section className="admin-container">
        <div className="dash-head">
          <div>
            <span className="dash-date">{formatTanggalPanjang(today)}</span>
            <h2>Halo, {user?.name?.split(" ")[0] || "Admin"} 👋</h2>
            <p>
              Ringkasan transaksi <b>{labelPeriode}</b> · {namaToko || "-"}
            </p>
          </div>

          <div className="dash-head-actions">
            <Link to="/admin/penjualan?baru=1" className="dash-btn">+ Penjualan</Link>
            <Link to="/admin/biaya?baru=1" className="dash-btn ghost">+ Biaya</Link>
            {admin && (
              <select
                className="dash-toko-select"
                value={tokoId}
                onChange={(e) => setTokoId(e.target.value)}
                aria-label="Pilih toko"
              >
                <option value="">Semua Toko</option>
                {tokos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nama}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {admin && (
          <div className="trx-toolbar dash-periode-bar">
            <div className="trx-periode">
              {[
                ["hari", "HARI INI"],
                ["bulan", "BULAN INI"],
                ["semua", "SEMUA"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={periode === key ? "active" : ""}
                  onClick={() => pilihPeriode(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="trx-date">
              <span>DARI</span>
              <input
                type="date"
                value={dari}
                max={sampai || undefined}
                onChange={(e) => setDari(e.target.value)}
              />
            </label>
            <label className="trx-date">
              <span>SAMPAI</span>
              <input
                type="date"
                value={sampai}
                min={dari || undefined}
                onChange={(e) => setSampai(e.target.value)}
              />
            </label>
          </div>
        )}

        {error && (
          <div className="admin-error">
            <span>!</span>
            {error}
          </div>
        )}

        {loading && !ringkasan ? (
          <Loader text="Memuat dashboard..." variant="dual" size="lg" fill />
        ) : (
          <div className={loading ? "dash-body dash-busy" : "dash-body"}>
            {loading && (
              <div className="dash-busy-badge">
                <Loader text="Memperbarui..." size="sm" />
              </div>
            )}
        <div className="dash-stats">
          <div className="dash-stat jual">
            <span>Penjualan {labelPeriode}</span>
            <strong>{formatRupiah(jual?.total)}</strong>
            <small>
              {formatAngka(jual?.jumlah)} transaksi · {formatAngka(jual?.qty)}{" "}
              unit
            </small>
          </div>
          {admin ? (
            <>
              <div className="dash-stat biaya">
                <span>Biaya operasional</span>
                <strong>{formatRupiah(ringkasan?.biaya?.total)}</strong>
                <small>
                  {formatAngka(ringkasan?.biaya?.jumlah)} catatan · belanja stok{" "}
                  {formatRupiah(beli?.total)}
                </small>
              </div>
              <div className="dash-stat laba">
                <span>Laba bersih</span>
                <strong
                  className={(ringkasan?.laba_bersih || 0) < 0 ? "neg" : "pos"}
                >
                  {formatRupiah(ringkasan?.laba_bersih)}
                </strong>
                <small>
                  Laba kotor {formatRupiah(ringkasan?.laba_kotor)} − biaya
                </small>
              </div>
            </>
          ) : (
            <>
              <div className="dash-stat beli">
                <span>Biaya hari ini</span>
                <strong>{formatRupiah(ringkasan?.biaya?.total)}</strong>
                <small>
                  {ringkasan?.biaya?.jumlah || 0} catatan pengeluaran
                </small>
              </div>
              <div className="dash-stat">
                <span>Pembelian stok hari ini</span>
                <strong>{formatRupiah(beli?.total)}</strong>
                <small>
                  {formatAngka(beli?.jumlah)} transaksi · {formatAngka(beli?.qty)} unit
                </small>
              </div>
            </>
          )}
          <div className="dash-stat">
            <span>Stok tersedia</span>
            <strong>{formatAngka(totalUnit)} unit</strong>
            {admin && (
              <em className="dash-stat-nilai">
                Nilai stok {formatRupiah(nilaiStok)}
              </em>
            )}
            <small>
              {formatAngka(stokRows.filter((b) => b.qty > 0).length)} jenis
              barang · stok saat ini
            </small>
          </div>
        </div>

        {admin && !tokoId && ringkasan?.per_toko?.length > 1 && (
          <div className="dash-panel">
            <div className="dash-panel-head">
              <h3>Per toko {labelPeriode}</h3>
            </div>
            <div className="dash-toko-grid">
              {ringkasan.per_toko.map((t) => (
                <button
                  type="button"
                  className="dash-toko-card"
                  key={t.toko_id}
                  onClick={() => setTokoId(String(t.toko_id))}
                >
                  <span className="dash-toko-kode">{t.kode}</span>
                  <strong>{t.nama}</strong>
                  <div>
                    <span>
                      Jual <b>{formatRupiah(t.penjualan)}</b>
                    </span>
                    <span>
                      Beli <b>{formatRupiah(t.pembelian)}</b>
                    </span>
                  </div>
                  <small>{formatAngka(t.jumlah)} transaksi</small>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="dash-grid">
          <div className="dash-panel">
            <div className="dash-panel-head">
              <h3>
                Transaksi {labelPeriode}
                {totalTransaksi > 10 && (
                  <small className="dash-count">
                    {" "}
                    · 10 terbaru dari {formatAngka(totalTransaksi)}
                  </small>
                )}
              </h3>
              <div className="dash-links">
                <Link to="/admin/penjualan">Penjualan →</Link>
                <Link to="/admin/pembelian">Pembelian →</Link>
                {admin && <Link to="/admin/laporan">Laporan →</Link>}
              </div>
            </div>

            {loading ? (
              <p className="dash-empty">Memuat...</p>
            ) : transaksis.length === 0 ? (
              <p className="dash-empty">
                Belum ada transaksi {labelPeriode}.
              </p>
            ) : (
              <ul className="dash-trx">
                {transaksis.slice(0, 10).map((t) => (
                  <li key={t.id}>
                    <span className={`dash-trx-tag ${t.jenis}`}>
                      {t.jenis === "penjualan" ? "JUAL" : "BELI"}
                    </span>
                    <div>
                      <strong>{t.pihak_nama}</strong>
                      <small>
                        {(t.items || [])
                          .map((i) => `${i.qty}× ${i.nama}`)
                          .join(", ")}
                      </small>
                    </div>
                    <div className="dash-trx-right">
                      <strong>{formatRupiah(t.total)}</strong>
                      <small>
                        {periode === "hari"
                          ? formatJam(t.created_at)
                          : formatTglPendek(String(t.tanggal).slice(0, 10))}
                        {admin && t.toko ? ` · ${t.toko.kode}` : ""}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="dash-panel">
            <div className="dash-panel-head">
              <h3>Stok hampir habis</h3>
              <Link to="/admin/stok" className="dash-links">
                Lihat stok →
              </Link>
            </div>

            {stokMenipis.length === 0 ? (
              <p className="dash-empty">Semua stok aman.</p>
            ) : (
              <ul className="dash-stok">
                {stokMenipis.map((b) => (
                  <li key={b.id}>
                    <div>
                      <strong>{b.nama}</strong>
                      <small>
                        {[b.kategori, b.kondisi].filter(Boolean).join(" · ")}
                        {admin && b.stok_gudang > 0
                          ? ` · gudang ${formatAngka(b.stok_gudang)}`
                          : ""}
                      </small>
                    </div>
                    <span
                      className={`dash-qty ${b.qty <= 0 ? "habis" : "tipis"}`}
                    >
                      {b.qty <= 0 ? "Habis" : `${formatAngka(b.qty)} unit`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
          </div>
        )}
      </section>
    </main>
  );
}

export default AdminDashboard;
