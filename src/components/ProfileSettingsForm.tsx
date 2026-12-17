import { useState, type FormEvent } from 'react';
import { Check, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { LIBRARY_CATEGORIES, formatDateId } from '../lib/formatters';
import type { User } from '../types';

interface ProfileSettingsFormProps {
  user: User;
  onUpdated: (user: User) => void;
}

export function ProfileSettingsForm({ user, onUpdated }: ProfileSettingsFormProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [email, setEmail] = useState(user.email);
  const [phone, setPhone] = useState(user.phone);
  const [favoriteCategories, setFavoriteCategories] = useState<string[]>(
    user.favoriteCategories || []
  );
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const toggleCat = (cat: string) => {
    setFavoriteCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (fullName.trim().length < 3) {
      setMessage({ type: 'err', text: 'Nama lengkap minimal 3 karakter.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMessage({ type: 'err', text: 'Format alamat email tidak valid.' });
      return;
    }
    if (phone.trim().length < 8) {
      setMessage({ type: 'err', text: 'Nomor telepon minimal 8 digit.' });
      return;
    }
    if (newPassword && newPassword.length < 6) {
      setMessage({ type: 'err', text: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateProfile({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        favoriteCategories,
        newPassword: newPassword || undefined,
      });
      onUpdated(res.user);
      setNewPassword('');
      setMessage({ type: 'ok', text: 'Perubahan profil berhasil disimpan.' });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui profil.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)]/55 p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-[var(--color-border-main)]/50">
        <div>
          <h3 className="font-editorial text-xl font-semibold text-[var(--color-ink)]">
            Pengaturan Akun & Profil
          </h3>
          <p className="text-xs text-[var(--color-ink-muted)] mt-1 font-mono tabular-nums">
            ID Anggota: {user.memberCode} · Terdaftar {formatDateId(user.registrationDate)} · Status: {user.membershipStatus}
          </p>
        </div>
      </div>

      {message && (
        <div
          className={`mb-5 flex items-center gap-2 rounded-lg p-3 text-sm border ${
            message.type === 'ok'
              ? 'bg-[#EEF6F0] border-[#215E38]/25 text-[#215E38]'
              : 'bg-[#FDF2F2] border-[#A62828]/25 text-[#8F1D1D]'
          }`}
        >
          {message.type === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              Nama Lengkap
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              Nomor Telepon
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              Alamat Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              Kata Sandi Baru (opsional)
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Kosongkan jika tidak diubah"
              className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-[var(--color-ink)] mb-2">
            Kategori Minat Bacaan
          </label>
          <div className="flex flex-wrap gap-2">
            {LIBRARY_CATEGORIES.map((cat) => {
              const active = favoriteCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCat(cat)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold'
                      : 'border-[var(--color-border-main)] bg-white text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-60 text-[var(--color-primary-ink)] text-sm font-semibold transition-colors cursor-pointer"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan Profil'}
          </button>
        </div>
      </form>
    </div>
  );
}
