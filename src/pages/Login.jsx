import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { login } from '../services/api';

const DEMO = [
    { label: 'Admin / Pemilik', email: 'admin@tokoku.id', password: 'admin123' },
    { label: 'Kasir Toko', email: 'kasir@tokoku.id', password: 'kasir123' },
];

export default function Login() {
    const navigate = useNavigate();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const handleSubmit = async (event) => {
        event.preventDefault();

        setLoading(true);
        setError('');

        try {
            await login(email, password);
            navigate('/admin/dashboard', { replace: true });
        } catch (err) {
            setError(err.message || 'Login gagal.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="login-page">
            <section className="login-card">
                <div className="login-brand">
                    <img className="login-logo" src="/logo-tokoku.png" alt="Logo Tokoku" />
                    <p className="login-tagline">Catat stok, biaya & penjualan jadi gampang.</p>
                </div>

                <div className="login-divider">
                    <span />
                    <strong>MASUK KE TOKO ANDA</strong>
                    <span />
                </div>

                <form
                    className="login-form"
                    onSubmit={handleSubmit}
                >
                    <div className="login-field">
                        <label htmlFor="email">
                            EMAIL
                        </label>

                        <input
                            id="email"
                            type="email"
                            value={email}
                            onChange={(event) =>
                                setEmail(event.target.value)
                            }
                            placeholder="email@contoh.com"
                            autoComplete="email"
                            required
                        />
                    </div>

                   <div className="login-field">
                        <label htmlFor="password">
                            KATA SANDI
                        </label>

                        <div className="password-input-wrapper">
                            <input
                                id="password"
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(event) =>
                                    setPassword(event.target.value)
                                }
                                placeholder="••••••••"
                                autoComplete="current-password"
                                required
                            />

                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() =>
                                    setShowPassword((value) => !value)
                                }
                                aria-label={
                                    showPassword
                                        ? 'Sembunyikan password'
                                        : 'Tampilkan password'
                                }
                            >
                                {showPassword ? (
                                    <svg viewBox="0 0 24 24" aria-hidden="true">
                                        <path
                                            d="M2 2l20 20"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.8"
                                            strokeLinecap="round"
                                        />
                                        <path
                                            d="M6.7 6.7C4.1 8.3 2.6 10.5 2 12c1.5 3.5 5.3 7 10 7 1.8 0 3.5-.5 4.9-1.3M9.9 5.2C10.6 5 11.3 5 12 5c4.7 0 8.5 3.5 10 7-0.5 1.2-1.5 2.9-3.1 4.4"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.5"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        />
                                    </svg>
                                ) : (
                                    <svg viewBox="0 0 24 24" aria-hidden="true">
                                        <path
                                            d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.5"
                                        />
                                        <circle
                                            cx="12"
                                            cy="12"
                                            r="3"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.5"
                                        />
                                    </svg>
                                )}
                            </button>
                        </div>
                    </div>

                    {error && (
                        <div className="login-error">
                            <span>!</span>
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="login-button"
                        disabled={loading}
                    >
                        {loading
                            ? 'MEMERIKSA...'
                            : 'MASUK'}
                    </button>
                </form>

                <div className="login-demo">
                    <span>Akun demo (klik untuk mengisi):</span>
                    <div>
                        {DEMO.map((d) => (
                            <button
                                type="button"
                                key={d.email}
                                onClick={() => {
                                    setEmail(d.email);
                                    setPassword(d.password);
                                    setError('');
                                }}
                            >
                                <b>{d.label}</b>
                                <small>{d.email}</small>
                            </button>
                        ))}
                    </div>
                    <p>Data tersimpan di browser ini, jadi aman dicoba-coba.</p>
                </div>
            </section>
        </main>
    );
}

