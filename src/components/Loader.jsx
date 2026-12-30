/**
 * Animasi loading (spinner) yang dipakai di semua halaman saat menunggu data.
 *
 * variant: 'ring' (default) | 'dual' | 'dots'
 * size   : 'sm' | 'md' | 'lg'
 * fill   : true -> memenuhi tinggi layar (untuk loading satu halaman penuh)
 */
export default function Loader({
    text = 'Memuat...',
    variant = 'ring',
    size = 'md',
    fill = false,
}) {
    return (
        <div
            className={`loader loader-${size}${fill ? ' loader-fill' : ''}`}
            role="status"
            aria-live="polite"
        >
            {variant === 'dots' ? (
                <span className="loader-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                </span>
            ) : variant === 'dual' ? (
                <span className="loader-dual" aria-hidden="true">
                    <i />
                    <i />
                </span>
            ) : (
                <span className="loader-ring" aria-hidden="true" />
            )}
            {text && <span className="loader-text">{text}</span>}
        </div>
    );
}
