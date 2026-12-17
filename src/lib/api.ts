import {
  createInitialSeedData,
  generateId,
  getInitials,
  hashPassword,
  verifyPassword,
  type LibraryDatabase,
  type StoredUser,
} from './seedData';
import type {
  AppNotification,
  Book,
  BookStatus,
  LibraryBootstrapPayload,
  LibrarySettings,
  MembershipStatus,
  Reservation,
  Review,
  Transaction,
  User,
  UserRole,
} from '../types';

const DB_STORAGE_KEY = 'path_library_db_v1';
const SESSION_USER_KEY = 'path_library_session_uid_v1';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(SESSION_USER_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(SESSION_USER_KEY, token);
    } else {
      localStorage.removeItem(SESSION_USER_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

function loadDb(): LibraryDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LibraryDatabase;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.books)) {
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh seed data if storage is unavailable or corrupted
  }
  const initial = createInitialSeedData();
  saveDb(initial);
  return initial;
}

function saveDb(db: LibraryDatabase): void {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors
  }
}

function toPublicUser(u: StoredUser): User {
  const { passwordHash: _ignored, ...rest } = u;
  return rest;
}

function getCurrentAuthUser(db: LibraryDatabase): StoredUser | null {
  const uid = getStoredToken();
  if (!uid) return null;
  return db.users.find((u) => u.id === uid) || null;
}

function requireAuthUser(db: LibraryDatabase): StoredUser {
  const user = getCurrentAuthUser(db);
  if (!user) {
    throw new Error('Silakan masuk terlebih dahulu untuk mengakses layanan ini.');
  }
  return user;
}

function requireAdminUser(db: LibraryDatabase): StoredUser {
  const user = requireAuthUser(db);
  if (user.role !== 'admin') {
    throw new Error('Akses ditolak. Fitur ini khusus administrator perpustakaan.');
  }
  return user;
}

function recalculateBookMetrics(db: LibraryDatabase, bookId: string) {
  const book = db.books.find((b) => b.id === bookId);
  if (!book) return;
  const activeCount = db.transactions.filter(
    (t) => t.bookId === bookId && (t.status === 'borrowed' || t.status === 'overdue')
  ).length;
  book.availableCopies = Math.max(0, book.totalCopies - activeCount);
  if (book.status !== 'Pemeliharaan') {
    book.status = book.availableCopies > 0 ? 'Tersedia' : 'Dipinjam Semua';
  }
  const bookReviews = db.reviews.filter((r) => r.bookId === bookId);
  book.reviewCount = bookReviews.length;
  book.averageRating =
    bookReviews.length > 0
      ? Number(
          (bookReviews.reduce((acc, r) => acc + r.rating, 0) / bookReviews.length).toFixed(1)
        )
      : 0;
}

function addNotification(
  db: LibraryDatabase,
  payload: Omit<AppNotification, 'id' | 'isRead' | 'createdAt'>
) {
  db.notifications.unshift({
    id: generateId('ntf'),
    isRead: false,
    createdAt: new Date().toISOString(),
    ...payload,
  });
}

function notifyAdmins(
  db: LibraryDatabase,
  title: string,
  message: string,
  type: AppNotification['type'],
  relatedBookId?: string
) {
  for (const admin of db.users.filter((u) => u.role === 'admin')) {
    addNotification(db, {
      userId: admin.id,
      title,
      message,
      type,
      relatedBookId,
    });
  }
}

function syncOverdueAndReminders(db: LibraryDatabase) {
  const now = Date.now();
  let dirty = false;

  for (const trx of db.transactions) {
    if (trx.status === 'borrowed' && trx.dueDate) {
      const dueMs = new Date(trx.dueDate).getTime();
      const book = db.books.find((b) => b.id === trx.bookId);
      const bookTitle = book?.title || 'Koleksi Buku';

      if (now > dueMs) {
        trx.status = 'overdue';
        dirty = true;
        const alreadyAlerted = db.notifications.some(
          (n) =>
            n.userId === trx.userId &&
            n.type === 'overdue_alert' &&
            n.relatedBookId === trx.bookId &&
            new Date(n.createdAt).getTime() > now - 24 * 60 * 60 * 1000
        );
        if (!alreadyAlerted) {
          addNotification(db, {
            userId: trx.userId,
            title: 'Keterlambatan Pengembalian',
            message: `Batas pengembalian buku "${bookTitle}" telah terlewati. Harap segera mengembalikan buku ke perpustakaan.`,
            type: 'overdue_alert',
            relatedBookId: trx.bookId,
          });
        }
      } else if (dueMs - now <= 2 * 24 * 60 * 60 * 1000) {
        const alreadyReminded = db.notifications.some(
          (n) =>
            n.userId === trx.userId &&
            n.type === 'due_reminder' &&
            n.relatedBookId === trx.bookId &&
            new Date(n.createdAt).getTime() > now - 48 * 60 * 60 * 1000
        );
        if (!alreadyReminded) {
          dirty = true;
          addNotification(db, {
            userId: trx.userId,
            title: 'Pengingat Batas Pengembalian',
            message: `Masa pinjam buku "${bookTitle}" akan berakhir dalam kurang dari 2 hari.`,
            type: 'due_reminder',
            relatedBookId: trx.bookId,
          });
        }
      }
    }
  }

  if (dirty) saveDb(db);
}

export const api = {
  bootstrap: async (): Promise<LibraryBootstrapPayload> => {
    const db = loadDb();
    syncOverdueAndReminders(db);

    const authUser = getCurrentAuthUser(db);
    const user = authUser ? toPublicUser(authUser) : null;
    const isAdmin = authUser?.role === 'admin';

    const transactions = isAdmin
      ? db.transactions
      : user
        ? db.transactions.filter((t) => t.userId === user.id)
        : [];

    const reservations = isAdmin
      ? db.reservations
      : user
        ? db.reservations.filter((r) => r.userId === user.id)
        : [];

    const wishlist = user ? db.wishlist.filter((w) => w.userId === user.id) : [];
    const notifications = user ? db.notifications.filter((n) => n.userId === user.id) : [];
    const members = isAdmin ? db.users.map(toPublicUser) : [];

    return {
      user,
      books: db.books,
      transactions,
      reservations,
      reviews: db.reviews,
      wishlist,
      notifications,
      members,
      settings: db.settings,
    };
  },

  login: async (email: string, password: string): Promise<{ token: string; user: User }> => {
    if (!email.trim() || !password) {
      throw new Error('Email dan kata sandi wajib diisi.');
    }
    const db = loadDb();
    const found = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!found || !verifyPassword(password, found.passwordHash)) {
      throw new Error('Email atau kata sandi tidak sesuai.');
    }
    if (found.membershipStatus === 'Nonaktif') {
      throw new Error('Akun Anda sedang dinonaktifkan. Hubungi pustakawan.');
    }
    return { token: found.id, user: toPublicUser(found) };
  },

  register: async (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
    favoriteCategories: string[];
  }): Promise<{ token: string; user: User }> => {
    const { fullName, email, phone, password, role, favoriteCategories } = payload;
    if (!fullName || fullName.trim().length < 3) {
      throw new Error('Nama lengkap minimal 3 karakter.');
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new Error('Format alamat email tidak valid.');
    }
    if (!phone || phone.trim().length < 8) {
      throw new Error('Nomor telepon minimal 8 digit.');
    }
    if (!password || password.length < 6) {
      throw new Error('Kata sandi minimal 6 karakter.');
    }

    const db = loadDb();
    const normalizedEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new Error('Alamat email ini sudah terdaftar.');
    }

    const assignedRole: UserRole = role === 'admin' ? 'admin' : 'member';
    const count = db.users.filter((u) => u.role === assignedRole).length + 1;
    const codePrefix = assignedRole === 'admin' ? 'ADM' : 'PL';
    const memberCode = `${codePrefix}-2026-${String(count).padStart(3, '0')}`;

    const newUser: StoredUser = {
      id: generateId('usr'),
      memberCode,
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone: phone.trim(),
      role: assignedRole,
      membershipStatus: 'Aktif',
      favoriteCategories: Array.isArray(favoriteCategories)
        ? favoriteCategories.slice(0, 5)
        : ['Arsitektur & Desain', 'Sastra & Fiksi'],
      registrationDate: new Date().toISOString(),
      avatarInitials: getInitials(fullName),
      passwordHash: hashPassword(password),
    };

    db.users.push(newUser);
    addNotification(db, {
      userId: newUser.id,
      title: 'Selamat Datang di Path Library',
      message: `Akun ${assignedRole === 'admin' ? 'Administrator' : 'Anggota'} Anda (${memberCode}) telah aktif. Jelajahi katalog koleksi kami sekarang.`,
      type: 'system',
    });
    saveDb(db);

    return { token: newUser.id, user: toPublicUser(newUser) };
  },

  updateProfile: async (payload: {
    fullName?: string;
    phone?: string;
    email?: string;
    favoriteCategories?: string[];
    newPassword?: string;
  }): Promise<{ user: User }> => {
    const db = loadDb();
    const authUser = requireAuthUser(db);
    const user = db.users.find((u) => u.id === authUser.id)!;

    if (payload.fullName !== undefined) {
      if (payload.fullName.trim().length < 3) {
        throw new Error('Nama lengkap minimal 3 karakter.');
      }
      user.fullName = payload.fullName.trim();
      user.avatarInitials = getInitials(user.fullName);
    }
    if (payload.phone !== undefined) {
      if (payload.phone.trim().length < 8) {
        throw new Error('Nomor telepon minimal 8 digit.');
      }
      user.phone = payload.phone.trim();
    }
    if (payload.email !== undefined) {
      const norm = payload.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm)) {
        throw new Error('Format email tidak valid.');
      }
      if (db.users.some((u) => u.id !== user.id && u.email.toLowerCase() === norm)) {
        throw new Error('Email sudah digunakan akun lain.');
      }
      user.email = norm;
    }
    if (Array.isArray(payload.favoriteCategories)) {
      user.favoriteCategories = payload.favoriteCategories;
    }
    if (payload.newPassword && payload.newPassword.trim().length > 0) {
      if (payload.newPassword.trim().length < 6) {
        throw new Error('Kata sandi baru minimal 6 karakter.');
      }
      user.passwordHash = hashPassword(payload.newPassword.trim());
    }

    saveDb(db);
    return { user: toPublicUser(user) };
  },

  createBook: async (payload: Partial<Book>): Promise<{ book: Book }> => {
    const db = loadDb();
    requireAdminUser(db);

    if (!payload.title || !payload.author || !payload.isbn || !payload.category) {
      throw new Error('Judul, penulis, ISBN, dan kategori wajib diisi.');
    }
    const totalCopies = Math.max(1, Number(payload.totalCopies || 1));
    const status: BookStatus = payload.status === 'Pemeliharaan' ? 'Pemeliharaan' : 'Tersedia';

    const newBook: Book = {
      id: generateId('bk'),
      title: payload.title.trim(),
      isbn: payload.isbn.trim(),
      author: payload.author.trim(),
      publisher: (payload.publisher || 'Path Press').trim(),
      publishYear: Number(payload.publishYear || new Date().getFullYear()),
      category: payload.category.trim(),
      collectionType: payload.collectionType || 'Cetak',
      description: (payload.description || '').trim(),
      coverUrl: (payload.coverUrl || '').trim(),
      coverTheme: payload.coverTheme || '#E7BEF8',
      totalCopies,
      availableCopies: totalCopies,
      status,
      borrowCount: 0,
      averageRating: 0,
      reviewCount: 0,
      createdAt: new Date().toISOString(),
    };

    db.books.unshift(newBook);
    saveDb(db);
    return { book: newBook };
  },

  updateBook: async (id: string, payload: Partial<Book>): Promise<{ book: Book }> => {
    const db = loadDb();
    requireAdminUser(db);
    const book = db.books.find((b) => b.id === id);
    if (!book) throw new Error('Buku tidak ditemukan.');

    if (payload.title !== undefined) book.title = payload.title.trim();
    if (payload.isbn !== undefined) book.isbn = payload.isbn.trim();
    if (payload.author !== undefined) book.author = payload.author.trim();
    if (payload.publisher !== undefined) book.publisher = payload.publisher.trim();
    if (payload.publishYear !== undefined) book.publishYear = Number(payload.publishYear);
    if (payload.category !== undefined) book.category = payload.category.trim();
    if (payload.collectionType !== undefined) book.collectionType = payload.collectionType;
    if (payload.description !== undefined) book.description = payload.description.trim();
    if (payload.coverUrl !== undefined) book.coverUrl = payload.coverUrl.trim();
    if (payload.coverTheme !== undefined) book.coverTheme = payload.coverTheme;
    if (payload.totalCopies !== undefined) {
      const activeLoans = db.transactions.filter(
        (t) => t.bookId === book.id && (t.status === 'borrowed' || t.status === 'overdue')
      ).length;
      book.totalCopies = Math.max(activeLoans, Number(payload.totalCopies));
    }
    if (payload.status !== undefined) {
      book.status = payload.status;
    }

    recalculateBookMetrics(db, book.id);
    saveDb(db);
    return { book };
  },

  deleteBook: async (id: string): Promise<{ success: boolean }> => {
    const db = loadDb();
    requireAdminUser(db);
    const idx = db.books.findIndex((b) => b.id === id);
    if (idx === -1) throw new Error('Buku tidak ditemukan.');

    const hasActiveLoans = db.transactions.some(
      (t) =>
        t.bookId === id &&
        (t.status === 'borrowed' || t.status === 'overdue' || t.status === 'pending')
    );
    if (hasActiveLoans) {
      throw new Error(
        'Buku tidak dapat dihapus karena masih memiliki peminjaman aktif atau tertunda.'
      );
    }

    db.books.splice(idx, 1);
    db.wishlist = db.wishlist.filter((w) => w.bookId !== id);
    db.reservations = db.reservations.filter((r) => r.bookId !== id);
    saveDb(db);
    return { success: true };
  },

  requestBorrow: async (bookId: string, notes?: string): Promise<{ transaction: Transaction }> => {
    const db = loadDb();
    const user = requireAuthUser(db);

    if (!db.settings.borrowingEnabled) {
      throw new Error('Layanan peminjaman buku sedang dinonaktifkan oleh administrator.');
    }
    if (user.membershipStatus !== 'Aktif') {
      throw new Error(
        `Status keanggotaan Anda (${user.membershipStatus}) tidak dapat mengajukan peminjaman.`
      );
    }

    const book = db.books.find((b) => b.id === bookId);
    if (!book) throw new Error('Buku tidak ditemukan.');
    if (book.status === 'Pemeliharaan') {
      throw new Error('Buku sedang dalam pemeliharaan dan tidak dapat dipinjam.');
    }
    if (book.availableCopies <= 0) {
      throw new Error(
        'Seluruh eksemplar sedang dipinjam. Silakan lakukan reservasi untuk masuk antrean.'
      );
    }

    const activeUserLoans = db.transactions.filter(
      (t) =>
        t.userId === user.id &&
        (t.status === 'pending' || t.status === 'borrowed' || t.status === 'overdue')
    );
    if (activeUserLoans.some((t) => t.bookId === book.id)) {
      throw new Error('Anda sudah memiliki transaksi aktif atau tertunda untuk buku ini.');
    }
    if (activeUserLoans.length >= db.settings.maxBooksPerMember) {
      throw new Error(
        `Batas maksimal peminjaman (${db.settings.maxBooksPerMember} buku) telah tercapai.`
      );
    }

    const now = new Date();
    const autoApprove = db.settings.autoApproveRequests;
    const dueDate = new Date(now.getTime() + db.settings.loanDurationDays * 24 * 60 * 60 * 1000);

    const trx: Transaction = {
      id: generateId('trx'),
      bookId: book.id,
      userId: user.id,
      status: autoApprove ? 'borrowed' : 'pending',
      requestDate: now.toISOString(),
      borrowDate: autoApprove ? now.toISOString() : null,
      dueDate: autoApprove ? dueDate.toISOString() : null,
      returnDate: null,
      extensionCount: 0,
      notes: notes?.trim(),
    };

    db.transactions.unshift(trx);

    const userRes = db.reservations.find(
      (r) =>
        r.bookId === book.id &&
        r.userId === user.id &&
        (r.status === 'ready' || r.status === 'waiting')
    );
    if (userRes) {
      userRes.status = 'fulfilled';
    }

    if (autoApprove) {
      book.borrowCount += 1;
      recalculateBookMetrics(db, book.id);
      addNotification(db, {
        userId: user.id,
        title: 'Peminjaman Disetujui Otomatis',
        message: `Peminjaman buku "${book.title}" aktif. Batas pengembalian: ${dueDate.toLocaleDateString('id-ID')}.`,
        type: 'borrow_approved',
        relatedBookId: book.id,
      });
    } else {
      addNotification(db, {
        userId: user.id,
        title: 'Pengajuan Peminjaman Diterima',
        message: `Permintaan peminjaman buku "${book.title}" menunggu persetujuan administrator.`,
        type: 'borrow_request',
        relatedBookId: book.id,
      });
      notifyAdmins(
        db,
        'Permintaan Peminjaman Baru',
        `${user.fullName} (${user.memberCode}) mengajukan peminjaman "${book.title}".`,
        'borrow_request',
        book.id
      );
    }

    saveDb(db);
    return { transaction: trx };
  },

  approveTransaction: async (id: string): Promise<{ transaction: Transaction }> => {
    const db = loadDb();
    requireAdminUser(db);
    const trx = db.transactions.find((t) => t.id === id);
    if (!trx) throw new Error('Transaksi tidak ditemukan.');
    if (trx.status !== 'pending') {
      throw new Error('Hanya transaksi berstatus menunggu yang dapat disetujui.');
    }
    const book = db.books.find((b) => b.id === trx.bookId);
    if (!book || book.availableCopies <= 0) {
      throw new Error('Stok eksemplar buku tidak mencukupi untuk disetujui.');
    }

    const now = new Date();
    const dueDate = new Date(now.getTime() + db.settings.loanDurationDays * 24 * 60 * 60 * 1000);
    trx.status = 'borrowed';
    trx.borrowDate = now.toISOString();
    trx.dueDate = dueDate.toISOString();
    book.borrowCount += 1;
    recalculateBookMetrics(db, book.id);

    addNotification(db, {
      userId: trx.userId,
      title: 'Peminjaman Disetujui',
      message: `Permintaan Anda untuk "${book.title}" telah disetujui. Harap kembalikan sebelum ${dueDate.toLocaleDateString('id-ID')}.`,
      type: 'borrow_approved',
      relatedBookId: book.id,
    });

    saveDb(db);
    return { transaction: trx };
  },

  rejectTransaction: async (id: string, reason: string): Promise<{ transaction: Transaction }> => {
    const db = loadDb();
    requireAdminUser(db);
    const trx = db.transactions.find((t) => t.id === id);
    if (!trx) throw new Error('Transaksi tidak ditemukan.');
    if (trx.status !== 'pending') {
      throw new Error('Hanya permintaan tertunda yang dapat ditolak.');
    }

    trx.status = 'rejected';
    trx.rejectionReason = reason?.trim() || 'Permintaan tidak dapat dipenuhi saat ini.';
    const book = db.books.find((b) => b.id === trx.bookId);

    addNotification(db, {
      userId: trx.userId,
      title: 'Permintaan Peminjaman Ditolak',
      message: `Pengajuan untuk "${book?.title || 'buku'}" ditolak. Alasan: ${trx.rejectionReason}`,
      type: 'borrow_rejected',
      relatedBookId: trx.bookId,
    });

    saveDb(db);
    return { transaction: trx };
  },

  returnTransaction: async (id: string): Promise<{ transaction: Transaction }> => {
    const db = loadDb();
    requireAdminUser(db);
    const trx = db.transactions.find((t) => t.id === id);
    if (!trx) throw new Error('Transaksi tidak ditemukan.');
    if (trx.status !== 'borrowed' && trx.status !== 'overdue') {
      throw new Error('Transaksi ini tidak berada dalam status dipinjam.');
    }

    trx.status = 'returned';
    trx.returnDate = new Date().toISOString();

    const book = db.books.find((b) => b.id === trx.bookId);
    if (book) {
      recalculateBookMetrics(db, book.id);
      addNotification(db, {
        userId: trx.userId,
        title: 'Pengembalian Tercatat',
        message: `Terima kasih telah mengembalikan "${book.title}". Anda kini dapat memberikan ulasan pada halaman detail buku.`,
        type: 'return_confirmed',
        relatedBookId: book.id,
      });

      const nextWaiting = db.reservations.find(
        (r) => r.bookId === book.id && r.status === 'waiting'
      );
      if (nextWaiting && book.availableCopies > 0) {
        nextWaiting.status = 'ready';
        nextWaiting.notifiedAt = new Date().toISOString();
        addNotification(db, {
          userId: nextWaiting.userId,
          title: 'Buku Reservasi Tersedia',
          message: `Buku "${book.title}" yang Anda reservasi kini tersedia! Segera ajukan peminjaman melalui katalog.`,
          type: 'reservation_update',
          relatedBookId: book.id,
        });
      }
    }

    saveDb(db);
    return { transaction: trx };
  },

  extendTransaction: async (id: string): Promise<{ transaction: Transaction }> => {
    const db = loadDb();
    const user = requireAuthUser(db);
    const trx = db.transactions.find((t) => t.id === id);
    if (!trx) throw new Error('Transaksi tidak ditemukan.');
    if (user.role !== 'admin' && trx.userId !== user.id) {
      throw new Error('Tidak memiliki izin memperpanjang transaksi ini.');
    }
    if (!db.settings.allowExtension) {
      throw new Error('Fitur perpanjangan masa pinjam sedang dinonaktifkan.');
    }
    if (trx.status !== 'borrowed') {
      throw new Error(
        'Hanya buku berstatus sedang dipinjam (belum terlambat) yang dapat diperpanjang.'
      );
    }
    if (trx.extensionCount >= db.settings.maxExtensions) {
      throw new Error(
        `Batas maksimal perpanjangan (${db.settings.maxExtensions}x) telah tercapai.`
      );
    }

    const currentDue = trx.dueDate ? new Date(trx.dueDate) : new Date();
    const nextDue = new Date(
      currentDue.getTime() + db.settings.extensionDays * 24 * 60 * 60 * 1000
    );
    trx.dueDate = nextDue.toISOString();
    trx.extensionCount += 1;

    const book = db.books.find((b) => b.id === trx.bookId);
    addNotification(db, {
      userId: trx.userId,
      title: 'Perpanjangan Masa Pinjam Berhasil',
      message: `Masa pinjam "${book?.title || 'buku'}" diperpanjang ${db.settings.extensionDays} hari hingga ${nextDue.toLocaleDateString('id-ID')}.`,
      type: 'extension_approved',
      relatedBookId: trx.bookId,
    });

    saveDb(db);
    return { transaction: trx };
  },

  createReservation: async (bookId: string): Promise<{ reservation: Reservation }> => {
    const db = loadDb();
    const user = requireAuthUser(db);
    if (!db.settings.allowReservation) {
      throw new Error('Layanan reservasi sedang dinonaktifkan.');
    }
    const book = db.books.find((b) => b.id === bookId);
    if (!book) throw new Error('Buku tidak ditemukan.');

    const existingRes = db.reservations.find(
      (r) =>
        r.bookId === bookId &&
        r.userId === user.id &&
        (r.status === 'waiting' || r.status === 'ready')
    );
    if (existingRes) {
      throw new Error('Anda sudah memiliki reservasi aktif untuk buku ini.');
    }

    const newRes: Reservation = {
      id: generateId('res'),
      bookId: book.id,
      userId: user.id,
      status: book.availableCopies > 0 ? 'ready' : 'waiting',
      createdAt: new Date().toISOString(),
      notifiedAt: book.availableCopies > 0 ? new Date().toISOString() : null,
    };
    db.reservations.unshift(newRes);

    addNotification(db, {
      userId: user.id,
      title: 'Reservasi Buku Tercatat',
      message: `Reservasi untuk "${book.title}" telah dibuat (${newRes.status === 'ready' ? 'Tersedia untuk dipinjam' : 'Dalam antrean'}).`,
      type: 'reservation_update',
      relatedBookId: book.id,
    });
    notifyAdmins(
      db,
      'Reservasi Buku Baru',
      `${user.fullName} melakukan reservasi untuk "${book.title}".`,
      'reservation_update',
      book.id
    );

    saveDb(db);
    return { reservation: newRes };
  },

  cancelReservation: async (id: string): Promise<{ reservation: Reservation }> => {
    const db = loadDb();
    const user = requireAuthUser(db);
    const reservation = db.reservations.find((r) => r.id === id);
    if (!reservation) throw new Error('Reservasi tidak ditemukan.');
    if (user.role !== 'admin' && reservation.userId !== user.id) {
      throw new Error('Tidak berhak membatalkan reservasi ini.');
    }
    reservation.status = 'cancelled';
    saveDb(db);
    return { reservation };
  },

  toggleWishlist: async (bookId: string): Promise<{ saved: boolean }> => {
    const db = loadDb();
    const user = requireAuthUser(db);
    const existingIdx = db.wishlist.findIndex(
      (w) => w.userId === user.id && w.bookId === bookId
    );
    if (existingIdx >= 0) {
      db.wishlist.splice(existingIdx, 1);
      saveDb(db);
      return { saved: false };
    }
    db.wishlist.unshift({
      id: generateId('wsh'),
      userId: user.id,
      bookId,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return { saved: true };
  },

  submitReview: async (
    bookId: string,
    rating: number,
    comment: string
  ): Promise<{ book: Book; reviews: Review[] }> => {
    const db = loadDb();
    const user = requireAuthUser(db);
    if (!rating || rating < 1 || rating > 5) {
      throw new Error('Rating antara 1 sampai 5 wajib diisi.');
    }
    if (!comment || comment.trim().length < 5) {
      throw new Error('Ulasan minimal 5 karakter.');
    }
    const book = db.books.find((b) => b.id === bookId);
    if (!book) throw new Error('Buku tidak ditemukan.');

    const existingReview = db.reviews.find(
      (r) => r.bookId === bookId && r.userId === user.id
    );
    if (existingReview) {
      existingReview.rating = Math.round(rating);
      existingReview.comment = comment.trim();
      existingReview.createdAt = new Date().toISOString();
    } else {
      db.reviews.unshift({
        id: generateId('rev'),
        bookId,
        userId: user.id,
        userName: user.fullName,
        rating: Math.round(rating),
        comment: comment.trim(),
        createdAt: new Date().toISOString(),
      });
    }

    recalculateBookMetrics(db, bookId);
    saveDb(db);
    return { book, reviews: db.reviews.filter((r) => r.bookId === bookId) };
  },

  markNotificationsRead: async (notificationId?: string): Promise<{ success: boolean }> => {
    const db = loadDb();
    const user = requireAuthUser(db);
    for (const n of db.notifications) {
      if (n.userId === user.id && (!notificationId || n.id === notificationId)) {
        n.isRead = true;
      }
    }
    saveDb(db);
    return { success: true };
  },

  createMember: async (payload: {
    fullName: string;
    email: string;
    phone: string;
    password?: string;
    membershipStatus: MembershipStatus;
    role: UserRole;
  }): Promise<{ member: User }> => {
    const db = loadDb();
    requireAdminUser(db);
    if (!payload.fullName || !payload.email || !payload.phone) {
      throw new Error('Nama lengkap, email, dan nomor telepon wajib diisi.');
    }
    const norm = payload.email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === norm)) {
      throw new Error('Email sudah terdaftar.');
    }

    const assignedRole: UserRole = payload.role === 'admin' ? 'admin' : 'member';
    const count = db.users.filter((u) => u.role === assignedRole).length + 1;
    const memberCode = `${assignedRole === 'admin' ? 'ADM' : 'PL'}-2026-${String(count).padStart(3, '0')}`;

    const created: StoredUser = {
      id: generateId('usr'),
      memberCode,
      fullName: payload.fullName.trim(),
      email: norm,
      phone: payload.phone.trim(),
      role: assignedRole,
      membershipStatus: payload.membershipStatus || 'Aktif',
      favoriteCategories: ['Arsitektur & Desain'],
      registrationDate: new Date().toISOString(),
      avatarInitials: getInitials(payload.fullName),
      passwordHash: hashPassword(payload.password || 'Member123!'),
    };

    db.users.push(created);
    saveDb(db);
    return { member: toPublicUser(created) };
  },

  updateMember: async (
    id: string,
    payload: {
      fullName?: string;
      email?: string;
      phone?: string;
      membershipStatus?: MembershipStatus;
      role?: UserRole;
    }
  ): Promise<{ member: User }> => {
    const db = loadDb();
    const admin = requireAdminUser(db);
    const member = db.users.find((u) => u.id === id);
    if (!member) throw new Error('Anggota tidak ditemukan.');

    if (payload.fullName !== undefined) {
      member.fullName = payload.fullName.trim();
      member.avatarInitials = getInitials(member.fullName);
    }
    if (payload.email !== undefined) {
      const norm = payload.email.trim().toLowerCase();
      if (db.users.some((u) => u.id !== member.id && u.email.toLowerCase() === norm)) {
        throw new Error('Email sudah dipakai anggota lain.');
      }
      member.email = norm;
    }
    if (payload.phone !== undefined) member.phone = payload.phone.trim();
    if (payload.membershipStatus !== undefined) member.membershipStatus = payload.membershipStatus;
    if (payload.role !== undefined && member.id !== admin.id) member.role = payload.role;

    saveDb(db);
    return { member: toPublicUser(member) };
  },

  updateSettings: async (payload: Partial<LibrarySettings>): Promise<{ settings: LibrarySettings }> => {
    const db = loadDb();
    requireAdminUser(db);
    db.settings = {
      ...db.settings,
      ...payload,
      maxBooksPerMember: Math.max(
        1,
        Number(payload.maxBooksPerMember ?? db.settings.maxBooksPerMember)
      ),
      loanDurationDays: Math.max(
        1,
        Number(payload.loanDurationDays ?? db.settings.loanDurationDays)
      ),
      maxExtensions: Math.max(0, Number(payload.maxExtensions ?? db.settings.maxExtensions)),
      extensionDays: Math.max(1, Number(payload.extensionDays ?? db.settings.extensionDays)),
    };
    saveDb(db);
    return { settings: db.settings };
  },
};
