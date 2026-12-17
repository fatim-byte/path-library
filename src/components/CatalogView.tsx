import { useMemo, useState } from 'react';
import {
  Search,
  Heart,
  Star,
  ArrowRight,
  BookOpen,
  Clock,
  SlidersHorizontal,
} from 'lucide-react';
import { BookCover } from './BookCover';
import { COLLECTION_TYPES, LIBRARY_CATEGORIES } from '../lib/formatters';
import type {
  Book,
  LibrarySettings,
  Reservation,
  Transaction,
  User,
  WishlistItem,
} from '../types';

interface CatalogViewProps {
  mode: 'home' | 'catalog';
  user: User | null;
  books: Book[];
  transactions: Transaction[];
  reservations: Reservation[];
  wishlist: WishlistItem[];
  settings: LibrarySettings;
  onSelectBook: (bookId: string) => void;
  onNavigateCatalog: () => void;
  onOpenAuth: () => void;
  onToggleWishlist: (bookId: string) => Promise<void>;
  onQuickBorrow: (bookId: string) => Promise<void>;
  onQuickReserve: (bookId: string) => Promise<void>;
}

export function CatalogView({
  mode,
  user,
  books,
  transactions,
  reservations,
  wishlist,
  settings,
  onSelectBook,
  onNavigateCatalog,
  onOpenAuth,
  onToggleWishlist,
  onQuickBorrow,
  onQuickReserve,
}: CatalogViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [selectedType, setSelectedType] = useState<string>('Semua');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'borrowed'>(
    'all'
  );
  const [busyBookId, setBusyBookId] = useState<string | null>(null);

  const wishlistSet = useMemo(() => new Set(wishlist.map((w) => w.bookId)), [wishlist]);

  const activeBookIds = useMemo(() => {
    const map = new Map<string, Transaction>();
    for (const t of transactions) {
      if (t.status === 'pending' || t.status === 'borrowed' || t.status === 'overdue') {
        map.set(t.bookId, t);
      }
    }
    return map;
  }, [transactions]);

  const activeReservationSet = useMemo(() => {
    return new Set(
      reservations
        .filter((r) => r.status === 'waiting' || r.status === 'ready')
        .map((r) => r.bookId)
    );
  }, [reservations]);

  const recommendedBooks = useMemo(() => {
    const favCats = new Set(user?.favoriteCategories || []);
    const borrowedCatScores = new Map<string, number>();
    for (const t of transactions) {
      const bk = books.find((b) => b.id === t.bookId);
      if (bk) {
        borrowedCatScores.set(bk.category, (borrowedCatScores.get(bk.category) || 0) + 2);
      }
    }

    return [...books]
      .sort((a, b) => {
        const scoreA =
          (favCats.has(a.category) ? 10 : 0) +
          (borrowedCatScores.get(a.category) || 0) +
          a.borrowCount * 0.15 +
          a.averageRating;
        const scoreB =
          (favCats.has(b.category) ? 10 : 0) +
          (borrowedCatScores.get(b.category) || 0) +
          b.borrowCount * 0.15 +
          b.averageRating;
        return scoreB - scoreA;
      })
      .slice(0, 4);
  }, [books, user, transactions]);

  const popularBooks = useMemo(
    () => [...books].sort((a, b) => b.borrowCount - a.borrowCount).slice(0, 4),
    [books]
  );

  const newestBooks = useMemo(
    () =>
      [...books]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 4),
    [books]
  );

  const categoriesAvailable = useMemo(() => {
    const set = new Set([...LIBRARY_CATEGORIES, ...books.map((b) => b.category)]);
    return ['Semua', ...Array.from(set)];
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (selectedCategory !== 'Semua' && b.category !== selectedCategory) return false;
      if (selectedType !== 'Semua' && b.collectionType !== selectedType) return false;
      if (availabilityFilter === 'available' && (b.availableCopies <= 0 || b.status !== 'Tersedia')) {
        return false;
      }
      if (availabilityFilter === 'borrowed' && b.availableCopies > 0) {
        return false;
      }
      if (q) {
        const haystack = `${b.title} ${b.author} ${b.isbn} ${b.category} ${b.publisher}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [books, searchQuery, selectedCategory, selectedType, availabilityFilter]);

  const totalCopies = useMemo(
    () => books.reduce((sum, b) => sum + b.totalCopies, 0),
    [books]
  );
  const availableCopies = useMemo(
    () => books.reduce((sum, b) => sum + b.availableCopies, 0),
    [books]
  );

  const handleAction = async (bookId: string, fn: (id: string) => Promise<void>) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    setBusyBookId(bookId);
    try {
      await fn(bookId);
    } finally {
      setBusyBookId(null);
    }
  };

  const renderBookCard = (book: Book) => {
    const isSaved = wishlistSet.has(book.id);
    const activeTrx = activeBookIds.get(book.id);
    const hasRes = activeReservationSet.has(book.id);
    const isBusy = busyBookId === book.id;

    return (
      <article
        key={book.id}
        className="group flex flex-col rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)]/65 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
      >
        <div className="relative">
          <button
            type="button"
            onClick={() => onSelectBook(book.id)}
            className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] cursor-pointer"
          >
            <BookCover
              book={book}
              className="aspect-[3/4] w-full rounded-none border-0 border-b border-[var(--color-border-main)]"
            />
          </button>
          <button
            type="button"
            onClick={() => handleAction(book.id, onToggleWishlist)}
            aria-label={isSaved ? 'Hapus dari favorit' : 'Simpan ke favorit'}
            className={`absolute top-3 right-3 p-2 rounded-lg border transition-colors cursor-pointer ${
              isSaved
                ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--color-primary-ink)]'
                : 'bg-[var(--color-page)]/95 border-[var(--color-border-main)] text-[var(--color-ink-muted)] hover:text-[var(--color-primary-text)]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
          </button>
        </div>

        <div className="flex-1 flex flex-col p-4 sm:p-5">
          <div className="flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)] mb-1.5 truncate">
            <span className="truncate">{book.category}</span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0">{book.collectionType}</span>
          </div>

          <button
            type="button"
            onClick={() => onSelectBook(book.id)}
            className="text-left focus-visible:outline-none cursor-pointer"
          >
            <h3 className="font-semibold text-[15px] leading-snug text-[var(--color-ink)] group-hover:text-[var(--color-primary-text)] transition-colors line-clamp-2">
              {book.title}
            </h3>
          </button>

          <p className="text-xs text-[var(--color-ink-muted)] mt-1 truncate">{book.author}</p>

          <div className="mt-3 pt-3 border-t border-[var(--color-border-soft)] flex items-center justify-between text-xs tabular-nums">
            <span
              className={`font-medium ${
                book.status === 'Pemeliharaan'
                  ? 'text-[#8C5319]'
                  : book.availableCopies > 0
                    ? 'text-[#215E38]'
                    : 'text-[#A62828]'
              }`}
            >
              {book.status === 'Pemeliharaan'
                ? 'Pemeliharaan'
                : book.availableCopies > 0
                  ? `Tersedia (${book.availableCopies}/${book.totalCopies})`
                  : 'Dipinjam Semua'}
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--color-lemon)] text-[var(--color-ink)] font-medium">
              <Star className="w-3 h-3 text-[var(--color-ink)] fill-[var(--color-ink)]" />
              {book.averageRating > 0 ? book.averageRating.toFixed(1) : 'Baru'}
            </span>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectBook(book.id)}
              className="flex-1 py-2 px-3 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/30 hover:bg-[var(--color-blueberry)]/55 text-xs font-medium text-[var(--color-ink)] transition-colors whitespace-nowrap cursor-pointer"
            >
              Detail Buku
            </button>
            {activeTrx ? (
              <span className="py-2 px-3 rounded-lg bg-[var(--color-lilac)] text-xs font-semibold text-[var(--color-ink)] whitespace-nowrap">
                {activeTrx.status === 'pending' ? 'Menunggu' : 'Dipinjam'}
              </span>
            ) : book.status === 'Pemeliharaan' ? (
              <span className="py-2 px-3 rounded-lg bg-[var(--color-lilac)]/60 text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
                Perawatan
              </span>
            ) : book.availableCopies > 0 ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleAction(book.id, onQuickBorrow)}
                className="py-2 px-3.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-60 text-xs font-semibold text-[var(--color-primary-ink)] transition-colors whitespace-nowrap cursor-pointer"
              >
                {isBusy ? '...' : 'Pinjam'}
              </button>
            ) : hasRes ? (
              <span className="py-2 px-3 rounded-lg bg-[var(--color-lemon)] text-xs font-semibold text-[var(--color-ink)] whitespace-nowrap">
                Direservasi
              </span>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleAction(book.id, onQuickReserve)}
                className="py-2 px-3.5 rounded-lg bg-[var(--color-blueberry)] hover:bg-[var(--color-blueberry-hover)] disabled:opacity-60 text-xs font-semibold text-[var(--color-ink)] transition-colors whitespace-nowrap cursor-pointer"
              >
                {isBusy ? '...' : 'Reservasi'}
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-12 pb-16">
      {mode === 'home' && (
        <>
          {/* Hero Split Section — Soft Lilac backdrop */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch rounded-2xl border border-[var(--color-border-main)] bg-[var(--color-lilac)]/55 overflow-hidden">
              <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-center">
                <p className="inline-flex items-center gap-2 self-start px-2.5 py-1 rounded-md bg-[var(--color-lemon)] text-xs font-semibold text-[var(--color-ink)] mb-4">
                  Perpustakaan Digital Terintegrasi · Path Library
                </p>
                <h1 className="font-editorial text-3xl sm:text-4xl lg:text-[42px] font-semibold leading-[1.15] text-[var(--color-ink)] mb-4">
                  Ruang Baca Tenang untuk Menjelajah Gagasan dan Pengetahuan
                </h1>
                <p className="text-[15px] sm:text-base text-[var(--color-ink-muted)] leading-relaxed max-w-xl mb-7">
                  Temukan koleksi kurasi buku cetak, e-book, referensi arsip, dan jurnal. Ajukan peminjaman daring, pantau tenggat waktu, dan simpan daftar bacaan favorit Anda dalam satu platform hangat dan terstruktur.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onNavigateCatalog}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-sm font-semibold text-[var(--color-primary-ink)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Jelajahi Katalog Lengkap
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {!user && (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="px-5 py-3 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-blueberry)] hover:bg-[var(--color-blueberry-hover)] text-sm font-semibold text-[var(--color-ink)] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Daftar / Masuk Anggota
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6 min-h-[260px] sm:min-h-[340px] lg:min-h-full relative bg-[var(--color-lilac)]">
                <img
                  src="/src/assets/images/hero_library_reading_1797410046936.jpg"
                  alt="Suasana ruang baca Path Library"
                  referrerPolicy="no-referrer"
                  className="w-full h-full lg:h-full object-cover"
                />
              </div>
            </div>

            {/* 4-Column Summary Strip below Hero */}
            <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] px-5 py-4">
                <p className="text-xs text-[var(--color-ink-muted)]">Judul Terkurasi</p>
                <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-ink)] tabular-nums">
                  {books.length} Judul
                </p>
              </div>
              <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] px-5 py-4">
                <p className="text-xs text-[var(--color-ink-muted)]">Eksemplar Tersedia</p>
                <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-primary-text)] tabular-nums">
                  {availableCopies} / {totalCopies}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] px-5 py-4">
                <p className="text-xs text-[var(--color-ink-muted)]">Batas Pinjam Anggota</p>
                <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-ink)] tabular-nums">
                  Maks. {settings.maxBooksPerMember} Buku
                </p>
              </div>
              <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] px-5 py-4">
                <p className="text-xs text-[var(--color-ink-muted)]">Durasi Pinjam Standar</p>
                <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-ink)] tabular-nums">
                  {settings.loanDurationDays} Hari
                </p>
              </div>
            </div>
          </section>

          {/* Personalized / Popular Section */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-semibold text-[var(--color-primary-text)] mb-1">
                  {user ? 'Rekomendasi Untuk Anda' : 'Koleksi Terpopuler'}
                </p>
                <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[var(--color-ink)]">
                  {user
                    ? `Pilihan Berdasarkan Minat ${user.fullName.split(' ')[0]}`
                    : 'Buku Paling Sering Dipinjam'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onNavigateCatalog}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-primary-text)] hover:underline whitespace-nowrap cursor-pointer"
              >
                Lihat semua koleksi
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {(user ? recommendedBooks : popularBooks).map(renderBookCard)}
            </div>
          </section>

          {/* New Arrivals Section */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-semibold text-[var(--color-primary-text)] mb-1">
                  Pembaruan Kurasi
                </p>
                <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[var(--color-ink)]">
                  Koleksi Terbaru di Rak
                </h2>
              </div>
              <div className="inline-flex items-center gap-2 text-xs text-[var(--color-ink-muted)]">
                <Clock className="w-4 h-4 text-[var(--color-ink)]" />
                <span>Diperbarui berkala oleh kurator</span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {newestBooks.map(renderBookCard)}
            </div>
          </section>
        </>
      )}

      {/* Full Digital Catalog & Search Section */}
      <section id="katalog-digital" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
        <div className="rounded-2xl border border-[var(--color-border-main)] bg-[var(--color-lilac)]/45 p-6 sm:p-8 mb-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-6">
            <div>
              <p className="text-xs font-semibold text-[var(--color-primary-text)] mb-1">
                Katalog Digital
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[var(--color-ink)]">
                Telusuri Seluruh Koleksi Buku
              </h2>
              <p className="text-sm text-[var(--color-ink-muted)] mt-1">
                Cari berdasarkan judul, penulis, nomor ISBN, atau saring berdasarkan kategori dan status ketersediaan.
              </p>
            </div>

            {/* Search Input */}
            <div className="relative w-full lg:w-96">
              <Search className="w-4 h-4 text-[var(--color-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul, penulis, ISBN..."
                aria-label="Cari koleksi buku"
                className="w-full rounded-lg border border-[var(--color-border-main)] bg-white pl-10 pr-4 py-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/65 focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/25"
              />
            </div>
          </div>

          {/* Filter Bar */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {categoriesAvailable.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold'
                      : 'bg-white border border-[var(--color-border-main)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[var(--color-border-main)]/60">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-muted)] mr-1">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Jenis:
                </span>
                {(['Semua', ...COLLECTION_TYPES] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedType(t)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      selectedType === t
                        ? 'bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold'
                        : 'bg-white border border-[var(--color-border-main)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--color-blueberry)]/35 border border-[var(--color-border-main)]/50">
                {(
                  [
                    { id: 'all', label: 'Semua Status' },
                    { id: 'available', label: 'Tersedia' },
                    { id: 'borrowed', label: 'Dipinjam' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAvailabilityFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      availabilityFilter === opt.id
                        ? 'bg-white text-[var(--color-ink)] font-semibold shadow-xs'
                        : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between mb-5 text-xs text-[var(--color-ink-muted)] tabular-nums">
          <span>
            Menampilkan {filteredBooks.length} dari {books.length} koleksi
          </span>
          {(searchQuery ||
            selectedCategory !== 'Semua' ||
            selectedType !== 'Semua' ||
            availabilityFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('Semua');
                setSelectedType('Semua');
                setAvailabilityFilter('all');
              }}
              className="font-semibold text-[var(--color-primary-text)] hover:underline cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>

        {filteredBooks.length === 0 ? (
          <div className="rounded-2xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)]/50 p-12 text-center">
            <BookOpen className="w-10 h-10 text-[var(--color-ink)] mx-auto mb-3" />
            <h3 className="font-editorial text-xl font-semibold text-[var(--color-ink)]">
              Tidak Ada Koleksi yang Cocok
            </h3>
            <p className="text-sm text-[var(--color-ink-muted)] mt-1 max-w-md mx-auto">
              Coba ubah kata kunci pencarian atau atur ulang filter kategori dan ketersediaan.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('Semua');
                setSelectedType('Semua');
                setAvailabilityFilter('all');
              }}
              className="mt-5 px-4 py-2 rounded-lg bg-[var(--color-primary)] text-[var(--color-primary-ink)] text-xs font-semibold cursor-pointer"
            >
              Tampilkan Semua Buku
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredBooks.map(renderBookCard)}
          </div>
        )}
      </section>
    </div>
  );
}
