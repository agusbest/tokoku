import { useEffect, useState } from 'react';
import { fetchMe, getCurrentUser } from '../services/api';

let refreshed = false;

/**
 * User yang sedang login (role & toko).
 * Data diambil dari localStorage, lalu disegarkan sekali dari server (/me)
 * agar perubahan role/toko oleh admin langsung terbaca.
 */
export default function useCurrentUser() {
    const [user, setUser] = useState(getCurrentUser);

    useEffect(() => {
        const sync = () => setUser(getCurrentUser());

        window.addEventListener('user-changed', sync);

        if (!refreshed && localStorage.getItem('token')) {
            refreshed = true;
            fetchMe().catch(() => {
                refreshed = false;
            });
        }

        return () => window.removeEventListener('user-changed', sync);
    }, []);

    return user;
}
