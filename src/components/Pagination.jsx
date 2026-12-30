/*
 * Pagination untuk tabel admin.
 * - Info "Menampilkan 1–10 dari 57 barang"
 * - Pilihan jumlah baris per halaman (10 / 20 / 50 / 100)
 * - Nomor halaman: ‹ 1 2 3 … 9 ›
 *
 * Pemakaian paling mudah lewat hook (hooks/usePagination.js):
 *   const paging = usePagination(rows, { perPage: 10, resetKey: search });
 *   paging.rows  -> baris di halaman aktif
 *   <Pagination {...paging.props} label="barang" />
 */

const PER_PAGE_OPTIONS = [10, 20, 50, 100];

function pageList(current, total) {
    if (total <= 7) {
        return Array.from({ length: total }, (_, i) => i + 1);
    }

    const pages = new Set([1, total, current - 1, current, current + 1]);
    const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);

    const result = [];
    sorted.forEach((p, i) => {
        if (i > 0 && p - sorted[i - 1] > 1) {
            result.push(`gap-${p}`);
        }
        result.push(p);
    });

    return result;
}

function Pagination({ page, total, onChange, count, perPage, onPerPageChange, label = 'data' }) {
    const lengkap = typeof count === 'number';

    // Versi lama (tanpa info jumlah): sembunyikan bila hanya 1 halaman
    if (!lengkap && total <= 1) return null;
    if (lengkap && count === 0) return null;

    const go = (p) => {
        onChange(Math.min(total, Math.max(1, p)));
        // Bawa layar kembali ke atas tabel
        document.querySelector('.admin-page .trx-table-wrap, .admin-page .trx-table')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const dari = lengkap ? (page - 1) * perPage + 1 : 0;
    const sampai = lengkap ? Math.min(count, page * perPage) : 0;

    return (
        <div className={`admin-pagination ${lengkap ? 'pg-full' : ''}`}>
            {lengkap && (
                <div className="pg-info">
                    <span>
                        Menampilkan <b>{dari}–{sampai}</b> dari <b>{count.toLocaleString('id-ID')}</b> {label}
                    </span>
                    {onPerPageChange && (
                        <label className="pg-per">
                            <select value={perPage} onChange={(e) => onPerPageChange(Number(e.target.value))} aria-label="Baris per halaman">
                                {PER_PAGE_OPTIONS.map((n) => (
                                    <option key={n} value={n}>
                                        {n} / halaman
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                </div>
            )}

            {total > 1 && (
                <div className="pg-nav">
                    <button
                        type="button"
                        className="pagination-arrow"
                        onClick={() => go(page - 1)}
                        disabled={page === 1}
                        aria-label="Halaman sebelumnya"
                    >
                        ‹
                    </button>

                    {pageList(page, total).map((p) =>
                        typeof p === 'string' ? (
                            <span key={p} className="pagination-ellipsis">
                                …
                            </span>
                        ) : (
                            <button
                                key={p}
                                type="button"
                                className={`pagination-number ${page === p ? 'active' : ''}`}
                                onClick={() => go(p)}
                                aria-current={page === p ? 'page' : undefined}
                            >
                                {p}
                            </button>
                        ),
                    )}

                    <button
                        type="button"
                        className="pagination-arrow"
                        onClick={() => go(page + 1)}
                        disabled={page === total}
                        aria-label="Halaman berikutnya"
                    >
                        ›
                    </button>
                </div>
            )}
        </div>
    );
}

export default Pagination;
