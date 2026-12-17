import { useMemo, useState } from 'react';
import {
  BookOpen,
  Clock,
  Heart,
  Bell,
  User as UserIcon,
  LayoutDashboard,
  CheckCircle2,
  AlertTriangle,
  CalendarClock,
  Trash2,
  ArrowRight,
  LogOut,
} from 'lucide-react';
import { BookCover } from './BookCover';
import { ProfileSettingsForm } from './ProfileSettingsForm';
import {
  formatDateId,
  formatRelativeTimeId,
  getDaysRemaining,
  getReservationLabel,
  getTransactionLabel,
} from '../lib/formatters';
import type {
  AppNotification,
  Book,
  LibrarySettings,
  Reservation,
  Transaction,
  User,
  WishlistItem,
} from '../types';

type MemberTab = 'overview' | 'loans' | 'wishlist' | 'notifications' | 'profile';

interface MemberDashboardProps {
  user: User;
  books: Book[];
  transactions: Transaction[];
  reservations: Reservation[];
  wishlist: WishlistItem[];
  notifications: AppNotification[];
  settings: LibrarySettings;
  onSelectBook: (bookId: string) => void;
  onNavigateCatalog: () => void;
  onExtendTransaction: (id: string) => Promise<void>;
  onBorrowBook: (bookId: string) => Promise<void>;
  onCancelReservation: (id: string) => Promise<void>;
  onToggleWishlist: (bookId: string) => Promise<void>;
  onMarkNotificationsRead: (id?: string) => Promise<void>;
  onProfileUpdated: (user: User) => void;
  onLogout: () => void;
}

export function MemberDashboard({
  user,
  books,
  transactions,
  reservations,
  wishlist,
  notifications,
  settings,
  onSelectBook,
  onNavigateCatalog,
  onExtendTransaction,
  onBorrowBook,
  onCancelReservation,
  onToggleWishlist,
  onMarkNotificationsRead,
  onProfileUpdated,
  onLogout,
}: MemberDashboardProps) {
  const [tab, setTab] = useState<MemberTab>('overview');
  const [loanFilter, setLoanFilter] = useState<'active' | 'history' | 'reservations'>('active');
  const [actionMessage, setActionMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const activeLoans = useMemo(
    () =>
      transactions.filter(
        (t) => t.status === 'borrowed' || t.status === 'overdue' || t.status === 'pending'
      ),
    [transactions]
  );

  const historyLoans = useMemo(
    () => transactions.filter((t) => t.status === 'returned' || t.status === 'rejected'),
    [transactions]
  );

  const activeReservations = useMemo(
    () => reservations.filter((r) => r.status === 'waiting' || r.status === 'ready'),
    [reservations]
  );

  const wishlistedBooks = useMemo(
    () => wishlist.map((w) => bookMap.get(w.bookId)).filter((b): b is Book => Boolean(b)),
    [wishlist, bookMap]
  );

  const overdueCount = useMemo(
    () => transactions.filter((t) => t.status === 'overdue').length,
    [transactions]
  );

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const recommendations = useMemo(() => {
    const borrowedBookIds = new Set(transactions.map((t) => t.bookId));
    const favCats = new Set(user.favoriteCategories);
    return books
      .filter((b) => !borrowedBookIds.has(b.id) && b.availableCopies > 0)
      .sort((a, b) => {
        const sA = (favCats.has(a.category) ? 12 : 0) + a.averageRating + a.borrowCount * 0.1;
        const sB = (favCats.has(b.category) ? 12 : 0) + b.averageRating + b.borrowCount * 0.1;
        return sB - sA;
      })
      .slice(0, 4);
  }, [books, transactions, user.favoriteCategories]);

  const navItems: { id: MemberTab; label: string; icon: typeof LayoutDashboard; count?: number }[] =
    [
      { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
      { id: 'loans', label: 'Peminjaman & Riwayat', icon: BookOpen, count: activeLoans.length },
      { id: 'wishlist', label: 'Daftar Favorit', icon: Heart, count: wishlistedBooks.length },
      { id: 'notifications', label: 'Notifikasi', icon: Bell, count: unreadNotifCount },
      { id: 'profile', label: 'Profil & Akun', icon: UserIcon },
    ];

  const handleExtend = async (id: string) => {
    setActionMessage(null);
    try {
      await onExtendTransaction(id);
      setActionMessage({
        type: 'ok',
        text: `Masa pinjam diperpanjang ${settings.extensionDays} hari.`,
      });
    } catch (err) {
      setActionMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperpanjang masa pinjam.',
      });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sidebar — Soft Lilac */}
        <aside className="lg:col-span-3 rounded-2xl border border-[var(--color-border-main)] bg-[var(--color-lilac)]/45 p-5 space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center gap-3.5 pb-4 border-b border-[var(--color-border-main)]/60">
            <div className="w-11 h-11 rounded-full bg-[var(--color-primary)] text-[var(--color-primary-ink)] flex items-center justify-center font-bold text-sm shrink-0">
              {user.avatarInitials}
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-sm text-[var(--color-ink)] truncate">
                {user.fullName}
              </p>
              <p className="text-xs font-mono text-[var(--color-ink-muted)] tabular-nums truncate">
                {user.memberCode} · {user.membershipStatus}
              </p>
            </div>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold'
                      : 'text-[var(--color-ink)] hover:bg-[var(--color-lilac)]/70'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.count !== undefined && item.count > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold tabular-nums ${
                        item.id === 'notifications'
                          ? 'bg-[var(--color-lemon)] text-[var(--color-ink)]'
                          : active
                            ? 'bg-white/60 text-[var(--color-ink)]'
                            : 'bg-[var(--color-lilac)] text-[var(--color-ink)]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-[var(--color-border-main)]/60 flex flex-col gap-2">
            <button
              type="button"
              onClick={onNavigateCatalog}
              className="w-full py-2 px-3 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/40 hover:bg-[var(--color-blueberry)]/65 text-xs font-semibold text-[var(--color-ink)] transition-colors cursor-pointer"
            >
              Jelajahi Katalog Buku
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold text-[#8F1D1D] hover:bg-[#FDF2F2] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar Akun
            </button>
          </div>
        </aside>

        {/* Main Viewport */}
        <main className="lg:col-span-9 space-y-6">
          {actionMessage && (
            <div
              className={`rounded-xl border p-3.5 text-sm flex items-center gap-2 ${
                actionMessage.type === 'ok'
                  ? 'bg-[#EEF6F0] border-[#215E38]/25 text-[#215E38]'
                  : 'bg-[#FDF2F2] border-[#A62828]/25 text-[#8F1D1D]'
              }`}
            >
              {actionMessage.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{actionMessage.text}</span>
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-8">
              <div>
                <p className="text-xs font-semibold text-[var(--color-primary-text)] mb-1">
                  Dashboard Anggota
                </p>
                <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[var(--color-ink)]">
                  Selamat Datang Kembali, {user.fullName}
                </h1>
                <p className="text-sm text-[var(--color-ink-muted)] mt-1">
                  Pantau peminjaman aktif, batas waktu pengembalian, dan temukan bacaan baru sesuai minat Anda.
                </p>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4">
                  <p className="text-xs text-[var(--color-ink-muted)]">Sedang Berlangsung</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-primary-text)] tabular-nums">
                    {activeLoans.length} / {settings.maxBooksPerMember}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4">
                  <p className="text-xs text-[var(--color-ink-muted)]">Terlambat</p>
                  <p
                    className={`mt-1 font-editorial text-2xl font-semibold tabular-nums ${
                      overdueCount > 0 ? 'text-[#A62828]' : 'text-[#215E38]'
                    }`}
                  >
                    {overdueCount}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4">
                  <p className="text-xs text-[var(--color-ink-muted)]">Reservasi Aktif</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-ink)] tabular-nums">
                    {activeReservations.length}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4">
                  <p className="text-xs text-[var(--color-ink-muted)]">Daftar Favorit</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-ink)] tabular-nums">
                    {wishlistedBooks.length}
                  </p>
                </div>
              </div>

              {/* Active Loans & Deadlines */}
              <section className="rounded-2xl border border-[var(--color-border-main)] bg-white p-6">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h2 className="font-editorial text-lg font-semibold text-[var(--color-ink)]">
                    Tenggat Waktu & Status Peminjaman
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('loans')}
                    className="text-xs font-semibold text-[var(--color-primary-text)] hover:underline cursor-pointer"
                  >
                    Kelola semua
                  </button>
                </div>

                {activeLoans.length === 0 ? (
                  <div className="rounded-xl bg-[var(--color-lilac-soft)]/50 border border-[var(--color-border-soft)] p-6 text-center">
                    <p className="text-sm font-medium text-[var(--color-ink)]">
                      Belum ada peminjaman yang sedang berlangsung
                    </p>
                    <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                      Anda dapat meminjam hingga {settings.maxBooksPerMember} buku sekaligus dari katalog digital.
                    </p>
                    <button
                      type="button"
                      onClick={onNavigateCatalog}
                      className="mt-3 px-4 py-2 rounded-lg bg-[var(--color-primary)] text-xs font-semibold text-[var(--color-primary-ink)] cursor-pointer"
                    >
                      Cari Buku di Katalog
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--color-border-soft)]">
                    {activeLoans.map((trx) => {
                      const book = bookMap.get(trx.bookId);
                      if (!book) return null;
                      const st = getTransactionLabel(trx.status);
                      const days = getDaysRemaining(trx.dueDate);
                      return (
                        <div
                          key={trx.id}
                          className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <BookCover
                              book={book}
                              compact
                              className="w-12 h-16 rounded-md shrink-0"
                            />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => onSelectBook(book.id)}
                                className="font-semibold text-sm text-[var(--color-ink)] hover:text-[var(--color-primary-text)] text-left line-clamp-1 cursor-pointer"
                              >
                                {book.title}
                              </button>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-muted)] mt-1 tabular-nums">
                                <span className={`font-semibold ${st.toneClass}`}>{st.label}</span>
                                {trx.dueDate && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      Batas: {formatDateId(trx.dueDate)}
                                      {days !== null &&
                                        (days >= 0
                                          ? ` (${days} hari lagi)`
                                          : ` (Terlambat ${Math.abs(days)} hari)`)}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {trx.status === 'borrowed' &&
                              settings.allowExtension &&
                              trx.extensionCount < settings.maxExtensions && (
                                <button
                                  type="button"
                                  onClick={() => handleExtend(trx.id)}
                                  className="px-3 py-1.5 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/30 hover:bg-[var(--color-blueberry)]/55 text-xs font-semibold text-[var(--color-ink)] transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  Perpanjang (+{settings.extensionDays}h)
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => onSelectBook(book.id)}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] whitespace-nowrap cursor-pointer"
                            >
                              Detail
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Recommendations + Latest Notifications Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <section className="lg:col-span-7 rounded-2xl border border-[var(--color-border-main)] bg-white p-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="font-editorial text-lg font-semibold text-[var(--color-ink)]">
                      Rekomendasi Bacaan Untuk Anda
                    </h2>
                    <button
                      type="button"
                      onClick={onNavigateCatalog}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary-text)] hover:underline cursor-pointer"
                    >
                      Katalog <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {recommendations.map((bk) => (
                      <button
                        key={bk.id}
                        type="button"
                        onClick={() => onSelectBook(bk.id)}
                        className="group flex items-start gap-3 p-3 rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)]/55 hover:bg-[var(--color-lilac)]/55 text-left transition-colors cursor-pointer"
                      >
                        <BookCover
                          book={bk}
                          compact
                          className="w-14 h-20 rounded-md shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-[11px] text-[var(--color-primary-text)] font-semibold truncate">
                            {bk.category}
                          </p>
                          <p className="text-xs font-semibold text-[var(--color-ink)] group-hover:text-[var(--color-primary-text)] line-clamp-2 mt-0.5">
                            {bk.title}
                          </p>
                          <p className="text-[11px] text-[var(--color-ink-muted)] mt-1 truncate">
                            {bk.author}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="lg:col-span-5 rounded-2xl border border-[var(--color-border-main)] bg-white p-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="font-editorial text-lg font-semibold text-[var(--color-ink)]">
                      Notifikasi Terbaru
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('notifications')}
                      className="text-xs font-semibold text-[var(--color-primary-text)] hover:underline cursor-pointer"
                    >
                      Lihat semua
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--color-border-soft)]">
                    {notifications.slice(0, 4).map((n) => (
                      <div key={n.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {!n.isRead && (
                              <span className="px-1.5 py-0.5 rounded bg-[var(--color-lemon)] text-[10px] font-semibold text-[var(--color-ink)] shrink-0">
                                Baru
                              </span>
                            )}
                            <p className="text-xs font-semibold text-[var(--color-ink)] truncate">
                              {n.title}
                            </p>
                          </div>
                          <span className="text-[11px] text-[var(--color-ink-muted)] shrink-0 tabular-nums">
                            {formatRelativeTimeId(n.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--color-ink-muted)] mt-1 line-clamp-2">
                          {n.message}
                        </p>
                      </div>
                    ))}
                    {notifications.length === 0 && (
                      <p className="text-xs text-[var(--color-ink-muted)] py-6 text-center">
                        Belum ada notifikasi.
                      </p>
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {tab === 'loans' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[var(--color-ink)]">
                    Peminjaman, Riwayat & Reservasi
                  </h2>
                  <p className="text-sm text-[var(--color-ink-muted)]">
                    Pantau seluruh transaksi peminjaman dan daftar antrean buku Anda.
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--color-lilac-soft)] border border-[var(--color-border-main)]/50">
                  {(
                    [
                      { id: 'active', label: `Berlangsung (${activeLoans.length})` },
                      { id: 'history', label: `Riwayat (${historyLoans.length})` },
                      { id: 'reservations', label: `Reservasi (${activeReservations.length})` },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLoanFilter(item.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        loanFilter === item.id
                          ? 'bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold shadow-xs'
                          : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {loanFilter !== 'reservations' ? (
                <div className="rounded-2xl border border-[var(--color-border-main)] bg-white overflow-hidden">
                  {(loanFilter === 'active' ? activeLoans : historyLoans).length === 0 ? (
                    <div className="p-10 text-center text-sm text-[var(--color-ink-muted)]">
                      Tidak ada data transaksi pada kategori ini.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-[var(--color-lilac)]/40 border-b border-[var(--color-border-main)] text-xs text-[var(--color-ink)]">
                          <tr>
                            <th className="py-3 px-4 font-semibold">Judul Buku</th>
                            <th className="py-3 px-4 font-semibold">Tgl Pengajuan</th>
                            <th className="py-3 px-4 font-semibold">Tgl Pinjam</th>
                            <th className="py-3 px-4 font-semibold">Batas / Kembali</th>
                            <th className="py-3 px-4 font-semibold">Status</th>
                            <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border-soft)] tabular-nums">
                          {(loanFilter === 'active' ? activeLoans : historyLoans).map((trx) => {
                            const book = bookMap.get(trx.bookId);
                            const st = getTransactionLabel(trx.status);
                            return (
                              <tr key={trx.id} className="hover:bg-[var(--color-page)]">
                                <td className="py-3.5 px-4">
                                  <button
                                    type="button"
                                    onClick={() => book && onSelectBook(book.id)}
                                    className="font-medium text-[var(--color-ink)] hover:text-[var(--color-primary-text)] text-left cursor-pointer"
                                  >
                                    {book?.title || trx.bookId}
                                  </button>
                                  {trx.rejectionReason && (
                                    <p className="text-xs text-[#8F1D1D] mt-0.5">
                                      Catatan: {trx.rejectionReason}
                                    </p>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
                                  {formatDateId(trx.requestDate)}
                                </td>
                                <td className="py-3.5 px-4 text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
                                  {formatDateId(trx.borrowDate)}
                                </td>
                                <td className="py-3.5 px-4 text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
                                  {trx.returnDate
                                    ? `Kembali ${formatDateId(trx.returnDate)}`
                                    : formatDateId(trx.dueDate)}
                                </td>
                                <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                                  <span className={`font-semibold ${st.toneClass}`}>
                                    {st.label}
                                  </span>
                                </td>
                                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                  {trx.status === 'borrowed' &&
                                  settings.allowExtension &&
                                  trx.extensionCount < settings.maxExtensions ? (
                                    <button
                                      type="button"
                                      onClick={() => handleExtend(trx.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/30 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-blueberry)]/55 cursor-pointer"
                                    >
                                      <CalendarClock className="w-3.5 h-3.5" />
                                      Perpanjang
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => book && onSelectBook(book.id)}
                                      className="text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                                    >
                                      Detail
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-[var(--color-border-main)] bg-white divide-y divide-[var(--color-border-soft)]">
                  {reservations.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[var(--color-ink-muted)]">
                      Anda belum memiliki reservasi buku.
                    </div>
                  ) : (
                    reservations.map((res) => {
                      const book = bookMap.get(res.bookId);
                      const st = getReservationLabel(res.status);
                      return (
                        <div
                          key={res.id}
                          className="p-5 flex flex-wrap items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3.5">
                            {book && (
                              <BookCover
                                book={book}
                                compact
                                className="w-12 h-16 rounded-md shrink-0"
                              />
                            )}
                            <div>
                              <button
                                type="button"
                                onClick={() => book && onSelectBook(book.id)}
                                className="font-semibold text-sm text-[var(--color-ink)] hover:text-[var(--color-primary-text)] cursor-pointer"
                              >
                                {book?.title || res.bookId}
                              </button>
                              <p className="text-xs text-[var(--color-ink-muted)] mt-1 tabular-nums">
                                <span className={`font-semibold ${st.toneClass}`}>{st.label}</span>{' '}
                                · Dibuat {formatDateId(res.createdAt)}
                              </p>
                            </div>
                          </div>
                          {(res.status === 'waiting' || res.status === 'ready') && (
                            <div className="flex items-center gap-2">
                              {res.status === 'ready' && book && book.availableCopies > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onBorrowBook(book.id)}
                                  className="px-3.5 py-2 rounded-lg bg-[var(--color-primary)] text-xs font-semibold text-[var(--color-primary-ink)] cursor-pointer"
                                >
                                  Ajukan Pinjam
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onCancelReservation(res.id)}
                                className="px-3 py-2 rounded-lg border border-[var(--color-border-main)] text-xs font-medium text-[var(--color-ink-muted)] hover:text-[#8F1D1D] cursor-pointer"
                              >
                                Batalkan
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'wishlist' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-[var(--color-ink)]">
                  Daftar Buku Favorit (Wishlist)
                </h2>
                <p className="text-sm text-[var(--color-ink-muted)]">
                  Koleksi buku yang Anda simpan untuk dibaca atau dipinjam di lain waktu.
                </p>
              </div>

              {wishlistedBooks.length === 0 ? (
                <div className="rounded-2xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)]/50 p-10 text-center">
                  <Heart className="w-8 h-8 text-[var(--color-primary-text)] mx-auto mb-3" />
                  <p className="text-sm font-medium text-[var(--color-ink)]">
                    Daftar favorit masih kosong
                  </p>
                  <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                    Klik ikon hati pada buku di katalog untuk menyimpannya di sini.
                  </p>
                  <button
                    type="button"
                    onClick={onNavigateCatalog}
                    className="mt-4 px-4 py-2 rounded-lg bg-[var(--color-primary)] text-xs font-semibold text-[var(--color-primary-ink)] cursor-pointer"
                  >
                    Jelajahi Katalog
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {wishlistedBooks.map((book) => (
                    <div
                      key={book.id}
                      className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)]/60 p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="flex gap-3.5">
                        <BookCover
                          book={book}
                          compact
                          className="w-20 h-28 rounded-md shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-[11px] text-[var(--color-primary-text)] font-semibold truncate">
                            {book.category}
                          </p>
                          <button
                            type="button"
                            onClick={() => onSelectBook(book.id)}
                            className="font-semibold text-sm text-[var(--color-ink)] hover:text-[var(--color-primary-text)] text-left line-clamp-2 mt-0.5 cursor-pointer"
                          >
                            {book.title}
                          </button>
                          <p className="text-xs text-[var(--color-ink-muted)] mt-1 truncate">
                            {book.author}
                          </p>
                          <p className="text-xs mt-2 font-medium text-[#215E38] tabular-nums">
                            {book.availableCopies > 0
                              ? `Tersedia (${book.availableCopies})`
                              : 'Sedang dipinjam'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-3 border-t border-[var(--color-border-soft)]">
                        <button
                          type="button"
                          onClick={() => onSelectBook(book.id)}
                          className="flex-1 py-2 px-3 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-xs font-semibold text-[var(--color-primary-ink)] cursor-pointer"
                        >
                          Lihat & Pinjam
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleWishlist(book.id)}
                          aria-label="Hapus dari favorit"
                          className="p-2 rounded-lg border border-[var(--color-border-main)] bg-white text-[var(--color-ink-muted)] hover:text-[#8F1D1D] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[var(--color-ink)]">
                    Notifikasi Layanan
                  </h2>
                  <p className="text-sm text-[var(--color-ink-muted)]">
                    Pembaruan otomatis persetujuan, pengingat pengembalian, dan reservasi.
                  </p>
                </div>
                {unreadNotifCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onMarkNotificationsRead()}
                    className="px-4 py-2 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/35 hover:bg-[var(--color-blueberry)]/60 text-xs font-semibold text-[var(--color-ink)] cursor-pointer"
                  >
                    Tandai Semua Dibaca
                  </button>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--color-border-main)] bg-white divide-y divide-[var(--color-border-soft)]">
                {notifications.length === 0 ? (
                  <p className="p-10 text-center text-sm text-[var(--color-ink-muted)]">
                    Belum ada notifikasi.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-5 ${n.isRead ? 'bg-white' : 'bg-[var(--color-lilac)]/30'}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {!n.isRead && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--color-lemon)] text-[10px] font-semibold text-[var(--color-ink)]">
                              Baru
                            </span>
                          )}
                          <p className="text-sm font-semibold text-[var(--color-ink)]">{n.title}</p>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)] tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          {formatRelativeTimeId(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm text-[var(--color-ink-muted)] mt-1">{n.message}</p>
                      <div className="mt-2.5 flex items-center gap-4">
                        {n.relatedBookId && (
                          <button
                            type="button"
                            onClick={() => {
                              onMarkNotificationsRead(n.id);
                              onSelectBook(n.relatedBookId!);
                            }}
                            className="text-xs font-semibold text-[var(--color-primary-text)] hover:underline cursor-pointer"
                          >
                            Buka Halaman Buku
                          </button>
                        )}
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => onMarkNotificationsRead(n.id)}
                            className="text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                          >
                            Tandai dibaca
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'profile' && <ProfileSettingsForm user={user} onUpdated={onProfileUpdated} />}
        </main>
      </div>
    </div>
  );
}
