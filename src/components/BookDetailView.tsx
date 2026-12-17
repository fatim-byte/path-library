import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Heart,
  Star,
  Calendar,
  BookCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { BookCover } from './BookCover';
import { formatDateId, getDaysRemaining, getTransactionLabel } from '../lib/formatters';
import type {
  Book,
  LibrarySettings,
  Reservation,
  Review,
  Transaction,
  User,
} from '../types';

interface BookDetailViewProps {
  book: Book;
  allBooks: Book[];
  user: User | null;
  reviews: Review[];
  transactions: Transaction[];
  reservations: Reservation[];
  isWishlisted: boolean;
  settings: LibrarySettings;
  onBack: () => void;
  onSelectBook: (bookId: string) => void;
  onOpenAuth: () => void;
  onBorrow: (bookId: string, notes?: string) => Promise<void>;
  onReserve: (bookId: string) => Promise<void>;
  onCancelReservation: (reservationId: string) => Promise<void>;
  onExtend: (transactionId: string) => Promise<void>;
  onToggleWishlist: (bookId: string) => Promise<void>;
  onSubmitReview: (bookId: string, rating: number, comment: string) => Promise<void>;
}

export function BookDetailView({
  book,
  allBooks,
  user,
  reviews,
  transactions,
  reservations,
  isWishlisted,
  settings,
  onBack,
  onSelectBook,
  onOpenAuth,
  onBorrow,
  onReserve,
  onCancelReservation,
  onExtend,
  onToggleWishlist,
  onSubmitReview,
}: BookDetailViewProps) {
  const [notes, setNotes] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const bookReviews = reviews.filter((r) => r.bookId === book.id);
  const activeUserTrx = transactions.find(
    (t) =>
      t.bookId === book.id &&
      (t.status === 'pending' || t.status === 'borrowed' || t.status === 'overdue')
  );
  const activeUserRes = reservations.find(
    (r) => r.bookId === book.id && (r.status === 'waiting' || r.status === 'ready')
  );

  const relatedBooks = allBooks
    .filter((b) => b.id !== book.id && b.category === book.category)
    .slice(0, 3);

  const handleBorrowSubmit = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    setFeedback(null);
    setSubmittingAction(true);
    try {
      await onBorrow(book.id, notes);
      setNotes('');
      setFeedback({
        type: 'ok',
        text: settings.autoApproveRequests
          ? 'Peminjaman Anda aktif! Lihat tenggat waktu pada Dashboard Anggota.'
          : 'Pengajuan peminjaman berhasil dikirim dan menunggu persetujuan pustakawan.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengajukan peminjaman.',
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleReserveSubmit = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    setFeedback(null);
    setSubmittingAction(true);
    try {
      await onReserve(book.id);
      setFeedback({
        type: 'ok',
        text: 'Reservasi berhasil dicatat. Anda akan diberi notifikasi saat eksemplar tersedia.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat reservasi.',
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (comment.trim().length < 5) {
      setFeedback({ type: 'err', text: 'Tuliskan ulasan minimal 5 karakter.' });
      return;
    }
    setSubmittingReview(true);
    setFeedback(null);
    try {
      await onSubmitReview(book.id, rating, comment.trim());
      setComment('');
      setFeedback({ type: 'ok', text: 'Ulasan dan rating Anda telah dipublikasikan.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim ulasan.',
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-primary-text)] hover:underline mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Kembali ke Katalog
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left Sticky Cover Column */}
        <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
          <BookCover book={book} className="aspect-[3/4] w-full rounded-xl shadow-sm" />
          <button
            type="button"
            onClick={() => (user ? onToggleWishlist(book.id) : onOpenAuth())}
            className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
              isWishlisted
                ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-ink)]'
                : 'border-[var(--color-border-main)] bg-[var(--color-blueberry)]/30 hover:bg-[var(--color-blueberry)]/55 text-[var(--color-ink)]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
            {isWishlisted ? 'Tersimpan di Favorit' : 'Simpan ke Daftar Favorit'}
          </button>
        </div>

        {/* Right Bibliographic & Borrow Module */}
        <div className="lg:col-span-8 space-y-8">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-muted)] mb-2">
              <span className="font-semibold text-[var(--color-primary-text)]">
                {book.category}
              </span>
              <span aria-hidden="true">·</span>
              <span>Koleksi {book.collectionType}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">ISBN {book.isbn}</span>
            </div>

            <h1 className="font-editorial text-2xl sm:text-3xl lg:text-4xl font-semibold text-[var(--color-ink)] leading-tight">
              {book.title}
            </h1>
            <p className="text-base text-[var(--color-ink-muted)] mt-2">Oleh {book.author}</p>

            <div className="mt-4 flex flex-wrap items-center gap-5 text-sm tabular-nums">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--color-lemon)] font-semibold text-[var(--color-ink)]">
                <Star className="w-4 h-4 text-[var(--color-ink)] fill-[var(--color-ink)]" />
                {book.averageRating > 0 ? book.averageRating.toFixed(1) : 'Belum ada rating'}
                <span className="text-[var(--color-ink)]/80 font-normal">
                  ({book.reviewCount} ulasan)
                </span>
              </span>
              <span aria-hidden="true" className="text-[var(--color-border-main)]">
                |
              </span>
              <span className="text-[var(--color-ink-muted)]">
                Total dipinjam:{' '}
                <strong className="text-[var(--color-ink)]">{book.borrowCount} kali</strong>
              </span>
            </div>
          </div>

          {/* Description */}
          <div className="pt-6 border-t border-[var(--color-border-main)]/60">
            <h2 className="font-editorial text-lg font-semibold text-[var(--color-ink)] mb-2">
              Sinopsis & Ringkasan
            </h2>
            <p className="text-[15px] leading-relaxed text-[var(--color-ink)]/90">
              {book.description || 'Belum ada deskripsi bibliografi tambahan untuk koleksi ini.'}
            </p>
          </div>

          {/* Bibliographic Table */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac)]/40 p-5 text-sm">
            <div>
              <p className="text-xs text-[var(--color-ink-muted)]">Penerbit</p>
              <p className="font-medium text-[var(--color-ink)] mt-0.5">{book.publisher}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--color-ink-muted)]">Tahun Terbit</p>
              <p className="font-mono font-medium text-[var(--color-ink)] mt-0.5 tabular-nums">
                {book.publishYear}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--color-ink-muted)]">Jenis Koleksi</p>
              <p className="font-medium text-[var(--color-ink)] mt-0.5">{book.collectionType}</p>
            </div>
            <div>
              <p className="text-xs text-[var(--color-ink-muted)]">Total Eksemplar</p>
              <p className="font-mono font-medium text-[var(--color-ink)] mt-0.5 tabular-nums">
                {book.totalCopies} eksemplar
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--color-ink-muted)]">Tersedia Saat Ini</p>
              <p className="font-mono font-semibold text-[var(--color-primary-text)] mt-0.5 tabular-nums">
                {book.availableCopies} eksemplar
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--color-ink-muted)]">Status Koleksi</p>
              <p
                className={`font-semibold mt-0.5 ${
                  book.status === 'Tersedia'
                    ? 'text-[#215E38]'
                    : book.status === 'Pemeliharaan'
                      ? 'text-[#8C5319]'
                      : 'text-[#A62828]'
                }`}
              >
                {book.status}
              </p>
            </div>
          </div>

          {/* Interactive Borrow / Reserve Box */}
          <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)]/55 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-editorial text-lg font-semibold text-[var(--color-ink)]">
                Layanan Peminjaman & Reservasi
              </h2>
              <span className="text-xs text-[var(--color-ink-muted)] tabular-nums">
                Durasi standar: {settings.loanDurationDays} hari
              </span>
            </div>

            {feedback && (
              <div
                className={`flex items-start gap-2.5 rounded-lg p-3 text-sm border ${
                  feedback.type === 'ok'
                    ? 'bg-[#EEF6F0] border-[#215E38]/25 text-[#215E38]'
                    : 'bg-[#FDF2F2] border-[#A62828]/25 text-[#8F1D1D]'
                }`}
              >
                {feedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {activeUserTrx ? (
              <div className="rounded-lg bg-[var(--color-lilac)]/50 border border-[var(--color-border-main)]/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
                    <BookCheck className="w-4 h-4 text-[var(--color-primary-text)]" />
                    <span>
                      Status Anda: {getTransactionLabel(activeUserTrx.status).label}
                    </span>
                  </div>
                  {activeUserTrx.dueDate && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--color-ink-muted)] tabular-nums">
                      <Calendar className="w-3.5 h-3.5" />
                      Batas: {formatDateId(activeUserTrx.dueDate)}
                      {(() => {
                        const days = getDaysRemaining(activeUserTrx.dueDate);
                        if (days === null) return '';
                        return days >= 0
                          ? ` (${days} hari lagi)`
                          : ` (Terlambat ${Math.abs(days)} hari)`;
                      })()}
                    </span>
                  )}
                </div>

                {activeUserTrx.status === 'borrowed' &&
                  settings.allowExtension &&
                  activeUserTrx.extensionCount < settings.maxExtensions && (
                    <button
                      type="button"
                      disabled={submittingAction}
                      onClick={async () => {
                        setSubmittingAction(true);
                        try {
                          await onExtend(activeUserTrx.id);
                          setFeedback({
                            type: 'ok',
                            text: `Masa pinjam berhasil diperpanjang ${settings.extensionDays} hari.`,
                          });
                        } catch (err) {
                          setFeedback({
                            type: 'err',
                            text:
                              err instanceof Error ? err.message : 'Gagal memperpanjang masa pinjam.',
                          });
                        } finally {
                          setSubmittingAction(false);
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-xs font-semibold text-[var(--color-primary-ink)] transition-colors cursor-pointer"
                    >
                      Perpanjang Masa Pinjam (+{settings.extensionDays} hari)
                    </button>
                  )}
              </div>
            ) : activeUserRes ? (
              <div className="rounded-lg bg-[var(--color-lilac)]/50 border border-[var(--color-border-main)]/60 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm text-[var(--color-ink)]">
                  <Clock className="w-4 h-4 text-[#8C5319]" />
                  <span>
                    Reservasi Anda:{' '}
                    <strong>
                      {activeUserRes.status === 'ready'
                        ? 'Buku sudah tersedia — silakan ajukan pinjam!'
                        : 'Dalam antrean reservasi'}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {activeUserRes.status === 'ready' && book.availableCopies > 0 && (
                    <button
                      type="button"
                      disabled={submittingAction}
                      onClick={handleBorrowSubmit}
                      className="px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-xs font-semibold text-[var(--color-primary-ink)] cursor-pointer"
                    >
                      Pinjam Sekarang
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={submittingAction}
                    onClick={() => onCancelReservation(activeUserRes.id)}
                    className="px-3.5 py-2 rounded-lg border border-[var(--color-border-main)] bg-white text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                  >
                    Batalkan Reservasi
                  </button>
                </div>
              </div>
            ) : book.status === 'Pemeliharaan' ? (
              <p className="text-sm text-[#8C5319]">
                Koleksi ini sedang dalam perawatan pustakawan dan sementara belum dapat dipinjam.
              </p>
            ) : book.availableCopies > 0 ? (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="borrow-notes"
                    className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5"
                  >
                    Catatan Peminjaman (opsional)
                  </label>
                  <input
                    id="borrow-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contoh: Kebutuhan riset atau bacaan mingguan"
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={submittingAction}
                  onClick={handleBorrowSubmit}
                  className="px-5 py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-60 text-sm font-semibold text-[var(--color-primary-ink)] transition-colors cursor-pointer"
                >
                  {submittingAction
                    ? 'Memproses...'
                    : user
                      ? 'Ajukan Peminjaman Buku'
                      : 'Masuk untuk Meminjam'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-[var(--color-ink-muted)]">
                  Seluruh eksemplar sedang dipinjam anggota lain. Anda dapat membuat reservasi agar diprioritaskan saat buku dikembalikan.
                </p>
                {settings.allowReservation && (
                  <button
                    type="button"
                    disabled={submittingAction}
                    onClick={handleReserveSubmit}
                    className="px-5 py-2.5 rounded-lg bg-[var(--color-blueberry)] hover:bg-[var(--color-blueberry-hover)] disabled:opacity-60 text-sm font-semibold text-[var(--color-ink)] transition-colors cursor-pointer"
                  >
                    {submittingAction
                      ? 'Memproses...'
                      : user
                        ? 'Buat Reservasi Antrean'
                        : 'Masuk untuk Reservasi'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Reviews & Ratings */}
          <div className="pt-4 space-y-6">
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[var(--color-ink)]">
                Ulasan & Rating Pembaca
              </h2>
              <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                Bagikan kesan Anda setelah membaca buku ini untuk membantu anggota lain.
              </p>
            </div>

            <form
              onSubmit={handleReviewSubmit}
              className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac)]/35 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-medium text-[var(--color-ink)]">
                  Beri Rating Anda
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setRating(val)}
                      aria-label={`Beri ${val} bintang`}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-5 h-5 transition-colors ${
                          val <= rating
                            ? 'text-[var(--color-ink)] fill-[var(--color-lemon)]'
                            : 'text-[var(--color-border-main)]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={
                  user
                    ? 'Tulis ulasan Anda mengenai isi atau kualitas buku ini...'
                    : 'Masuk terlebih dahulu untuk menuliskan ulasan.'
                }
                className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={submittingReview}
                className="px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-60 text-xs font-semibold text-[var(--color-primary-ink)] transition-colors cursor-pointer"
              >
                {submittingReview ? 'Mengirim...' : 'Kirim Ulasan'}
              </button>
            </form>

            <div className="divide-y divide-[var(--color-border-soft)] rounded-xl border border-[var(--color-border-main)] bg-white">
              {bookReviews.length === 0 ? (
                <p className="p-6 text-sm text-[var(--color-ink-muted)] text-center">
                  Belum ada ulasan untuk buku ini. Jadilah yang pertama mengulas!
                </p>
              ) : (
                bookReviews.map((rev) => (
                  <div key={rev.id} className="p-5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[var(--color-ink)]">
                          {rev.userName}
                        </p>
                        <p className="text-xs text-[var(--color-ink-muted)] tabular-nums">
                          {formatDateId(rev.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-0.5 px-2 py-1 rounded bg-[var(--color-lemon)]/75">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= rev.rating
                                ? 'text-[var(--color-ink)] fill-[var(--color-ink)]'
                                : 'text-[var(--color-ink)]/25'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="mt-2.5 text-sm text-[var(--color-ink)]/90 leading-relaxed">
                      {rev.comment}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Related Books */}
          {relatedBooks.length > 0 && (
            <div className="pt-6 border-t border-[var(--color-border-main)]/60">
              <h3 className="font-editorial text-lg font-semibold text-[var(--color-ink)] mb-4">
                Bacaan Serupa di Kategori {book.category}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {relatedBooks.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onSelectBook(rel.id)}
                    className="group flex items-center gap-3 p-3 rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)]/55 hover:bg-[var(--color-lilac)]/60 text-left transition-colors cursor-pointer"
                  >
                    <BookCover
                      book={rel}
                      compact
                      className="w-14 h-20 rounded-md shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--color-ink)] group-hover:text-[var(--color-primary-text)] line-clamp-2">
                        {rel.title}
                      </p>
                      <p className="text-[11px] text-[var(--color-ink-muted)] mt-1 truncate">
                        {rel.author}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
