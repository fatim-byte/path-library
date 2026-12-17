import { useState, type FormEvent } from 'react';
import { X, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { api, setStoredToken } from '../lib/api';
import { LIBRARY_CATEGORIES } from '../lib/formatters';
import type { User, UserRole } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onSuccess: (user: User) => Promise<void> | void;
}

export function AuthModal({
  isOpen,
  initialMode = 'login',
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('member');
  const [favoriteCategories, setFavoriteCategories] = useState<string[]>([
    'Arsitektur & Desain',
    'Sastra & Fiksi',
  ]);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const toggleCategory = (cat: string) => {
    setFavoriteCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'login') {
      if (!email.trim() || !password) {
        setError('Masukkan alamat email dan kata sandi Anda.');
        return;
      }
    } else {
      if (fullName.trim().length < 3) {
        setError('Nama lengkap minimal 3 karakter.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Masukkan alamat email yang valid.');
        return;
      }
      if (phone.trim().length < 8) {
        setError('Nomor telepon minimal 8 digit.');
        return;
      }
      if (password.length < 6) {
        setError('Kata sandi minimal 6 karakter.');
        return;
      }
    }

    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login(email.trim(), password)
          : await api.register({
              fullName: fullName.trim(),
              email: email.trim(),
              phone: phone.trim(),
              password,
              role,
              favoriteCategories,
            });
      setStoredToken(res.token);
      await onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Autentikasi gagal.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string, demoPass: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(demoEmail, demoPass);
      setStoredToken(res.token);
      await onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan akun demo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-ink)]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl bg-[var(--color-page)] border border-[var(--color-border-main)] shadow-xl p-6 sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup jendela autentikasi"
          className="absolute right-4 top-4 p-2 rounded-lg text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-lilac-soft)] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-6">
          <p className="text-xs font-semibold text-[var(--color-primary-text)] tracking-wide mb-1">
            Path Library
          </p>
          <h2
            id="auth-modal-title"
            className="font-editorial text-2xl font-semibold text-[var(--color-ink)]"
          >
            {mode === 'login' ? 'Masuk ke Akun Perpustakaan' : 'Daftar Anggota Baru'}
          </h2>
          <p className="text-sm text-[var(--color-ink-muted)] mt-1">
            {mode === 'login'
              ? 'Akses katalog digital, pantau peminjaman, atau kelola koleksi.'
              : 'Buat akun pribadi untuk meminjam buku, reservasi, dan menyimpan daftar favorit.'}
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-1 p-1 rounded-lg bg-[var(--color-lilac-soft)] border border-[var(--color-border-soft)] mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold shadow-xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold shadow-xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Registrasi
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-[#A62828]/30 bg-[#FDF2F2] p-3 text-sm text-[#8F1D1D]">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                  Peran Akun
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRole('member')}
                    className={`py-2.5 px-3 rounded-lg border text-sm font-medium transition-colors ${
                      role === 'member'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold'
                        : 'border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] text-[var(--color-ink)] hover:bg-[var(--color-lilac)]/60'
                    }`}
                  >
                    Anggota (Member)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('admin')}
                    className={`py-2.5 px-3 rounded-lg border text-sm font-medium transition-colors ${
                      role === 'admin'
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold'
                        : 'border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] text-[var(--color-ink)] hover:bg-[var(--color-lilac)]/60'
                    }`}
                  >
                    Administrator
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-fullname"
                  className="block text-sm font-medium text-[var(--color-ink)] mb-1.5"
                >
                  Nama Lengkap
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Aisyah Putri"
                  className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-phone"
                  className="block text-sm font-medium text-[var(--color-ink)] mb-1.5"
                >
                  Nomor Telepon
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/25"
                />
              </div>
            </>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-sm font-medium text-[var(--color-ink)] mb-1.5"
            >
              Alamat Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/25"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-[var(--color-ink)] mb-1.5"
            >
              Kata Sandi
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimal 6 karakter' : 'Masukkan kata sandi'}
                className="w-full rounded-lg border border-[var(--color-border-main)] bg-white pl-3.5 pr-10 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/60 focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/25"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && role === 'member' && (
            <div>
              <span className="block text-sm font-medium text-[var(--color-ink)] mb-2">
                Kategori Bacaan Favorit (untuk rekomendasi)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {LIBRARY_CATEGORIES.map((cat) => {
                  const selected = favoriteCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                        selected
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold'
                          : 'border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-60 text-[var(--color-primary-ink)] text-sm font-semibold transition-colors cursor-pointer"
          >
            {loading
              ? 'Memproses...'
              : mode === 'login'
                ? 'Masuk Sekarang'
                : 'Buat Akun'}
          </button>
        </form>

        {/* Quick Demo Access */}
        <div className="mt-6 pt-5 border-t border-[var(--color-border-main)]">
          <p className="text-xs font-medium text-[var(--color-ink-muted)] mb-3">
            Akses Cepat Akun Demo (untuk mencoba sistem):
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemoLogin('member@pathlibrary.id', 'Member123!')}
              className="py-2 px-3 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-lilac)]/55 hover:bg-[var(--color-lilac)]/85 text-left transition-colors cursor-pointer"
            >
              <span className="block text-xs font-semibold text-[var(--color-ink)]">
                Masuk Anggota Demo
              </span>
              <span className="block text-[11px] font-mono text-[var(--color-ink-muted)] truncate">
                member@pathlibrary.id
              </span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemoLogin('admin@pathlibrary.id', 'Admin123!')}
              className="py-2 px-3 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/35 hover:bg-[var(--color-blueberry)]/55 text-left transition-colors cursor-pointer"
            >
              <span className="block text-xs font-semibold text-[var(--color-ink)]">
                Masuk Admin Demo
              </span>
              <span className="block text-[11px] font-mono text-[var(--color-ink-muted)] truncate">
                admin@pathlibrary.id
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
