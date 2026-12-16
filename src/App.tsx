import { useCallback, useEffect, useState } from 'react';
import { Bell, Menu, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { api, setStoredToken } from './lib/api';
import { AuthModal } from './components/AuthModal';
import { BookDetailView } from './components/BookDetailView';
import { CatalogView } from './components/CatalogView';
import { MemberDashboard } from './components/MemberDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import type { LibraryBootstrapPayload } from './types';

type ActiveView = 'home' | 'catalog' | 'detail' | 'dashboard';

export default function App() {
  const [data, setData] = useState<LibraryBootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ActiveView>('home');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
    }, 4000);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const payload = await api.bootstrap();
      setData(payload);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal memuat data perpustakaan.');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const handleLogout = () => {
    setStoredToken(null);
    setView('home');
    refreshData();
    showToast('ok', 'Anda telah keluar dari akun.');
  };

  const handleSelectBook = (bookId: string) => {
    setSelectedBookId(bookId);
    setView('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickBorrow = async (bookId: string, notes?: string) => {
    try {
      await api.requestBorrow(bookId, notes);
      await refreshData();
      showToast('ok', 'Permintaan peminjaman berhasil dicatat.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal meminjam buku.';
      showToast('err', msg);
      throw err;
    }
  };

  const handleQuickReserve = async (bookId: string) => {
    try {
      await api.createReservation(bookId);
      await refreshData();
      showToast('ok', 'Reservasi buku berhasil dicatat.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat reservasi.';
      showToast('err', msg);
      throw err;
    }
  };

  const handleToggleWishlist = async (bookId: string) => {
    try {
      const res = await api.toggleWishlist(bookId);
      await refreshData();
      showToast(
        'ok',
        res.saved ? 'Buku disimpan ke daftar favorit.' : 'Buku dihapus dari daftar favorit.'
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal memperbarui favorit.');
    }
  };

  const handleExtendTransaction = async (transactionId: string) => {
    await api.extendTransaction(transactionId);
    await refreshData();
    showToast('ok', 'Masa peminjaman diperpanjang.');
  };

  const handleCancelReservation = async (reservationId: string) => {
    await api.cancelReservation(reservationId);
    await refreshData();
    showToast('ok', 'Reservasi berhasil dibatalkan.');
  };

  const handleSubmitReview = async (bookId: string, rating: number, comment: string) => {
    await api.submitReview(bookId, rating, comment);
    await refreshData();
    showToast('ok', 'Ulasan Anda telah dipublikasikan.');
  };

  const handleMarkNotificationsRead = async (id?: string) => {
    await api.markNotificationsRead(id);
    await refreshData();
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-[#FAF8FC] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[#5B3E6D] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="font-editorial text-lg text-[#1F1726]">Memuat Path Library...</p>
        </div>
      </div>
    );
  }

  const { user, books, transactions, reservations, reviews, wishlist, notifications, members, settings } =
    data;
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const selectedBook = selectedBookId ? books.find((b) => b.id === selectedBookId) : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8FC] text-[#1F1726]">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#FAF8FC]/95 backdrop-blur-sm border-b border-[#E1D7EA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => {
              setView('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-editorial text-xl font-bold tracking-tight text-[#5B3E6D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Path Library
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#61536E]">
            <button
              type="button"
              onClick={() => {
                setView('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#5B3E6D] cursor-pointer ${
                view === 'home' ? 'text-[#5B3E6D] font-semibold underline underline-offset-8' : ''
              }`}
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => {
                setView('catalog');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#5B3E6D] cursor-pointer ${
                view === 'catalog' || view === 'detail'
                  ? 'text-[#5B3E6D] font-semibold underline underline-offset-8'
                  : ''
              }`}
            >
              Katalog Buku
            </button>
            {user && (
              <button
                type="button"
                onClick={() => setView('dashboard')}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#5B3E6D] cursor-pointer ${
                  view === 'dashboard'
                    ? 'text-[#5B3E6D] font-semibold underline underline-offset-8'
                    : ''
                }`}
              >
                {user.role === 'admin' ? 'Konsol Admin' : 'Dashboard Anggota'}
              </button>
            )}
            <a
              href="#tentang-layanan"
              onClick={() => {
                if (view !== 'home') setView('home');
              }}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#5B3E6D]"
            >
              Ketentuan Pinjam
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action / Account Control */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsNotifOpen(true)}
                  aria-label="Buka notifikasi"
                  className="relative p-2 rounded-lg border border-[#E1D7EA] bg-white hover:bg-[#EFE9F4] text-[#1F1726] transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#5B3E6D] text-[#FAF8FC] text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setView('dashboard')}
                  className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5B3E6D] hover:bg-[#482F58] text-xs font-semibold text-[#FAF8FC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{user.fullName.split(' ')[0]}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setIsAuthOpen(true)}
                className="px-4 py-2 rounded-lg bg-[#5B3E6D] hover:bg-[#482F58] text-xs font-semibold text-[#FAF8FC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Masuk / Daftar
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((v) => !v)}
              aria-label="Menu navigasi"
              className="md:hidden p-2 rounded-lg border border-[#E1D7EA] text-[#1F1726]"
            >
              {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-[#E1D7EA] bg-[#FAF8FC] px-4 py-3 space-y-1">
            <button
              type="button"
              onClick={() => {
                setView('home');
                setIsMobileMenuOpen(false);
              }}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#1F1726] hover:bg-[#EFE9F4]"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => {
                setView('catalog');
                setIsMobileMenuOpen(false);
              }}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#1F1726] hover:bg-[#EFE9F4]"
            >
              Katalog Buku
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setView('dashboard');
                  setIsMobileMenuOpen(false);
                }}
                className="block w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-[#5B3E6D] hover:bg-[#EFE9F4]"
              >
                {user.role === 'admin' ? 'Konsol Admin' : 'Dashboard Anggota'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsAuthOpen(true);
                  setIsMobileMenuOpen(false);
                }}
                className="block w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-[#5B3E6D] hover:bg-[#EFE9F4]"
              >
                Masuk / Daftar
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <div className="flex-1">
        {view === 'detail' && selectedBook ? (
          <BookDetailView
            book={selectedBook}
            allBooks={books}
            user={user}
            reviews={reviews}
            transactions={transactions}
            reservations={reservations}
            isWishlisted={wishlist.some((w) => w.bookId === selectedBook.id)}
            settings={settings}
            onBack={() => setView('catalog')}
            onSelectBook={handleSelectBook}
            onOpenAuth={() => setIsAuthOpen(true)}
            onBorrow={handleQuickBorrow}
            onReserve={handleQuickReserve}
            onCancelReservation={handleCancelReservation}
            onExtend={handleExtendTransaction}
            onToggleWishlist={handleToggleWishlist}
            onSubmitReview={handleSubmitReview}
          />
        ) : view === 'dashboard' && user ? (
          user.role === 'admin' ? (
            <AdminDashboard
              user={user}
              books={books}
              members={members}
              transactions={transactions}
              reservations={reservations}
              settings={settings}
              onRefresh={refreshData}
              onSelectBook={handleSelectBook}
              onProfileUpdated={(u) => setData((d) => (d ? { ...d, user: u } : d))}
              onLogout={handleLogout}
            />
          ) : (
            <MemberDashboard
              user={user}
              books={books}
              transactions={transactions}
              reservations={reservations}
              wishlist={wishlist}
              notifications={notifications}
              settings={settings}
              onSelectBook={handleSelectBook}
              onNavigateCatalog={() => setView('catalog')}
              onExtendTransaction={handleExtendTransaction}
              onBorrowBook={handleQuickBorrow}
              onCancelReservation={handleCancelReservation}
              onToggleWishlist={handleToggleWishlist}
              onMarkNotificationsRead={handleMarkNotificationsRead}
              onProfileUpdated={(u) => setData((d) => (d ? { ...d, user: u } : d))}
              onLogout={handleLogout}
            />
          )
        ) : (
          <CatalogView
            mode={view === 'catalog' ? 'catalog' : 'home'}
            user={user}
            books={books}
            transactions={transactions}
            reservations={reservations}
            wishlist={wishlist}
            settings={settings}
            onSelectBook={handleSelectBook}
            onNavigateCatalog={() => {
              setView('catalog');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenAuth={() => setIsAuthOpen(true)}
            onToggleWishlist={handleToggleWishlist}
            onQuickBorrow={handleQuickBorrow}
            onQuickReserve={handleQuickReserve}
          />
        )}
      </div>

      {/* Footer & Borrowing Policy Summary */}
      <footer
        id="tentang-layanan"
        className="border-t border-[#E1D7EA] bg-[#EFE9F4]/65 text-[#3B2F47]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
          <div>
            <p className="font-editorial text-lg font-bold text-[#5B3E6D]">Path Library</p>
            <p className="mt-2 text-xs text-[#61536E] leading-relaxed max-w-sm">
              Sistem manajemen perpustakaan digital terpadu untuk sirkulasi buku, katalog bibliografi, reservasi antrean, serta pelaporan aktivitas anggota.
            </p>
          </div>
          <div>
            <p className="font-semibold text-xs text-[#1F1726] mb-2">Ketentuan Peminjaman Aktif</p>
            <ul className="space-y-1 text-xs text-[#61536E] tabular-nums">
              <li>Maksimal pinjam: {settings.maxBooksPerMember} buku per anggota</li>
              <li>Durasi standar: {settings.loanDurationDays} hari kalender</li>
              <li>
                Perpanjangan:{' '}
                {settings.allowExtension
                  ? `Maks. ${settings.maxExtensions}x (+${settings.extensionDays} hari)`
                  : 'Tidak tersedia'}
              </li>
              <li>
                Reservasi antrean: {settings.allowReservation ? 'Tersedia online' : 'Nonaktif'}
              </li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-xs text-[#1F1726] mb-2">Navigasi Layanan</p>
            <div className="flex flex-col items-start gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setView('catalog');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="hover:text-[#5B3E6D] cursor-pointer"
              >
                Jelajahi Katalog Digital
              </button>
              <button
                type="button"
                onClick={() => (user ? setView('dashboard') : setIsAuthOpen(true))}
                className="hover:text-[#5B3E6D] cursor-pointer"
              >
                {user ? 'Buka Dashboard Saya' : 'Masuk atau Registrasi Akun'}
              </button>
            </div>
          </div>
        </div>
        <div className="border-t border-[#E1D7EA] py-4 px-4 text-center text-xs text-[#61536E]">
          © {new Date().getFullYear()} Path Library. Hak cipta dilindungi.
        </div>
      </footer>

      {/* Modals & Drawers */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onSuccess={async (loggedUser) => {
          await refreshData();
          setView('dashboard');
          showToast('ok', `Selamat datang, ${loggedUser.fullName}.`);
        }}
      />

      {user && (
        <NotificationsDrawer
          isOpen={isNotifOpen}
          notifications={notifications}
          onClose={() => setIsNotifOpen(false)}
          onMarkRead={handleMarkNotificationsRead}
          onSelectBook={handleSelectBook}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-[#E1D7EA] bg-[#1F1726] text-[#FAF8FC] px-4 py-3 shadow-lg flex items-center gap-2.5 text-xs font-medium">
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-[#9B7BB5] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-[#C7B0DC] shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
