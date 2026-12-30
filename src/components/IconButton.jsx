/*
 * Tombol aksi kecil berbentuk ikon untuk kolom AKSI di tabel admin.
 * Teks aksi tampil sebagai tooltip (title) dan dibaca screen reader (aria-label).
 *
 * <IconButton icon="edit" label="Edit" onClick={...} />
 * <IconButton icon="hapus" label="Hapus" variant="danger" onClick={...} />
 */

const ICONS = {
    // Struk / nota
    nota: (
        <>
            <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" />
            <path d="M9 8h6M9 12h6M9 16h3" />
        </>
    ),
    // Printer / faktur A4
    faktur: (
        <>
            <path d="M7 8V3h10v5" />
            <rect x="3" y="8" width="18" height="9" rx="2" />
            <path d="M7 14h10v7H7z" />
        </>
    ),
    // Pensil
    edit: (
        <>
            <path d="M4 20h4L19 9l-4-4L4 16v4z" />
            <path d="M13.5 6.5l4 4" />
        </>
    ),
    // Tempat sampah
    hapus: (
        <>
            <path d="M4 7h16" />
            <path d="M10 11v6M14 11v6" />
            <path d="M6 7l1 13h10l1-13" />
            <path d="M9 7V4h6v3" />
        </>
    ),
    // Truk / kirim stok
    kirim: (
        <>
            <path d="M3 6h11v10H3z" />
            <path d="M14 10h4l3 3v3h-7" />
            <circle cx="7" cy="18" r="1.8" />
            <circle cx="17" cy="18" r="1.8" />
        </>
    ),
    // Slider / atur stok
    atur: (
        <>
            <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
        </>
    ),
    // Panah putar balik / batalkan
    batal: (
        <>
            <path d="M9 14L4 9l5-5" />
            <path d="M4 9h10a6 6 0 010 12h-3" />
        </>
    ),
};

function IconButton({ icon, label, variant = '', onClick, disabled = false }) {
    return (
        <button
            type="button"
            className={`icon-btn ${variant}`}
            onClick={onClick}
            title={label}
            aria-label={label}
            disabled={disabled}
        >
            <svg viewBox="0 0 24 24" aria-hidden="true">
                {ICONS[icon]}
            </svg>
        </button>
    );
}

export default IconButton;
