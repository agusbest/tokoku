import { useEffect, useMemo, useState } from 'react';

/** Hook: simpan halaman & jumlah per halaman, kembali ke halaman 1 saat resetKey berubah. */
export default function usePagination(items, { perPage: initialPer = 10, resetKey = '' } = {}) {
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(initialPer);

    useEffect(() => {
        setPage(1);
    }, [resetKey]);

    const count = items.length;
    const total = Math.max(1, Math.ceil(count / perPage));
    const pageNow = Math.min(page, total);

    const rows = useMemo(
        () => items.slice((pageNow - 1) * perPage, pageNow * perPage),
        [items, pageNow, perPage],
    );

    return {
        rows,
        page: pageNow,
        setPage,
        offset: (pageNow - 1) * perPage,
        props: {
            page: pageNow,
            total,
            count,
            perPage,
            onChange: setPage,
            onPerPageChange: (n) => {
                setPerPage(n);
                setPage(1);
            },
        },
    };
}
