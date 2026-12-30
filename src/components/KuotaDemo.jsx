import { pesanPenuh } from '../services/demo';

export default function KuotaDemo({ nama, kuota }) {
    return (
        <p className={`kuota-demo ${kuota.penuh ? 'penuh' : ''}`} role="status">
            {kuota.penuh ? pesanPenuh(nama) : `Versi demo: ${kuota.terpakai} dari ${kuota.batas} data ${nama} baru sudah dipakai.`}
        </p>
    );
}
