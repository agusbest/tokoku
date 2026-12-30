import { KATEGORI_TANPA_STOK } from './constants';

/* Helper format angka & tanggal untuk panel admin */

export function formatRupiah(value) {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Number(value || 0));
}

// 132494 -> "132.494"
export function formatAngka(value) {
    return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(value || 0));
}

// Kategori yang tidak dihitung stoknya (mis. Jasa)
const normKategori = (k) => String(k || '').toLowerCase().replace(/\s+/g, '');
const TANPA_STOK = KATEGORI_TANPA_STOK.map(normKategori);

export function kategoriTanpaStok(kategori) {
    return TANPA_STOK.includes(normKategori(kategori));
}

// Barang dari data stok: pakai flag tanpa_stok, cadangan cek kategori
export function barangTanpaStok(barang) {
    return Boolean(barang?.tanpa_stok) || kategoriTanpaStok(barang?.kategori);
}

// Fitur garansi khusus toko lama dinonaktifkan (dipertahankan agar import lama aman)
export function itemBergaransi() {
    return false;
}

export function adaGaransi() {
    return false;
}

export function todayJakarta() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

export function formatTanggalPanjang(value) {
    if (!value) return '-';

    return new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}

export function formatJam(value) {
    if (!value) return '';

    return new Date(value).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
    });
}

/**
 * Unduh file Excel (.xlsx).
 * sheets: [{ name, columns: [{ header, key, width, type: 'rupiah'|'number'|'text' }], rows: [ {key: value} ] }]
 * Library exceljs dimuat hanya saat tombol ekspor diklik agar halaman tetap ringan.
 */
export async function exportExcel(filename, sheets) {
    const { default: ExcelJS } = await import('exceljs');

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Tokoku';
    workbook.created = new Date();

    sheets.forEach((sheet) => {
        const ws = workbook.addWorksheet(sheet.name.slice(0, 31), {
            views: [{ state: 'frozen', ySplit: 1 }],
        });

        ws.columns = sheet.columns.map((c) => ({
            header: c.header,
            key: c.key,
            width: c.width || 16,
        }));

        sheet.rows.forEach((row) => ws.addRow(row));

        // Format angka rupiah & jumlah
        sheet.columns.forEach((c, i) => {
            const col = ws.getColumn(i + 1);

            if (c.type === 'rupiah') {
                col.numFmt = '"Rp"#,##0';
                col.alignment = { horizontal: 'right' };
            } else if (c.type === 'number') {
                col.numFmt = '#,##0';
                col.alignment = { horizontal: 'right' };
            } else {
                col.alignment = { vertical: 'top', wrapText: true };
            }
        });

        // Header tebal berwarna biru
        const header = ws.getRow(1);
        header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        header.alignment = { vertical: 'middle', horizontal: 'center' };
        header.height = 22;
        header.eachCell((cell) => {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1450B8' } };
        });

        // Baris total (opsional)
        if (sheet.totals) {
            const totalRow = ws.addRow(sheet.totals);
            totalRow.font = { bold: true };
            totalRow.eachCell((cell) => {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF6FF' } };
            });
        }

        ws.autoFilter = {
            from: { row: 1, column: 1 },
            to: { row: 1, column: sheet.columns.length },
        };
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
