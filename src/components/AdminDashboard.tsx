import { useMemo, useState, type FormEvent } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  ArrowLeftRight,
  Users,
  FileBarChart2,
  Settings,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  RotateCcw,
  Download,
  FileSpreadsheet,
  Search,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  History,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  COLLECTION_TYPES,
  CURATED_COVERS,
  LIBRARY_CATEGORIES,
  formatDateId,
  getReservationLabel,
  getTransactionLabel,
} from '../lib/formatters';
import {
  buildReportData,
  downloadReportExcel,
  downloadReportPdf,
  type ReportType,
} from '../lib/reports';
import { BookCover } from './BookCover';
import { ProfileSettingsForm } from './ProfileSettingsForm';
import type {
  Book,
  BookStatus,
  CollectionType,
  LibrarySettings,
  MembershipStatus,
  Reservation,
  Transaction,
  User,
  UserRole,
} from '../types';

type AdminTab = 'overview' | 'books' | 'transactions' | 'members' | 'reports' | 'settings';

interface AdminDashboardProps {
  user: User;
  books: Book[];
  members: User[];
  transactions: Transaction[];
  reservations: Reservation[];
  settings: LibrarySettings;
  onRefresh: () => Promise<void>;
  onSelectBook: (bookId: string) => void;
  onProfileUpdated: (user: User) => void;
  onLogout: () => void;
}

export function AdminDashboard({
  user,
  books,
  members,
  transactions,
  reservations,
  settings,
  onRefresh,
  onSelectBook,
  onProfileUpdated,
  onLogout,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Books management state
  const [bookSearch, setBookSearch] = useState('');
  const [bookCatFilter, setBookCatFilter] = useState('Semua');
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [bookForm, setBookForm] = useState({
    title: '',
    isbn: '',
    author: '',
    publisher: '',
    publishYear: new Date().getFullYear(),
    category: LIBRARY_CATEGORIES[0],
    collectionType: 'Cetak' as CollectionType,
    description: '',
    coverUrl: '',
    coverTheme: '#E7BEF8',
    totalCopies: 3,
    status: 'Tersedia' as BookStatus,
  });
  const [deletingBookId, setDeletingBookId] = useState<string | null>(null);

  // Transactions management state
  const [trxSubTab, setTrxSubTab] = useState<
    'all' | 'pending' | 'active' | 'overdue' | 'returned' | 'reservations'
  >('all');
  const [rejectingTrxId, setRejectingTrxId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Members management state
  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'Semua' | MembershipStatus>('Semua');
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<User | null>(null);
  const [memberForm, setMemberForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    membershipStatus: 'Aktif' as MembershipStatus,
    role: 'member' as UserRole,
  });
  const [historyMember, setHistoryMember] = useState<User | null>(null);

  // Reports state
  const [reportType, setReportType] = useState<ReportType>('transactions');
  const [reportStart, setReportStart] = useState('');
  const [reportEnd, setReportEnd] = useState('');
  const [reportCategory, setReportCategory] = useState('Semua');

  // Settings state
  const [settingsForm, setSettingsForm] = useState<LibrarySettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const userMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  // Real-time KPIs
  const kpis = useMemo(() => {
    const totalCopies = books.reduce((s, b) => s + b.totalCopies, 0);
    const activeLoans = transactions.filter((t) => t.status === 'borrowed').length;
    const overdueLoans = transactions.filter((t) => t.status === 'overdue').length;
    const pendingRequests = transactions.filter((t) => t.status === 'pending').length;
    const returnedTotal = transactions.filter((t) => t.status === 'returned').length;
    const activeReservations = reservations.filter(
      (r) => r.status === 'waiting' || r.status === 'ready'
    ).length;
    const registeredMembers = members.filter((m) => m.role === 'member').length;

    return {
      totalTitles: books.length,
      totalCopies,
      registeredMembers,
      activeLoans: activeLoans + overdueLoans,
      overdueLoans,
      pendingRequests,
      returnedTotal,
      activeReservations,
    };
  }, [books, members, transactions, reservations]);

  // Category analytics for charts
  const categoryStats = useMemo(() => {
    const map = new Map<string, { category: string; borrows: number; titles: number; copies: number }>();
    for (const b of books) {
      const cur = map.get(b.category) || { category: b.category, borrows: 0, titles: 0, copies: 0 };
      cur.borrows += b.borrowCount;
      cur.titles += 1;
      cur.copies += b.totalCopies;
      map.set(b.category, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.borrows - a.borrows);
  }, [books]);

  const maxCategoryBorrows = useMemo(
    () => Math.max(1, ...categoryStats.map((c) => c.borrows)),
    [categoryStats]
  );

  const topPopularBooks = useMemo(
    () => [...books].sort((a, b) => b.borrowCount - a.borrowCount).slice(0, 5),
    [books]
  );

  const filteredBooks = useMemo(() => {
    const q = bookSearch.trim().toLowerCase();
    return books.filter((b) => {
      if (bookCatFilter !== 'Semua' && b.category !== bookCatFilter) return false;
      if (q) {
        const text = `${b.title} ${b.author} ${b.isbn} ${b.publisher}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [books, bookSearch, bookCatFilter]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (trxSubTab === 'pending') return t.status === 'pending';
      if (trxSubTab === 'active') return t.status === 'borrowed' || t.status === 'overdue';
      if (trxSubTab === 'overdue') return t.status === 'overdue';
      if (trxSubTab === 'returned') return t.status === 'returned' || t.status === 'rejected';
      return true;
    });
  }, [transactions, trxSubTab]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (memberStatusFilter !== 'Semua' && m.membershipStatus !== memberStatusFilter) return false;
      if (q) {
        const text = `${m.fullName} ${m.email} ${m.memberCode} ${m.phone}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [members, memberSearch, memberStatusFilter]);

  const reportPreview = useMemo(
    () =>
      buildReportData(reportType, {
        books,
        members,
        transactions,
        startDate: reportStart,
        endDate: reportEnd,
        categoryFilter: reportCategory,
      }),
    [reportType, books, members, transactions, reportStart, reportEnd, reportCategory]
  );

  const showOk = (text: string) => setFeedback({ type: 'ok', text });
  const showErr = (err: unknown) =>
    setFeedback({
      type: 'err',
      text: err instanceof Error ? err.message : 'Terjadi kesalahan operasi.',
    });

  // Book handlers
  const openAddBook = () => {
    setEditingBook(null);
    setBookForm({
      title: '',
      isbn: '',
      author: '',
      publisher: '',
      publishYear: new Date().getFullYear(),
      category: LIBRARY_CATEGORIES[0],
      collectionType: 'Cetak',
      description: '',
      coverUrl: '',
      coverTheme: '#E7BEF8',
      totalCopies: 3,
      status: 'Tersedia',
    });
    setIsBookModalOpen(true);
  };

  const openEditBook = (b: Book) => {
    setEditingBook(b);
    setBookForm({
      title: b.title,
      isbn: b.isbn,
      author: b.author,
      publisher: b.publisher,
      publishYear: b.publishYear,
      category: b.category,
      collectionType: b.collectionType,
      description: b.description,
      coverUrl: b.coverUrl,
      coverTheme: b.coverTheme || '#E7BEF8',
      totalCopies: b.totalCopies,
      status: b.status,
    });
    setIsBookModalOpen(true);
  };

  const handleSaveBook = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (editingBook) {
        await api.updateBook(editingBook.id, bookForm);
        showOk(`Koleksi "${bookForm.title}" berhasil diperbarui.`);
      } else {
        await api.createBook(bookForm);
        showOk(`Buku "${bookForm.title}" berhasil ditambahkan ke katalog.`);
      }
      setIsBookModalOpen(false);
      await onRefresh();
    } catch (err) {
      showErr(err);
    }
  };

  const handleDeleteBook = async (id: string) => {
    try {
      await api.deleteBook(id);
      setDeletingBookId(null);
      showOk('Koleksi buku berhasil dihapus.');
      await onRefresh();
    } catch (err) {
      showErr(err);
    }
  };

  // Transaction handlers
  const handleApprove = async (id: string) => {
    try {
      await api.approveTransaction(id);
      showOk('Permintaan peminjaman disetujui dan stok buku diperbarui.');
      await onRefresh();
    } catch (err) {
      showErr(err);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectingTrxId) return;
    try {
      await api.rejectTransaction(rejectingTrxId, rejectionReason);
      setRejectingTrxId(null);
      setRejectionReason('');
      showOk('Permintaan peminjaman telah ditolak.');
      await onRefresh();
    } catch (err) {
      showErr(err);
    }
  };

  const handleReturn = async (id: string) => {
    try {
      await api.returnTransaction(id);
      showOk('Pengembalian buku tercatat. Stok & antrean reservasi diperbarui otomatis.');
      await onRefresh();
    } catch (err) {
      showErr(err);
    }
  };

  const handleExtend = async (id: string) => {
    try {
      await api.extendTransaction(id);
      showOk('Masa peminjaman berhasil diperpanjang.');
      await onRefresh();
    } catch (err) {
      showErr(err);
    }
  };

  // Member handlers
  const openAddMember = () => {
    setEditingMember(null);
    setMemberForm({
      fullName: '',
      email: '',
      phone: '',
      password: '',
      membershipStatus: 'Aktif',
      role: 'member',
    });
    setIsMemberModalOpen(true);
  };

  const openEditMember = (m: User) => {
    setEditingMember(m);
    setMemberForm({
      fullName: m.fullName,
      email: m.email,
      phone: m.phone,
      password: '',
      membershipStatus: m.membershipStatus,
      role: m.role,
    });
    setIsMemberModalOpen(true);
  };

  const handleSaveMember = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (editingMember) {
        await api.updateMember(editingMember.id, {
          fullName: memberForm.fullName,
          email: memberForm.email,
          phone: memberForm.phone,
          membershipStatus: memberForm.membershipStatus,
          role: memberForm.role,
        });
        showOk(`Data anggota ${memberForm.fullName} diperbarui.`);
      } else {
        await api.createMember({
          fullName: memberForm.fullName,
          email: memberForm.email,
          phone: memberForm.phone,
          password: memberForm.password || undefined,
          membershipStatus: memberForm.membershipStatus,
          role: memberForm.role,
        });
        showOk(`Anggota baru ${memberForm.fullName} berhasil ditambahkan.`);
      }
      setIsMemberModalOpen(false);
      await onRefresh();
    } catch (err) {
      showErr(err);
    }
  };

  // Settings handler
  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await api.updateSettings(settingsForm);
      showOk('Pengaturan sistem perpustakaan disimpan dan langsung berlaku.');
      await onRefresh();
    } catch (err) {
      showErr(err);
    } finally {
      setSavingSettings(false);
    }
  };

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard; count?: number }[] =
    [
      { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
      { id: 'books', label: 'Koleksi Buku', icon: BookOpen, count: books.length },
      {
        id: 'transactions',
        label: 'Sirkulasi & Pinjam',
        icon: ArrowLeftRight,
        count: kpis.pendingRequests + kpis.overdueLoans,
      },
      { id: 'members', label: 'Data Anggota', icon: Users, count: kpis.registeredMembers },
      { id: 'reports', label: 'Laporan PDF & Excel', icon: FileBarChart2 },
      { id: 'settings', label: 'Pengaturan Sistem', icon: Settings },
    ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Admin Sidebar — Soft Lilac */}
        <aside className="lg:col-span-3 xl:col-span-2 rounded-2xl border border-[var(--color-border-main)] bg-[var(--color-lilac)]/45 p-4 space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center gap-3 pb-4 border-b border-[var(--color-border-main)]/60">
            <div className="w-10 h-10 rounded-full bg-[var(--color-primary)] text-[var(--color-primary-ink)] flex items-center justify-center font-bold text-xs shrink-0">
              {user.avatarInitials}
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-sm text-[var(--color-ink)] truncate">
                {user.fullName}
              </p>
              <p className="text-[11px] font-mono text-[var(--color-primary-text)] truncate">
                Administrator · {user.memberCode}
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
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold'
                      : 'text-[var(--color-ink)] hover:bg-[var(--color-lilac)]/70'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.count !== undefined && item.count > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold tabular-nums ${
                        item.id === 'transactions'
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

          <div className="pt-4 border-t border-[var(--color-border-main)]/60">
            <button
              type="button"
              onClick={onLogout}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold text-[#8F1D1D] hover:bg-[#FDF2F2] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar Konsol
            </button>
          </div>
        </aside>

        {/* Main Admin Workspace */}
        <main className="lg:col-span-9 xl:col-span-10 space-y-6">
          {feedback && (
            <div
              className={`rounded-xl border p-3.5 text-sm flex items-center justify-between gap-3 ${
                feedback.type === 'ok'
                  ? 'bg-[#EEF6F0] border-[#215E38]/25 text-[#215E38]'
                  : 'bg-[#FDF2F2] border-[#A62828]/25 text-[#8F1D1D]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {feedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                {feedback.text}
              </span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Tutup pesan"
                className="p-1 hover:opacity-75 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[var(--color-primary-text)] mb-1">
                    Konsol Administrator
                  </p>
                  <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[var(--color-ink)]">
                    Ringkasan Aktivitas Perpustakaan
                  </h1>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openAddBook}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-xs font-semibold text-[var(--color-primary-ink)] whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Buku
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('reports')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-blueberry)] hover:bg-[var(--color-blueberry-hover)] text-xs font-semibold text-[var(--color-ink)] whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Unduh Laporan
                  </button>
                </div>
              </div>

              {/* 7-Metric Real-Time KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3.5 tabular-nums">
                <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4">
                  <p className="text-xs text-[var(--color-ink-muted)]">Koleksi Judul</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-ink)]">
                    {kpis.totalTitles}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">
                    {kpis.totalCopies} eksemplar
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4">
                  <p className="text-xs text-[var(--color-ink-muted)]">Anggota</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-ink)]">
                    {kpis.registeredMembers}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">Terdaftar</p>
                </div>
                <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4">
                  <p className="text-xs text-[var(--color-ink-muted)]">Sedang Dipinjam</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-primary-text)]">
                    {kpis.activeLoans}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">
                    Sirkulasi aktif
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4">
                  <p className="text-xs text-[var(--color-ink-muted)]">Pengembalian</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[#215E38]">
                    {kpis.returnedTotal}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">Selesai</p>
                </div>
                <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4">
                  <p className="text-xs text-[var(--color-ink-muted)]">Permintaan Baru</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[#8C5319]">
                    {kpis.pendingRequests}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">Menunggu ACC</p>
                </div>
                <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4">
                  <p className="text-xs text-[var(--color-ink-muted)]">Reservasi</p>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-ink)]">
                    {kpis.activeReservations}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">Antrean buku</p>
                </div>
                <div className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4">
                  <p className="text-xs text-[var(--color-ink-muted)]">Terlambat</p>
                  <p
                    className={`mt-1 font-editorial text-2xl font-semibold ${
                      kpis.overdueLoans > 0 ? 'text-[#A62828]' : 'text-[var(--color-ink)]'
                    }`}
                  >
                    {kpis.overdueLoans}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)] mt-0.5">
                    Perlu tindak lanjut
                  </p>
                </div>
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Bar Diagram: Popularitas per Kategori */}
                <section className="lg:col-span-7 rounded-2xl border border-[var(--color-border-main)] bg-white p-6">
                  <div className="flex items-center justify-between gap-2 mb-5">
                    <div>
                      <h2 className="font-editorial text-lg font-semibold text-[var(--color-ink)]">
                        Distribusi Peminjaman per Kategori
                      </h2>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        Akumulasi peminjaman historis berdasarkan kelompok subjek koleksi
                      </p>
                    </div>
                  </div>
                  <div className="space-y-3.5 tabular-nums">
                    {categoryStats.map((item) => {
                      const pct = Math.round((item.borrows / maxCategoryBorrows) * 100);
                      return (
                        <div key={item.category} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[var(--color-ink)]">
                              {item.category}
                            </span>
                            <span className="text-[var(--color-ink-muted)] font-mono">
                              {item.borrows} pinjaman · {item.titles} judul
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-[var(--color-lilac-soft)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--color-primary)] transition-all duration-300"
                              style={{ width: `${Math.max(6, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Status Sirkulasi & Top Populer */}
                <section className="lg:col-span-5 rounded-2xl border border-[var(--color-border-main)] bg-white p-6 flex flex-col justify-between gap-6">
                  <div>
                    <h2 className="font-editorial text-lg font-semibold text-[var(--color-ink)] mb-1">
                      Buku Paling Populer
                    </h2>
                    <p className="text-xs text-[var(--color-ink-muted)] mb-4">
                      Peringkat teratas berdasarkan jumlah sirkulasi peminjaman
                    </p>
                    <div className="divide-y divide-[var(--color-border-soft)] tabular-nums">
                      {topPopularBooks.map((b, idx) => (
                        <div key={b.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-xs font-semibold text-[var(--color-primary-text)] w-5">
                              0{idx + 1}.
                            </span>
                            <button
                              type="button"
                              onClick={() => onSelectBook(b.id)}
                              className="text-xs font-medium text-[var(--color-ink)] hover:text-[var(--color-primary-text)] truncate text-left cursor-pointer"
                            >
                              {b.title}
                            </button>
                          </div>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--color-lemon)] text-xs font-mono font-semibold text-[var(--color-ink)] shrink-0">
                            {b.borrowCount}x
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Mini Summary */}
                  <div className="pt-4 border-t border-[var(--color-border-soft)] flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[var(--color-ink-muted)]">Rasio Pengembalian Selesai</span>
                    <span className="font-mono font-semibold text-[var(--color-primary-text)]">
                      {transactions.length > 0
                        ? `${Math.round((kpis.returnedTotal / transactions.length) * 100)}%`
                        : '0%'}
                    </span>
                  </div>
                </section>
              </div>

              {/* Recent Transactions & Quick Actions */}
              <section className="rounded-2xl border border-[var(--color-border-main)] bg-white overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[var(--color-border-main)] bg-[var(--color-lilac)]/25">
                  <div>
                    <h2 className="font-editorial text-lg font-semibold text-[var(--color-ink)]">
                      Antrean Persetujuan & Aktivitas Terbaru
                    </h2>
                    <p className="text-xs text-[var(--color-ink-muted)]">
                      Setujui pengajuan peminjaman atau catat pengembalian langsung dari sini.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('transactions')}
                    className="text-xs font-semibold text-[var(--color-primary-text)] hover:underline cursor-pointer"
                  >
                    Buka semua transaksi
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[var(--color-lilac)]/40 border-b border-[var(--color-border-main)] text-xs text-[var(--color-ink)]">
                      <tr>
                        <th className="py-3 px-5 font-semibold">Anggota</th>
                        <th className="py-3 px-5 font-semibold">Koleksi Buku</th>
                        <th className="py-3 px-5 font-semibold">Tanggal</th>
                        <th className="py-3 px-5 font-semibold">Status</th>
                        <th className="py-3 px-5 font-semibold text-right">Tindakan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border-soft)] tabular-nums">
                      {transactions.slice(0, 7).map((trx) => {
                        const member = userMap.get(trx.userId);
                        const book = bookMap.get(trx.bookId);
                        const st = getTransactionLabel(trx.status);
                        return (
                          <tr key={trx.id} className="hover:bg-[var(--color-page)]">
                            <td className="py-3 px-5">
                              <p className="font-medium text-[var(--color-ink)] text-xs">
                                {member?.fullName || trx.userId}
                              </p>
                              <p className="text-[11px] font-mono text-[var(--color-ink-muted)]">
                                {member?.memberCode}
                              </p>
                            </td>
                            <td className="py-3 px-5 text-xs text-[var(--color-ink)] max-w-xs truncate">
                              {book?.title || trx.bookId}
                            </td>
                            <td className="py-3 px-5 text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
                              {formatDateId(trx.dueDate || trx.requestDate)}
                            </td>
                            <td className="py-3 px-5 text-xs whitespace-nowrap">
                              <span className={`font-semibold ${st.toneClass}`}>{st.label}</span>
                            </td>
                            <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                              {trx.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleApprove(trx.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--color-primary)] text-[var(--color-primary-ink)] text-xs font-semibold cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Setujui
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRejectingTrxId(trx.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/30 text-[var(--color-ink)] hover:text-[#8F1D1D] text-xs font-medium cursor-pointer"
                                  >
                                    Tolak
                                  </button>
                                </>
                              )}
                              {(trx.status === 'borrowed' || trx.status === 'overdue') && (
                                <button
                                  type="button"
                                  onClick={() => handleReturn(trx.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#215E38]/35 bg-[#EEF6F0] text-[#215E38] text-xs font-medium cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  Catat Kembali
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: MANAJEMEN KOLEKSI BUKU */}
          {tab === 'books' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[var(--color-ink)]">
                    Manajemen Koleksi Buku
                  </h2>
                  <p className="text-sm text-[var(--color-ink-muted)]">
                    Tambah, perbarui bibliografi, kelola stok eksemplar, dan kelompokkan berdasarkan kategori.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddBook}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-xs font-semibold text-[var(--color-primary-ink)] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Koleksi Baru
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[var(--color-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={bookSearch}
                    onChange={(e) => setBookSearch(e.target.value)}
                    placeholder="Cari judul, penulis, ISBN..."
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white pl-10 pr-4 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
                <select
                  value={bookCatFilter}
                  onChange={(e) => setBookCatFilter(e.target.value)}
                  className="rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                >
                  <option value="Semua">Semua Kategori</option>
                  {LIBRARY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-2xl border border-[var(--color-border-main)] bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[var(--color-lilac)]/40 border-b border-[var(--color-border-main)] text-xs text-[var(--color-ink)]">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Buku & ISBN</th>
                        <th className="py-3 px-4 font-semibold">Kategori / Jenis</th>
                        <th className="py-3 px-4 font-semibold">Penerbit & Tahun</th>
                        <th className="py-3 px-4 font-semibold">Eksemplar</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border-soft)] tabular-nums">
                      {filteredBooks.map((book) => (
                        <tr key={book.id} className="hover:bg-[var(--color-page)]">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <BookCover
                                book={book}
                                compact
                                className="w-10 h-14 rounded shrink-0"
                              />
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onSelectBook(book.id)}
                                  className="font-semibold text-xs text-[var(--color-ink)] hover:text-[var(--color-primary-text)] text-left line-clamp-1 cursor-pointer"
                                >
                                  {book.title}
                                </button>
                                <p className="text-xs text-[var(--color-ink-muted)] truncate">
                                  {book.author}
                                </p>
                                <p className="text-[11px] font-mono text-[var(--color-ink-muted)]">
                                  {book.isbn}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[var(--color-ink)]">
                            <p className="font-medium">{book.category}</p>
                            <p className="text-[var(--color-ink-muted)]">{book.collectionType}</p>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[var(--color-ink-muted)]">
                            <p>{book.publisher}</p>
                            <p className="font-mono">{book.publishYear}</p>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono">
                            <span className="font-semibold text-[var(--color-ink)]">
                              {book.availableCopies}
                            </span>{' '}
                            / {book.totalCopies}
                          </td>
                          <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                            <span
                              className={`font-semibold ${
                                book.status === 'Tersedia'
                                  ? 'text-[#215E38]'
                                  : book.status === 'Pemeliharaan'
                                    ? 'text-[#8C5319]'
                                    : 'text-[#A62828]'
                              }`}
                            >
                              {book.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditBook(book)}
                                aria-label={`Edit ${book.title}`}
                                className="p-2 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/25 text-[var(--color-ink)] hover:bg-[var(--color-blueberry)]/50 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {deletingBookId === book.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteBook(book.id)}
                                    className="px-2 py-1 rounded bg-[#A62828] text-white text-xs font-medium cursor-pointer"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingBookId(null)}
                                    className="px-2 py-1 rounded border border-[var(--color-border-main)] text-xs cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setDeletingBookId(book.id)}
                                  aria-label={`Hapus ${book.title}`}
                                  className="p-2 rounded-lg border border-[var(--color-border-main)] text-[var(--color-ink-muted)] hover:text-[#A62828] hover:bg-[#FDF2F2] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SIRKULASI & TRANSAKSI */}
          {tab === 'transactions' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[var(--color-ink)]">
                    Sirkulasi Peminjaman, Pengembalian & Reservasi
                  </h2>
                  <p className="text-sm text-[var(--color-ink-muted)]">
                    Persetujuan permintaan, pencatatan pengembalian, perpanjangan, dan pemantauan reservasi.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--color-lilac-soft)] border border-[var(--color-border-main)]/50 overflow-x-auto">
                {(
                  [
                    { id: 'all', label: `Semua (${transactions.length})` },
                    { id: 'pending', label: `Menunggu (${kpis.pendingRequests})` },
                    { id: 'active', label: `Dipinjam (${kpis.activeLoans})` },
                    { id: 'overdue', label: `Terlambat (${kpis.overdueLoans})` },
                    { id: 'returned', label: 'Selesai / Ditolak' },
                    { id: 'reservations', label: `Reservasi (${reservations.length})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTrxSubTab(item.id)}
                    className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      trxSubTab === item.id
                        ? 'bg-[var(--color-primary)] text-[var(--color-primary-ink)] font-semibold shadow-xs'
                        : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {trxSubTab === 'reservations' ? (
                <div className="rounded-2xl border border-[var(--color-border-main)] bg-white overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[var(--color-lilac)]/40 border-b border-[var(--color-border-main)] text-xs text-[var(--color-ink)]">
                        <tr>
                          <th className="py-3 px-5 font-semibold">Anggota</th>
                          <th className="py-3 px-5 font-semibold">Judul Buku</th>
                          <th className="py-3 px-5 font-semibold">Tanggal Reservasi</th>
                          <th className="py-3 px-5 font-semibold">Status</th>
                          <th className="py-3 px-5 font-semibold text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border-soft)] tabular-nums">
                        {reservations.map((res) => {
                          const member = userMap.get(res.userId);
                          const book = bookMap.get(res.bookId);
                          const st = getReservationLabel(res.status);
                          return (
                            <tr key={res.id}>
                              <td className="py-3.5 px-5 text-xs">
                                <p className="font-medium text-[var(--color-ink)]">
                                  {member?.fullName || res.userId}
                                </p>
                                <p className="font-mono text-[var(--color-ink-muted)]">
                                  {member?.memberCode}
                                </p>
                              </td>
                              <td className="py-3.5 px-5 text-xs text-[var(--color-ink)]">
                                {book?.title || res.bookId}
                              </td>
                              <td className="py-3.5 px-5 text-xs text-[var(--color-ink-muted)]">
                                {formatDateId(res.createdAt)}
                              </td>
                              <td className="py-3.5 px-5 text-xs">
                                <span className={`font-semibold ${st.toneClass}`}>{st.label}</span>
                              </td>
                              <td className="py-3.5 px-5 text-right">
                                {(res.status === 'waiting' || res.status === 'ready') && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await api.cancelReservation(res.id);
                                        showOk('Reservasi dibatalkan.');
                                        await onRefresh();
                                      } catch (err) {
                                        showErr(err);
                                      }
                                    }}
                                    className="text-xs font-medium text-[#8F1D1D] hover:underline cursor-pointer"
                                  >
                                    Batalkan
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-[var(--color-border-main)] bg-white overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[var(--color-lilac)]/40 border-b border-[var(--color-border-main)] text-xs text-[var(--color-ink)]">
                        <tr>
                          <th className="py-3 px-4 font-semibold">Anggota</th>
                          <th className="py-3 px-4 font-semibold">Judul Buku</th>
                          <th className="py-3 px-4 font-semibold">Tgl Pinjam</th>
                          <th className="py-3 px-4 font-semibold">Batas Kembali</th>
                          <th className="py-3 px-4 font-semibold">Tgl Kembali</th>
                          <th className="py-3 px-4 font-semibold">Status</th>
                          <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border-soft)] tabular-nums">
                        {filteredTransactions.map((trx) => {
                          const member = userMap.get(trx.userId);
                          const book = bookMap.get(trx.bookId);
                          const st = getTransactionLabel(trx.status);
                          return (
                            <tr key={trx.id} className="hover:bg-[var(--color-page)]">
                              <td className="py-3.5 px-4 text-xs">
                                <p className="font-medium text-[var(--color-ink)]">
                                  {member?.fullName || trx.userId}
                                </p>
                                <p className="font-mono text-[var(--color-ink-muted)]">
                                  {member?.memberCode}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 text-xs text-[var(--color-ink)] max-w-[240px]">
                                <p className="font-medium line-clamp-1">
                                  {book?.title || trx.bookId}
                                </p>
                                {trx.notes && (
                                  <p className="text-[11px] text-[var(--color-ink-muted)] truncate">
                                    Catatan: {trx.notes}
                                  </p>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
                                {formatDateId(trx.borrowDate || trx.requestDate)}
                              </td>
                              <td className="py-3.5 px-4 text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
                                {formatDateId(trx.dueDate)}
                              </td>
                              <td className="py-3.5 px-4 text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
                                {formatDateId(trx.returnDate)}
                              </td>
                              <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                                <span className={`font-semibold ${st.toneClass}`}>{st.label}</span>
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                                {trx.status === 'pending' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleApprove(trx.id)}
                                      className="px-2.5 py-1 rounded bg-[var(--color-primary)] text-[var(--color-primary-ink)] text-xs font-semibold cursor-pointer"
                                    >
                                      Setujui
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setRejectingTrxId(trx.id)}
                                      className="px-2.5 py-1 rounded border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/30 text-xs text-[var(--color-ink)] hover:text-[#8F1D1D] cursor-pointer"
                                    >
                                      Tolak
                                    </button>
                                  </>
                                )}
                                {(trx.status === 'borrowed' || trx.status === 'overdue') && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleReturn(trx.id)}
                                      className="px-2.5 py-1 rounded bg-[#215E38] text-white text-xs font-medium cursor-pointer"
                                    >
                                      Kembalikan
                                    </button>
                                    {trx.status === 'borrowed' &&
                                      trx.extensionCount < settings.maxExtensions && (
                                        <button
                                          type="button"
                                          onClick={() => handleExtend(trx.id)}
                                          className="px-2.5 py-1 rounded border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/30 text-xs font-medium text-[var(--color-ink)] cursor-pointer"
                                        >
                                          Perpanjang
                                        </button>
                                      )}
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: MANAJEMEN ANGGOTA */}
          {tab === 'members' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[var(--color-ink)]">
                    Manajemen Data Anggota
                  </h2>
                  <p className="text-sm text-[var(--color-ink-muted)]">
                    Kelola akun anggota, status keanggotaan, dan tinjau riwayat peminjaman masing-masing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddMember}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-xs font-semibold text-[var(--color-primary-ink)] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Anggota
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[var(--color-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Cari nama, nomor identitas anggota, email, telepon..."
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white pl-10 pr-4 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
                <select
                  value={memberStatusFilter}
                  onChange={(e) =>
                    setMemberStatusFilter(e.target.value as 'Semua' | MembershipStatus)
                  }
                  className="rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Aktif">Aktif</option>
                  <option value="Ditangguhkan">Ditangguhkan</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
              </div>

              <div className="rounded-2xl border border-[var(--color-border-main)] bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[var(--color-lilac)]/40 border-b border-[var(--color-border-main)] text-xs text-[var(--color-ink)]">
                      <tr>
                        <th className="py-3 px-4 font-semibold">No. Identitas & Nama</th>
                        <th className="py-3 px-4 font-semibold">Email & Telepon</th>
                        <th className="py-3 px-4 font-semibold">Peran</th>
                        <th className="py-3 px-4 font-semibold">Tgl Daftar</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold">Pinjaman Aktif</th>
                        <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border-soft)] tabular-nums">
                      {filteredMembers.map((m) => {
                        const activeCount = transactions.filter(
                          (t) =>
                            t.userId === m.id &&
                            (t.status === 'borrowed' || t.status === 'overdue')
                        ).length;
                        return (
                          <tr key={m.id} className="hover:bg-[var(--color-page)]">
                            <td className="py-3.5 px-4">
                              <p className="font-semibold text-xs text-[var(--color-ink)]">
                                {m.fullName}
                              </p>
                              <p className="text-[11px] font-mono text-[var(--color-primary-text)]">
                                {m.memberCode}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[var(--color-ink-muted)]">
                              <p>{m.email}</p>
                              <p className="font-mono">{m.phone}</p>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[var(--color-ink)]">
                              {m.role === 'admin' ? 'Administrator' : 'Member'}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
                              {formatDateId(m.registrationDate)}
                            </td>
                            <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                              <span
                                className={`font-semibold ${
                                  m.membershipStatus === 'Aktif'
                                    ? 'text-[#215E38]'
                                    : m.membershipStatus === 'Ditangguhkan'
                                      ? 'text-[#8C5319]'
                                      : 'text-[#A62828]'
                                }`}
                              >
                                {m.membershipStatus}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-xs font-mono">{activeCount} buku</td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                              <button
                                type="button"
                                onClick={() => setHistoryMember(m)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/25 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-blueberry)]/50 cursor-pointer"
                              >
                                <History className="w-3.5 h-3.5" />
                                Riwayat
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditMember(m)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-lilac)] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: SISTEM PELAPORAN OTOMATIS */}
          {tab === 'reports' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[var(--color-ink)]">
                    Sistem Pelaporan Otomatis
                  </h2>
                  <p className="text-sm text-[var(--color-ink-muted)]">
                    Saring laporan berdasarkan jenis dan rentang tanggal, lalu unduh dalam format PDF atau Excel (.xlsx).
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => downloadReportPdf(reportPreview)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-xs font-semibold text-[var(--color-primary-ink)] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Unduh PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadReportExcel(reportPreview)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-blueberry)] hover:bg-[var(--color-blueberry-hover)] text-xs font-semibold text-[var(--color-ink)] cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Unduh Excel (.xlsx)
                  </button>
                </div>
              </div>

              {/* Filter Panel */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 rounded-2xl border border-[var(--color-border-main)] bg-[var(--color-lilac)]/40 p-5">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                    Jenis Laporan
                  </label>
                  <select
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value as ReportType)}
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                  >
                    <option value="transactions">Transaksi Peminjaman & Pengembalian</option>
                    <option value="collections">Koleksi Buku</option>
                    <option value="members">Data Anggota</option>
                    <option value="overdue">Keterlambatan Pengembalian</option>
                    <option value="popular">Buku Paling Populer</option>
                    <option value="summary">Ringkasan Statistik Aktivitas</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                    Dari Tanggal
                  </label>
                  <input
                    type="date"
                    value={reportStart}
                    onChange={(e) => setReportStart(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3 py-2 text-sm font-mono text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                    Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    value={reportEnd}
                    onChange={(e) => setReportEnd(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3 py-2 text-sm font-mono text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1.5">
                    Kategori Koleksi
                  </label>
                  <select
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                  >
                    <option value="Semua">Semua Kategori</option>
                    {LIBRARY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Report Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                {reportPreview.summaryMetrics.map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl border border-[var(--color-border-main)] bg-[var(--color-lilac-soft)] p-4"
                  >
                    <p className="text-xs text-[var(--color-ink-muted)]">{m.label}</p>
                    <p className="mt-1 font-editorial text-2xl font-semibold text-[var(--color-primary-text)]">
                      {m.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Report Preview Table */}
              <div className="rounded-2xl border border-[var(--color-border-main)] bg-white overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--color-border-main)] bg-[var(--color-lilac)]/25">
                  <h3 className="font-editorial text-base font-semibold text-[var(--color-ink)]">
                    {reportPreview.title}
                  </h3>
                  <p className="text-xs text-[var(--color-ink-muted)]">{reportPreview.subtitle}</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--color-lilac)]/40 border-b border-[var(--color-border-main)] text-[var(--color-ink)]">
                      <tr>
                        {reportPreview.headers.map((h) => (
                          <th key={h} className="py-3 px-4 font-semibold whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border-soft)] tabular-nums">
                      {reportPreview.rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={reportPreview.headers.length}
                            className="py-8 text-center text-[var(--color-ink-muted)]"
                          >
                            Tidak ada data untuk rentang filter yang dipilih.
                          </td>
                        </tr>
                      ) : (
                        reportPreview.rows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-[var(--color-page)]">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="py-3 px-4 text-[var(--color-ink)]">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: PENGATURAN SISTEM & PROFIL */}
          {tab === 'settings' && (
            <div className="space-y-8">
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-[var(--color-ink)]">
                  Pengaturan Sistem Perpustakaan
                </h2>
                <p className="text-sm text-[var(--color-ink-muted)]">
                  Aturan peminjaman di bawah ini langsung diterapkan secara otomatis pada seluruh proses transaksi berikutnya.
                </p>
              </div>

              <form
                onSubmit={handleSaveSettings}
                className="max-w-3xl rounded-2xl border border-[var(--color-border-main)] bg-white p-6 sm:p-8 space-y-6"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                      Maksimal Buku Dipinjam per Anggota
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={settingsForm.maxBooksPerMember}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          maxBooksPerMember: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--color-border-main)] bg-[var(--color-page)] px-3.5 py-2 text-sm font-mono text-[var(--color-ink)]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                      Durasi Peminjaman Standar (Hari)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={settingsForm.loanDurationDays}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          loanDurationDays: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--color-border-main)] bg-[var(--color-page)] px-3.5 py-2 text-sm font-mono text-[var(--color-ink)]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                      Maksimal Kali Perpanjangan
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={settingsForm.maxExtensions}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          maxExtensions: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--color-border-main)] bg-[var(--color-page)] px-3.5 py-2 text-sm font-mono text-[var(--color-ink)]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                      Tambahan Hari per Perpanjangan
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={settingsForm.extensionDays}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          extensionDays: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--color-border-main)] bg-[var(--color-page)] px-3.5 py-2 text-sm font-mono text-[var(--color-ink)]"
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-4 border-t border-[var(--color-border-soft)]">
                  <label className="flex items-center justify-between gap-4 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium text-[var(--color-ink)]">
                        Aktifkan Layanan Peminjaman Online
                      </p>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        Jika dimatikan, anggota tidak dapat mengajukan peminjaman baru.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settingsForm.borrowingEnabled}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, borrowingEnabled: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[var(--color-primary)]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-4 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium text-[var(--color-ink)]">
                        Izinkan Perpanjangan Masa Pinjam
                      </p>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        Anggota dapat memperpanjang tenggat selama belum terlambat.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settingsForm.allowExtension}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, allowExtension: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[var(--color-primary)]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-4 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium text-[var(--color-ink)]">
                        Izinkan Reservasi Buku yang Sedang Dipinjam
                      </p>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        Anggota masuk daftar antrean dan mendapat notifikasi saat buku kembali.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settingsForm.allowReservation}
                      onChange={(e) =>
                        setSettingsForm((s) => ({ ...s, allowReservation: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[var(--color-primary)]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-4 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium text-[var(--color-ink)]">
                        Persetujuan Peminjaman Otomatis
                      </p>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        Pengajuan anggota langsung berstatus disetujui tanpa menunggu antrean admin.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settingsForm.autoApproveRequests}
                      onChange={(e) =>
                        setSettingsForm((s) => ({
                          ...s,
                          autoApproveRequests: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-[var(--color-primary)]"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-5 py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-60 text-sm font-semibold text-[var(--color-primary-ink)] cursor-pointer"
                >
                  {savingSettings ? 'Menyimpan...' : 'Simpan Ketentuan Sistem'}
                </button>
              </form>

              <ProfileSettingsForm user={user} onUpdated={onProfileUpdated} />
            </div>
          )}
        </main>
      </div>

      {/* MODAL: ADD / EDIT BOOK */}
      {isBookModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-ink)]/55 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[var(--color-page)] border border-[var(--color-border-main)] p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-editorial text-xl font-semibold text-[var(--color-ink)]">
                {editingBook ? 'Edit Koleksi Buku' : 'Tambah Koleksi Buku Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsBookModalOpen(false)}
                className="p-2 rounded-lg text-[var(--color-ink-muted)] hover:bg-[var(--color-lilac-soft)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBook} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Judul Buku
                  </label>
                  <input
                    type="text"
                    required
                    value={bookForm.title}
                    onChange={(e) => setBookForm((f) => ({ ...f, title: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    ISBN
                  </label>
                  <input
                    type="text"
                    required
                    value={bookForm.isbn}
                    onChange={(e) => setBookForm((f) => ({ ...f, isbn: e.target.value }))}
                    placeholder="978-602-xxxx-xx-x"
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Penulis
                  </label>
                  <input
                    type="text"
                    required
                    value={bookForm.author}
                    onChange={(e) => setBookForm((f) => ({ ...f, author: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Penerbit
                  </label>
                  <input
                    type="text"
                    required
                    value={bookForm.publisher}
                    onChange={(e) => setBookForm((f) => ({ ...f, publisher: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Tahun Terbit
                  </label>
                  <input
                    type="number"
                    min={1900}
                    max={2030}
                    required
                    value={bookForm.publishYear}
                    onChange={(e) =>
                      setBookForm((f) => ({ ...f, publishYear: Number(e.target.value) }))
                    }
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Kategori
                  </label>
                  <select
                    value={bookForm.category}
                    onChange={(e) => setBookForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3 py-2 text-sm"
                  >
                    {LIBRARY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Jenis Koleksi
                  </label>
                  <select
                    value={bookForm.collectionType}
                    onChange={(e) =>
                      setBookForm((f) => ({
                        ...f,
                        collectionType: e.target.value as CollectionType,
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3 py-2 text-sm"
                  >
                    {COLLECTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Jumlah Eksemplar
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={bookForm.totalCopies}
                    onChange={(e) =>
                      setBookForm((f) => ({ ...f, totalCopies: Number(e.target.value) }))
                    }
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Status Koleksi
                  </label>
                  <select
                    value={bookForm.status}
                    onChange={(e) =>
                      setBookForm((f) => ({ ...f, status: e.target.value as BookStatus }))
                    }
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3 py-2 text-sm"
                  >
                    <option value="Tersedia">Tersedia</option>
                    <option value="Dipinjam Semua">Dipinjam Semua</option>
                    <option value="Pemeliharaan">Pemeliharaan</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Pilihan Sampul Buku
                  </label>
                  <select
                    value={bookForm.coverUrl}
                    onChange={(e) => setBookForm((f) => ({ ...f, coverUrl: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3 py-2 text-sm"
                  >
                    {CURATED_COVERS.map((c) => (
                      <option key={c.label} value={c.url}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Deskripsi / Sinopsis
                  </label>
                  <textarea
                    rows={3}
                    value={bookForm.description}
                    onChange={(e) =>
                      setBookForm((f) => ({ ...f, description: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border-soft)]">
                <button
                  type="button"
                  onClick={() => setIsBookModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[var(--color-border-main)] bg-[var(--color-blueberry)]/30 text-xs font-medium text-[var(--color-ink)] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-xs font-semibold text-[var(--color-primary-ink)] cursor-pointer"
                >
                  {editingBook ? 'Simpan Perubahan' : 'Tambahkan Buku'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REJECT REASON */}
      {rejectingTrxId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-ink)]/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--color-page)] border border-[var(--color-border-main)] p-6 shadow-2xl space-y-4">
            <h3 className="font-editorial text-lg font-semibold text-[var(--color-ink)]">
              Tolak Permintaan Peminjaman
            </h3>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Berikan alasan penolakan agar anggota menerima notifikasi yang jelas.
            </p>
            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Contoh: Buku sedang disiapkan untuk keperluan reservasi prioritas."
              className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectingTrxId(null);
                  setRejectionReason('');
                }}
                className="px-4 py-2 rounded-lg border border-[var(--color-border-main)] text-xs font-medium cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleRejectConfirm}
                className="px-4 py-2 rounded-lg bg-[#A62828] text-white text-xs font-semibold cursor-pointer"
              >
                Konfirmasi Tolak
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT MEMBER */}
      {isMemberModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-ink)]/55 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[var(--color-page)] border border-[var(--color-border-main)] p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-editorial text-xl font-semibold text-[var(--color-ink)]">
                {editingMember ? 'Edit Data Anggota' : 'Tambah Anggota Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsMemberModalOpen(false)}
                className="p-2 rounded-lg text-[var(--color-ink-muted)] hover:bg-[var(--color-lilac-soft)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveMember} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={memberForm.fullName}
                  onChange={(e) => setMemberForm((f) => ({ ...f, fullName: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={memberForm.email}
                  onChange={(e) => setMemberForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                  Nomor Telepon
                </label>
                <input
                  type="tel"
                  required
                  value={memberForm.phone}
                  onChange={(e) => setMemberForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm"
                />
              </div>
              {!editingMember && (
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Kata Sandi Awal (opsional, default: Member123!)
                  </label>
                  <input
                    type="password"
                    value={memberForm.password}
                    onChange={(e) => setMemberForm((f) => ({ ...f, password: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3.5 py-2 text-sm"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Status Keanggotaan
                  </label>
                  <select
                    value={memberForm.membershipStatus}
                    onChange={(e) =>
                      setMemberForm((f) => ({
                        ...f,
                        membershipStatus: e.target.value as MembershipStatus,
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3 py-2 text-sm"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Ditangguhkan">Ditangguhkan</option>
                    <option value="Nonaktif">Nonaktif</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink)] mb-1">
                    Peran
                  </label>
                  <select
                    value={memberForm.role}
                    onChange={(e) =>
                      setMemberForm((f) => ({ ...f, role: e.target.value as UserRole }))
                    }
                    className="w-full rounded-lg border border-[var(--color-border-main)] bg-white px-3 py-2 text-sm"
                  >
                    <option value="member">Member</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border-soft)]">
                <button
                  type="button"
                  onClick={() => setIsMemberModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[var(--color-border-main)] text-xs font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[var(--color-primary)] text-xs font-semibold text-[var(--color-primary-ink)] cursor-pointer"
                >
                  Simpan Data Anggota
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MEMBER TRANSACTION HISTORY */}
      {historyMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-ink)]/55 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-[var(--color-page)] border border-[var(--color-border-main)] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--color-border-soft)]">
              <div>
                <h3 className="font-editorial text-xl font-semibold text-[var(--color-ink)]">
                  Riwayat Peminjaman · {historyMember.fullName}
                </h3>
                <p className="text-xs font-mono text-[var(--color-ink-muted)] mt-0.5">
                  {historyMember.memberCode} · {historyMember.email} · Status:{' '}
                  {historyMember.membershipStatus}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryMember(null)}
                className="p-2 rounded-lg text-[var(--color-ink-muted)] hover:bg-[var(--color-lilac-soft)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const memberTrx = transactions.filter((t) => t.userId === historyMember.id);
              if (memberTrx.length === 0) {
                return (
                  <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">
                    Anggota ini belum memiliki riwayat transaksi peminjaman.
                  </p>
                );
              }
              return (
                <div className="divide-y divide-[var(--color-border-soft)] tabular-nums">
                  {memberTrx.map((t) => {
                    const bk = bookMap.get(t.bookId);
                    const st = getTransactionLabel(t.status);
                    return (
                      <div key={t.id} className="py-3 flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-[var(--color-ink)]">
                            {bk?.title || t.bookId}
                          </p>
                          <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                            Pinjam: {formatDateId(t.borrowDate || t.requestDate)} · Batas:{' '}
                            {formatDateId(t.dueDate)} · Kembali: {formatDateId(t.returnDate)}
                          </p>
                        </div>
                        <span className={`text-xs font-semibold shrink-0 ${st.toneClass}`}>
                          {st.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
