import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import {
  generateId,
  getInitials,
  hashPassword,
  loadDb,
  saveDb,
  toPublicUser,
  verifyPassword,
  type LibraryDatabase,
  type StoredUser,
} from './server/db.ts';
import type {
  AppNotification,
  Book,
  BookStatus,
  LibrarySettings,
  MembershipStatus,
  Transaction,
  UserRole,
} from './src/types.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const TOKEN_SECRET =
  process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update(`path-library-${process.cwd()}`).digest('hex');

app.use(express.json({ limit: '2mb' }));

interface AuthRequest extends Request {
  authUser?: StoredUser;
}

function signToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, iat: Date.now(), exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

function attachUser(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const uid = verifyToken(token);
    if (uid) {
      const db = loadDb();
      const found = db.users.find((u) => u.id === uid);
      if (found) req.authUser = found;
    }
  }
  next();
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk mengakses layanan ini.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    res.status(401).json({ error: 'Autentikasi diperlukan.' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus administrator perpustakaan.' });
    return;
  }
  next();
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
          db.notifications.unshift({
            id: generateId('ntf'),
            userId: trx.userId,
            title: 'Keterlambatan Pengembalian',
            message: `Batas pengembalian buku "${bookTitle}" telah terlewati. Harap segera mengembalikan buku ke perpustakaan.`,
            type: 'overdue_alert',
            isRead: false,
            relatedBookId: trx.bookId,
            createdAt: new Date().toISOString(),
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
          db.notifications.unshift({
            id: generateId('ntf'),
            userId: trx.userId,
            title: 'Pengingat Batas Pengembalian',
            message: `Masa pinjam buku "${bookTitle}" akan berakhir dalam kurang dari 2 hari.`,
            type: 'due_reminder',
            isRead: false,
            relatedBookId: trx.bookId,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }
  }

  if (dirty) saveDb(db);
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

app.use('/api', attachUser);

// Bootstrap entire state scoped to current role
app.get('/api/bootstrap', (req: AuthRequest, res: Response) => {
  const db = loadDb();
  syncOverdueAndReminders(db);

  const user = req.authUser ? toPublicUser(req.authUser) : null;
  const isAdmin = req.authUser?.role === 'admin';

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

  res.json({
    user,
    books: db.books,
    transactions,
    reservations,
    reviews: db.reviews,
    wishlist,
    notifications,
    members,
    settings: db.settings,
  });
});

// Authentication: Login
app.post('/api/auth/login', (req: Request, res: Response) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
    return;
  }
  const db = loadDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
    return;
  }
  if (user.membershipStatus === 'Nonaktif') {
    res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi pustakawan.' });
    return;
  }
  const token = signToken(user.id);
  res.json({ token, user: toPublicUser(user) });
});

// Authentication: Register
app.post('/api/auth/register', (req: Request, res: Response) => {
  const { fullName, email, phone, password, role, favoriteCategories } = req.body as {
    fullName?: string;
    email?: string;
    phone?: string;
    password?: string;
    role?: UserRole;
    favoriteCategories?: string[];
  };

  if (!fullName || fullName.trim().length < 3) {
    res.status(400).json({ error: 'Nama lengkap minimal 3 karakter.' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Format alamat email tidak valid.' });
    return;
  }
  if (!phone || phone.trim().length < 8) {
    res.status(400).json({ error: 'Nomor telepon minimal 8 digit.' });
    return;
  }
  if (!password || password.length < 6) {
    res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
    return;
  }

  const db = loadDb();
  const normalizedEmail = email.trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    res.status(409).json({ error: 'Alamat email ini sudah terdaftar.' });
    return;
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

  const token = signToken(newUser.id);
  res.status(201).json({ token, user: toPublicUser(newUser) });
});

// Profile Update
app.put('/api/profile', requireAuth, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.authUser!.id);
  if (!user) {
    res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    return;
  }
  const { fullName, phone, email, favoriteCategories, newPassword } = req.body as {
    fullName?: string;
    phone?: string;
    email?: string;
    favoriteCategories?: string[];
    newPassword?: string;
  };

  if (fullName !== undefined) {
    if (fullName.trim().length < 3) {
      res.status(400).json({ error: 'Nama lengkap minimal 3 karakter.' });
      return;
    }
    user.fullName = fullName.trim();
    user.avatarInitials = getInitials(user.fullName);
  }
  if (phone !== undefined) {
    if (phone.trim().length < 8) {
      res.status(400).json({ error: 'Nomor telepon minimal 8 digit.' });
      return;
    }
    user.phone = phone.trim();
  }
  if (email !== undefined) {
    const norm = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (db.users.some((u) => u.id !== user.id && u.email.toLowerCase() === norm)) {
      res.status(409).json({ error: 'Email sudah digunakan akun lain.' });
      return;
    }
    user.email = norm;
  }
  if (Array.isArray(favoriteCategories)) {
    user.favoriteCategories = favoriteCategories;
  }
  if (newPassword && newPassword.trim().length > 0) {
    if (newPassword.trim().length < 6) {
      res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    user.passwordHash = hashPassword(newPassword.trim());
  }

  saveDb(db);
  res.json({ user: toPublicUser(user) });
});

// Admin: Books CRUD
app.post('/api/books', requireAdmin, (req: AuthRequest, res: Response) => {
  const body = req.body as Partial<Book>;
  if (!body.title || !body.author || !body.isbn || !body.category) {
    res.status(400).json({ error: 'Judul, penulis, ISBN, dan kategori wajib diisi.' });
    return;
  }
  const totalCopies = Math.max(1, Number(body.totalCopies || 1));
  const db = loadDb();
  const status: BookStatus = body.status === 'Pemeliharaan' ? 'Pemeliharaan' : 'Tersedia';
  const newBook: Book = {
    id: generateId('bk'),
    title: body.title.trim(),
    isbn: body.isbn.trim(),
    author: body.author.trim(),
    publisher: (body.publisher || 'Path Press').trim(),
    publishYear: Number(body.publishYear || new Date().getFullYear()),
    category: body.category.trim(),
    collectionType: body.collectionType || 'Cetak',
    description: (body.description || '').trim(),
    coverUrl: (body.coverUrl || '').trim(),
    coverTheme: body.coverTheme || '#713F36',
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
  res.status(201).json({ book: newBook });
});

app.put('/api/books/:id', requireAdmin, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const book = db.books.find((b) => b.id === req.params.id);
  if (!book) {
    res.status(404).json({ error: 'Buku tidak ditemukan.' });
    return;
  }
  const body = req.body as Partial<Book>;
  if (body.title !== undefined) book.title = body.title.trim();
  if (body.isbn !== undefined) book.isbn = body.isbn.trim();
  if (body.author !== undefined) book.author = body.author.trim();
  if (body.publisher !== undefined) book.publisher = body.publisher.trim();
  if (body.publishYear !== undefined) book.publishYear = Number(body.publishYear);
  if (body.category !== undefined) book.category = body.category.trim();
  if (body.collectionType !== undefined) book.collectionType = body.collectionType;
  if (body.description !== undefined) book.description = body.description.trim();
  if (body.coverUrl !== undefined) book.coverUrl = body.coverUrl.trim();
  if (body.coverTheme !== undefined) book.coverTheme = body.coverTheme;
  if (body.totalCopies !== undefined) {
    const activeLoans = db.transactions.filter(
      (t) => t.bookId === book.id && (t.status === 'borrowed' || t.status === 'overdue')
    ).length;
    book.totalCopies = Math.max(activeLoans, Number(body.totalCopies));
  }
  if (body.status !== undefined) {
    book.status = body.status;
  }
  recalculateBookMetrics(db, book.id);
  saveDb(db);
  res.json({ book });
});

app.delete('/api/books/:id', requireAdmin, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const idx = db.books.findIndex((b) => b.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Buku tidak ditemukan.' });
    return;
  }
  const hasActiveLoans = db.transactions.some(
    (t) =>
      t.bookId === req.params.id &&
      (t.status === 'borrowed' || t.status === 'overdue' || t.status === 'pending')
  );
  if (hasActiveLoans) {
    res.status(400).json({
      error: 'Buku tidak dapat dihapus karena masih memiliki peminjaman aktif atau tertunda.',
    });
    return;
  }
  db.books.splice(idx, 1);
  db.wishlist = db.wishlist.filter((w) => w.bookId !== req.params.id);
  db.reservations = db.reservations.filter((r) => r.bookId !== req.params.id);
  saveDb(db);
  res.json({ success: true });
});

// Member: Borrow request
app.post('/api/transactions/request', requireAuth, (req: AuthRequest, res: Response) => {
  const { bookId, notes } = req.body as { bookId?: string; notes?: string };
  if (!bookId) {
    res.status(400).json({ error: 'ID buku wajib disertakan.' });
    return;
  }

  const db = loadDb();
  const user = db.users.find((u) => u.id === req.authUser!.id)!;
  if (!db.settings.borrowingEnabled) {
    res.status(400).json({ error: 'Layanan peminjaman buku sedang dinonaktifkan oleh administrator.' });
    return;
  }
  if (user.membershipStatus !== 'Aktif') {
    res.status(403).json({
      error: `Status keanggotaan Anda (${user.membershipStatus}) tidak dapat mengajukan peminjaman.`,
    });
    return;
  }

  const book = db.books.find((b) => b.id === bookId);
  if (!book) {
    res.status(404).json({ error: 'Buku tidak ditemukan.' });
    return;
  }
  if (book.status === 'Pemeliharaan') {
    res.status(400).json({ error: 'Buku sedang dalam pemeliharaan dan tidak dapat dipinjam.' });
    return;
  }
  if (book.availableCopies <= 0) {
    res.status(400).json({
      error: 'Seluruh eksemplar sedang dipinjam. Silakan lakukan reservasi untuk masuk antrean.',
    });
    return;
  }

  const activeUserLoans = db.transactions.filter(
    (t) =>
      t.userId === user.id &&
      (t.status === 'pending' || t.status === 'borrowed' || t.status === 'overdue')
  );
  if (activeUserLoans.some((t) => t.bookId === book.id)) {
    res.status(400).json({ error: 'Anda sudah memiliki transaksi aktif atau tertunda untuk buku ini.' });
    return;
  }
  if (activeUserLoans.length >= db.settings.maxBooksPerMember) {
    res.status(400).json({
      error: `Batas maksimal peminjaman (${db.settings.maxBooksPerMember} buku) telah tercapai.`,
    });
    return;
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

  // Fulfill any waiting/ready reservation for this user
  const userRes = db.reservations.find(
    (r) => r.bookId === book.id && r.userId === user.id && (r.status === 'ready' || r.status === 'waiting')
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
  res.status(201).json({ transaction: trx });
});

// Admin: Approve borrow request
app.post('/api/transactions/:id/approve', requireAdmin, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const trx = db.transactions.find((t) => t.id === req.params.id);
  if (!trx) {
    res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
    return;
  }
  if (trx.status !== 'pending') {
    res.status(400).json({ error: 'Hanya transaksi berstatus menunggu yang dapat disetujui.' });
    return;
  }
  const book = db.books.find((b) => b.id === trx.bookId);
  if (!book || book.availableCopies <= 0) {
    res.status(400).json({ error: 'Stok eksemplar buku tidak mencukupi untuk disetujui.' });
    return;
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
  res.json({ transaction: trx });
});

// Admin: Reject borrow request
app.post('/api/transactions/:id/reject', requireAdmin, (req: AuthRequest, res: Response) => {
  const { reason } = req.body as { reason?: string };
  const db = loadDb();
  const trx = db.transactions.find((t) => t.id === req.params.id);
  if (!trx) {
    res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
    return;
  }
  if (trx.status !== 'pending') {
    res.status(400).json({ error: 'Hanya permintaan tertunda yang dapat ditolak.' });
    return;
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
  res.json({ transaction: trx });
});

// Admin: Record book return
app.post('/api/transactions/:id/return', requireAdmin, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const trx = db.transactions.find((t) => t.id === req.params.id);
  if (!trx) {
    res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
    return;
  }
  if (trx.status !== 'borrowed' && trx.status !== 'overdue') {
    res.status(400).json({ error: 'Transaksi ini tidak berada dalam status dipinjam.' });
    return;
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

    // Notify next waiting reservation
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
  res.json({ transaction: trx });
});

// Member or Admin: Extend loan due date
app.post('/api/transactions/:id/extend', requireAuth, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const trx = db.transactions.find((t) => t.id === req.params.id);
  if (!trx) {
    res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
    return;
  }
  if (req.authUser!.role !== 'admin' && trx.userId !== req.authUser!.id) {
    res.status(403).json({ error: 'Tidak memiliki izin memperpanjang transaksi ini.' });
    return;
  }
  if (!db.settings.allowExtension) {
    res.status(400).json({ error: 'Fitur perpanjangan masa pinjam sedang dinonaktifkan.' });
    return;
  }
  if (trx.status !== 'borrowed') {
    res.status(400).json({
      error: 'Hanya buku berstatus sedang dipinjam (belum terlambat) yang dapat diperpanjang.',
    });
    return;
  }
  if (trx.extensionCount >= db.settings.maxExtensions) {
    res.status(400).json({
      error: `Batas maksimal perpanjangan (${db.settings.maxExtensions}x) telah tercapai.`,
    });
    return;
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
  res.json({ transaction: trx });
});

// Reservations
app.post('/api/reservations', requireAuth, (req: AuthRequest, res: Response) => {
  const { bookId } = req.body as { bookId?: string };
  if (!bookId) {
    res.status(400).json({ error: 'ID buku wajib diisi.' });
    return;
  }
  const db = loadDb();
  if (!db.settings.allowReservation) {
    res.status(400).json({ error: 'Layanan reservasi sedang dinonaktifkan.' });
    return;
  }
  const book = db.books.find((b) => b.id === bookId);
  if (!book) {
    res.status(404).json({ error: 'Buku tidak ditemukan.' });
    return;
  }
  const existingRes = db.reservations.find(
    (r) =>
      r.bookId === bookId &&
      r.userId === req.authUser!.id &&
      (r.status === 'waiting' || r.status === 'ready')
  );
  if (existingRes) {
    res.status(400).json({ error: 'Anda sudah memiliki reservasi aktif untuk buku ini.' });
    return;
  }
  const newRes = {
    id: generateId('res'),
    bookId: book.id,
    userId: req.authUser!.id,
    status: (book.availableCopies > 0 ? 'ready' : 'waiting') as 'ready' | 'waiting',
    createdAt: new Date().toISOString(),
    notifiedAt: book.availableCopies > 0 ? new Date().toISOString() : null,
  };
  db.reservations.unshift(newRes);

  addNotification(db, {
    userId: req.authUser!.id,
    title: 'Reservasi Buku Tercatat',
    message: `Reservasi untuk "${book.title}" telah dibuat (${newRes.status === 'ready' ? 'Tersedia untuk dipinjam' : 'Dalam antrean'}).`,
    type: 'reservation_update',
    relatedBookId: book.id,
  });
  notifyAdmins(
    db,
    'Reservasi Buku Baru',
    `${req.authUser!.fullName} melakukan reservasi untuk "${book.title}".`,
    'reservation_update',
    book.id
  );

  saveDb(db);
  res.status(201).json({ reservation: newRes });
});

app.post('/api/reservations/:id/cancel', requireAuth, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const reservation = db.reservations.find((r) => r.id === req.params.id);
  if (!reservation) {
    res.status(404).json({ error: 'Reservasi tidak ditemukan.' });
    return;
  }
  if (req.authUser!.role !== 'admin' && reservation.userId !== req.authUser!.id) {
    res.status(403).json({ error: 'Tidak berhak membatalkan reservasi ini.' });
    return;
  }
  reservation.status = 'cancelled';
  saveDb(db);
  res.json({ reservation });
});

// Wishlist toggle
app.post('/api/wishlist/toggle', requireAuth, (req: AuthRequest, res: Response) => {
  const { bookId } = req.body as { bookId?: string };
  if (!bookId) {
    res.status(400).json({ error: 'ID buku wajib diisi.' });
    return;
  }
  const db = loadDb();
  const existingIdx = db.wishlist.findIndex(
    (w) => w.userId === req.authUser!.id && w.bookId === bookId
  );
  if (existingIdx >= 0) {
    db.wishlist.splice(existingIdx, 1);
    saveDb(db);
    res.json({ saved: false });
    return;
  }
  const item = {
    id: generateId('wsh'),
    userId: req.authUser!.id,
    bookId,
    createdAt: new Date().toISOString(),
  };
  db.wishlist.unshift(item);
  saveDb(db);
  res.json({ saved: true, item });
});

// Reviews
app.post('/api/reviews', requireAuth, (req: AuthRequest, res: Response) => {
  const { bookId, rating, comment } = req.body as {
    bookId?: string;
    rating?: number;
    comment?: string;
  };
  if (!bookId || !rating || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Rating antara 1 sampai 5 wajib diisi.' });
    return;
  }
  if (!comment || comment.trim().length < 5) {
    res.status(400).json({ error: 'Ulasan minimal 5 karakter.' });
    return;
  }
  const db = loadDb();
  const book = db.books.find((b) => b.id === bookId);
  if (!book) {
    res.status(404).json({ error: 'Buku tidak ditemukan.' });
    return;
  }

  const existingReview = db.reviews.find(
    (r) => r.bookId === bookId && r.userId === req.authUser!.id
  );
  if (existingReview) {
    existingReview.rating = Math.round(rating);
    existingReview.comment = comment.trim();
    existingReview.createdAt = new Date().toISOString();
  } else {
    db.reviews.unshift({
      id: generateId('rev'),
      bookId,
      userId: req.authUser!.id,
      userName: req.authUser!.fullName,
      rating: Math.round(rating),
      comment: comment.trim(),
      createdAt: new Date().toISOString(),
    });
  }

  recalculateBookMetrics(db, bookId);
  saveDb(db);
  res.status(201).json({ book, reviews: db.reviews.filter((r) => r.bookId === bookId) });
});

// Notifications mark read
app.post('/api/notifications/read', requireAuth, (req: AuthRequest, res: Response) => {
  const { notificationId } = req.body as { notificationId?: string };
  const db = loadDb();
  for (const n of db.notifications) {
    if (n.userId === req.authUser!.id && (!notificationId || n.id === notificationId)) {
      n.isRead = true;
    }
  }
  saveDb(db);
  res.json({ success: true });
});

// Admin: Member Management
app.post('/api/members', requireAdmin, (req: AuthRequest, res: Response) => {
  const { fullName, email, phone, password, membershipStatus, role } = req.body as {
    fullName?: string;
    email?: string;
    phone?: string;
    password?: string;
    membershipStatus?: MembershipStatus;
    role?: UserRole;
  };
  if (!fullName || !email || !phone) {
    res.status(400).json({ error: 'Nama lengkap, email, dan nomor telepon wajib diisi.' });
    return;
  }
  const db = loadDb();
  const norm = email.trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === norm)) {
    res.status(409).json({ error: 'Email sudah terdaftar.' });
    return;
  }
  const assignedRole: UserRole = role === 'admin' ? 'admin' : 'member';
  const count = db.users.filter((u) => u.role === assignedRole).length + 1;
  const memberCode = `${assignedRole === 'admin' ? 'ADM' : 'PL'}-2026-${String(count).padStart(3, '0')}`;

  const created: StoredUser = {
    id: generateId('usr'),
    memberCode,
    fullName: fullName.trim(),
    email: norm,
    phone: phone.trim(),
    role: assignedRole,
    membershipStatus: membershipStatus || 'Aktif',
    favoriteCategories: ['Arsitektur & Desain'],
    registrationDate: new Date().toISOString(),
    avatarInitials: getInitials(fullName),
    passwordHash: hashPassword(password || 'Member123!'),
  };
  db.users.push(created);
  saveDb(db);
  res.status(201).json({ member: toPublicUser(created) });
});

app.put('/api/members/:id', requireAdmin, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const member = db.users.find((u) => u.id === req.params.id);
  if (!member) {
    res.status(404).json({ error: 'Anggota tidak ditemukan.' });
    return;
  }
  const { fullName, email, phone, membershipStatus, role } = req.body as {
    fullName?: string;
    email?: string;
    phone?: string;
    membershipStatus?: MembershipStatus;
    role?: UserRole;
  };

  if (fullName !== undefined) {
    member.fullName = fullName.trim();
    member.avatarInitials = getInitials(member.fullName);
  }
  if (email !== undefined) {
    const norm = email.trim().toLowerCase();
    if (db.users.some((u) => u.id !== member.id && u.email.toLowerCase() === norm)) {
      res.status(409).json({ error: 'Email sudah dipakai anggota lain.' });
      return;
    }
    member.email = norm;
  }
  if (phone !== undefined) member.phone = phone.trim();
  if (membershipStatus !== undefined) member.membershipStatus = membershipStatus;
  if (role !== undefined && member.id !== req.authUser!.id) member.role = role;

  saveDb(db);
  res.json({ member: toPublicUser(member) });
});

// Admin: System Settings
app.put('/api/settings', requireAdmin, (req: AuthRequest, res: Response) => {
  const db = loadDb();
  const incoming = req.body as Partial<LibrarySettings>;
  db.settings = {
    ...db.settings,
    ...incoming,
    maxBooksPerMember: Math.max(1, Number(incoming.maxBooksPerMember ?? db.settings.maxBooksPerMember)),
    loanDurationDays: Math.max(1, Number(incoming.loanDurationDays ?? db.settings.loanDurationDays)),
    maxExtensions: Math.max(0, Number(incoming.maxExtensions ?? db.settings.maxExtensions)),
    extensionDays: Math.max(1, Number(incoming.extensionDays ?? db.settings.extensionDays)),
  };
  saveDb(db);
  res.json({ settings: db.settings });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist'));
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Path Library server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
