import type {
  AppNotification,
  Book,
  LibrarySettings,
  Reservation,
  Review,
  Transaction,
  User,
  WishlistItem,
} from '../types';

export interface StoredUser extends User {
  passwordHash: string;
}

export interface LibraryDatabase {
  users: StoredUser[];
  books: Book[];
  transactions: Transaction[];
  reservations: Reservation[];
  reviews: Review[];
  wishlist: WishlistItem[];
  notifications: AppNotification[];
  settings: LibrarySettings;
}

function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      W[t] = view.getUint32(i + t * 4, false);
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
      const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + W[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export function hashPassword(password: string): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const salt = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${salt}:${sha256Hex(`${salt}:${password}`)}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expected] = storedHash.split(':');
  if (!salt || !expected) return false;
  return sha256Hex(`${salt}:${password}`) === expected;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  return `${prefix}_${rand}`;
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function daysFromNowIso(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function createInitialSeedData(): LibraryDatabase {
  const users: StoredUser[] = [
    {
      id: 'usr_admin_1',
      memberCode: 'ADM-2026-001',
      fullName: 'Nadia Kusuma',
      email: 'admin@pathlibrary.id',
      phone: '0812-3400-8801',
      role: 'admin',
      membershipStatus: 'Aktif',
      favoriteCategories: ['Arsitektur & Desain', 'Sejarah & Budaya'],
      registrationDate: daysAgoIso(180),
      avatarInitials: 'NK',
      passwordHash: hashPassword('Admin123!'),
    },
    {
      id: 'usr_member_1',
      memberCode: 'PL-2026-001',
      fullName: 'Raka Pratama',
      email: 'member@pathlibrary.id',
      phone: '0813-7721-4509',
      role: 'member',
      membershipStatus: 'Aktif',
      favoriteCategories: ['Teknologi & Sistem', 'Arsitektur & Desain'],
      registrationDate: daysAgoIso(120),
      avatarInitials: 'RP',
      passwordHash: hashPassword('Member123!'),
    },
    {
      id: 'usr_member_2',
      memberCode: 'PL-2026-002',
      fullName: 'Siti Rahmawati',
      email: 'siti.rahma@pathlibrary.id',
      phone: '0856-9102-3314',
      role: 'member',
      membershipStatus: 'Aktif',
      favoriteCategories: ['Sastra & Fiksi', 'Filsafat & Esai'],
      registrationDate: daysAgoIso(95),
      avatarInitials: 'SR',
      passwordHash: hashPassword('Member123!'),
    },
    {
      id: 'usr_member_3',
      memberCode: 'PL-2026-003',
      fullName: 'Dimas Wijaya',
      email: 'dimas.w@pathlibrary.id',
      phone: '0821-8890-1244',
      role: 'member',
      membershipStatus: 'Aktif',
      favoriteCategories: ['Sejarah & Budaya', 'Ekonomi & Bisnis'],
      registrationDate: daysAgoIso(60),
      avatarInitials: 'DW',
      passwordHash: hashPassword('Member123!'),
    },
    {
      id: 'usr_member_4',
      memberCode: 'PL-2026-004',
      fullName: 'Larasati Dewi',
      email: 'laras.dewi@pathlibrary.id',
      phone: '0819-4520-7782',
      role: 'member',
      membershipStatus: 'Ditangguhkan',
      favoriteCategories: ['Sastra & Fiksi', 'Seni & Fotografi'],
      registrationDate: daysAgoIso(45),
      avatarInitials: 'LD',
      passwordHash: hashPassword('Member123!'),
    },
  ];

  const books: Book[] = [
    {
      id: 'bk_01',
      title: 'Architectural Arches: Minimalist Forms & Geometric Spaces',
      isbn: '978-602-8811-01-4',
      author: 'Hendrawan Santoso',
      publisher: 'Pustaka Ruang Nusantara',
      publishYear: 2024,
      category: 'Arsitektur & Desain',
      collectionType: 'Cetak',
      description:
        'Eksplorasi mendalam mengenai lengkungan arsitektur tropis modern, penggunaan material bata ekspos, serta pencahayaan alami pada ruang baca publik dan hunian kontemporer.',
      coverUrl: '/src/assets/images/book_cover_architecture_1797410047203.jpg',
      coverTheme: '#5B3E6D',
      totalCopies: 4,
      availableCopies: 3,
      status: 'Tersedia',
      borrowCount: 28,
      averageRating: 4.8,
      reviewCount: 2,
      createdAt: daysAgoIso(90),
    },
    {
      id: 'bk_02',
      title: 'The Silent Woods: Hutan Sunyi di Balik Kabut',
      isbn: '978-602-8811-02-1',
      author: 'Eliza Reed',
      publisher: 'Lentera Aksara',
      publishYear: 2025,
      category: 'Sastra & Fiksi',
      collectionType: 'Cetak',
      description:
        'Novel sastra kontemporer tentang seorang kurator arsip botani yang menemukan surat-surat bersejarah di sebuah pondok kayu terpencil, memadukan ingatan keluarga dan ekologi.',
      coverUrl: '/src/assets/images/book_cover_literature_1797410047760.jpg',
      coverTheme: '#9B7BB5',
      totalCopies: 3,
      availableCopies: 0,
      status: 'Dipinjam Semua',
      borrowCount: 34,
      averageRating: 4.9,
      reviewCount: 2,
      createdAt: daysAgoIso(75),
    },
    {
      id: 'bk_03',
      title: 'Systems Design: Principles and Practice for Complex Systems',
      isbn: '978-602-8811-03-8',
      author: 'Sarah L. Chen & David J. Miller',
      publisher: 'Karsa Informatika',
      publishYear: 2025,
      category: 'Teknologi & Sistem',
      collectionType: 'Cetak',
      description:
        'Panduan komprehensif merancang arsitektur perangkat lunak yang tangguh, terdistribusi, dan mudah dipelihara, lengkap dengan studi kasus skalabilitas dan keandalan data.',
      coverUrl: '/src/assets/images/book_cover_technology_1797410048012.jpg',
      coverTheme: '#4A315B',
      totalCopies: 5,
      availableCopies: 4,
      status: 'Tersedia',
      borrowCount: 41,
      averageRating: 4.7,
      reviewCount: 2,
      createdAt: daysAgoIso(65),
    },
    {
      id: 'bk_04',
      title: 'Naturalia & Cartographia: Sejarah Botani dan Navigasi',
      isbn: '978-602-8811-04-5',
      author: 'Prof. Bramantyo Hadi',
      publisher: 'Balai Arsip Klasik',
      publishYear: 2023,
      category: 'Sejarah & Budaya',
      collectionType: 'Referensi',
      description:
        'Katalog historis yang mendokumentasikan peta maritim kepulauan Nusantara abad ke-18 hingga ke-19 beserta ilustrasi flora rempah dan catatan perjalanan para penjelajah.',
      coverUrl: '/src/assets/images/book_cover_history_1797410048470.jpg',
      coverTheme: '#684E7C',
      totalCopies: 2,
      availableCopies: 1,
      status: 'Tersedia',
      borrowCount: 19,
      averageRating: 4.5,
      reviewCount: 1,
      createdAt: daysAgoIso(110),
    },
    {
      id: 'bk_05',
      title: 'Horizons: Essays on Landscape, Time, and the Quiet Self',
      isbn: '978-602-8811-05-2',
      author: 'Eliza Reed',
      publisher: 'Nalar Teduh Press',
      publishYear: 2026,
      category: 'Filsafat & Esai',
      collectionType: 'Cetak',
      description:
        'Kumpulan dua belas esai reflektif mengenai perlambatan ritme hidup modern, makna kesunyian, serta hubungan manusia dengan lanskap alam dan waktu.',
      coverUrl: '/src/assets/images/book_cover_philosophy_1797410048455.jpg',
      coverTheme: '#826699',
      totalCopies: 4,
      availableCopies: 3,
      status: 'Tersedia',
      borrowCount: 23,
      averageRating: 4.8,
      reviewCount: 1,
      createdAt: daysAgoIso(12),
    },
    {
      id: 'bk_06',
      title: 'Tipografi Editorial dan Anatomi Halaman Digital',
      isbn: '978-602-8811-06-9',
      author: 'Ayu Larasati',
      publisher: 'Studio Garis Terbit',
      publishYear: 2026,
      category: 'Arsitektur & Desain',
      collectionType: 'E-Book',
      description:
        'Membahas proporsi grid editorial, pemilihan pasangan huruf serif dan sans-serif, ritme spasi, serta keterbacaan jangka panjang pada layar modern.',
      coverUrl: '',
      coverTheme: '#5B3E6D',
      totalCopies: 6,
      availableCopies: 5,
      status: 'Tersedia',
      borrowCount: 17,
      averageRating: 4.6,
      reviewCount: 1,
      createdAt: daysAgoIso(8),
    },
    {
      id: 'bk_07',
      title: 'Ekonomi Sirkular dan Rantai Pasok Berkelanjutan',
      isbn: '978-602-8811-07-6',
      author: 'Dr. Fajar Nugroho',
      publisher: 'Pustaka Cendekia',
      publishYear: 2025,
      category: 'Ekonomi & Bisnis',
      collectionType: 'Jurnal',
      description:
        'Monograf riset tentang transformasi model bisnis menuju efisiensi sumber daya, daur ulang material industri, dan strategi keberlanjutan di Asia Tenggara.',
      coverUrl: '',
      coverTheme: '#75578C',
      totalCopies: 3,
      availableCopies: 2,
      status: 'Tersedia',
      borrowCount: 14,
      averageRating: 4.3,
      reviewCount: 1,
      createdAt: daysAgoIso(25),
    },
    {
      id: 'bk_08',
      title: 'Pengantar Kecerdasan Terapan dan Etika Data Publik',
      isbn: '978-602-8811-08-3',
      author: 'Reza Mahendra',
      publisher: 'Karsa Informatika',
      publishYear: 2026,
      category: 'Teknologi & Sistem',
      collectionType: 'E-Book',
      description:
        'Buku ajar mengenai tata kelola data modern, privasi algoritmik, audit transparansi model, dan implementasi sistem informasi yang berpusat pada manusia.',
      coverUrl: '',
      coverTheme: '#482F58',
      totalCopies: 5,
      availableCopies: 5,
      status: 'Tersedia',
      borrowCount: 22,
      averageRating: 4.7,
      reviewCount: 1,
      createdAt: daysAgoIso(5),
    },
    {
      id: 'bk_09',
      title: 'Senja di Pelabuhan Sunda Kelapa: Antologi Puisi',
      isbn: '978-602-8811-09-0',
      author: 'Taufik Pradipta',
      publisher: 'Lentera Aksara',
      publishYear: 2024,
      category: 'Sastra & Fiksi',
      collectionType: 'Cetak',
      description:
        'Antologi puisi liris yang menangkap denyut kehidupan kota pelabuhan, kisah para perantau, dan romantisme senja di pesisir utara Jawa.',
      coverUrl: '',
      coverTheme: '#8F70A8',
      totalCopies: 3,
      availableCopies: 2,
      status: 'Tersedia',
      borrowCount: 15,
      averageRating: 4.5,
      reviewCount: 0,
      createdAt: daysAgoIso(40),
    },
    {
      id: 'bk_10',
      title: 'Material Terakota dalam Seni Keramik & Arsitektur Modern',
      isbn: '978-602-8811-10-6',
      author: 'Kirana Putri',
      publisher: 'Pustaka Ruang Nusantara',
      publishYear: 2025,
      category: 'Seni & Fotografi',
      collectionType: 'Cetak',
      description:
        'Kajian visual dan teknis mengenai pembakaran tanah liat, tekstur mineral alami, serta penerapan fasad keramik berpori untuk iklim khatulistiwa.',
      coverUrl: '',
      coverTheme: '#6D4E84',
      totalCopies: 2,
      availableCopies: 2,
      status: 'Tersedia',
      borrowCount: 11,
      averageRating: 4.9,
      reviewCount: 1,
      createdAt: daysAgoIso(18),
    },
    {
      id: 'bk_11',
      title: 'Logika Kota: Menata Ruang Publik yang Inklusif',
      isbn: '978-602-8811-11-3',
      author: 'Arif Budiman',
      publisher: 'Nalar Teduh Press',
      publishYear: 2024,
      category: 'Arsitektur & Desain',
      collectionType: 'Referensi',
      description:
        'Studi tata kota yang mengulas pentingnya jalur pejalan kaki teduh, perpustakaan komunitas, dan taman kota sebagai penyangga kohesi sosial.',
      coverUrl: '',
      coverTheme: '#563B6B',
      totalCopies: 2,
      availableCopies: 2,
      status: 'Tersedia',
      borrowCount: 9,
      averageRating: 4.4,
      reviewCount: 0,
      createdAt: daysAgoIso(52),
    },
    {
      id: 'bk_12',
      title: 'Jejak Aksara Kuno: Manuskrip Nusantara Abad XIV',
      isbn: '978-602-8811-12-0',
      author: 'Dr. Ratna Sari',
      publisher: 'Balai Arsip Klasik',
      publishYear: 2026,
      category: 'Sejarah & Budaya',
      collectionType: 'Jurnal',
      description:
        'Digitalisasi dan analisis filologis terhadap naskah lontar dan kertas daluang abad ke-14 yang memuat catatan hukum adat dan astronomi tradisional.',
      coverUrl: '',
      coverTheme: '#3C274C',
      totalCopies: 4,
      availableCopies: 4,
      status: 'Tersedia',
      borrowCount: 13,
      averageRating: 4.8,
      reviewCount: 0,
      createdAt: daysAgoIso(3),
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'trx_01',
      bookId: 'bk_03',
      userId: 'usr_member_1',
      status: 'borrowed',
      requestDate: daysAgoIso(6),
      borrowDate: daysAgoIso(5),
      dueDate: daysFromNowIso(9),
      returnDate: null,
      extensionCount: 0,
      notes: 'Peminjaman reguler katalog online',
    },
    {
      id: 'trx_02',
      bookId: 'bk_02',
      userId: 'usr_member_2',
      status: 'borrowed',
      requestDate: daysAgoIso(9),
      borrowDate: daysAgoIso(8),
      dueDate: daysFromNowIso(6),
      returnDate: null,
      extensionCount: 0,
    },
    {
      id: 'trx_03',
      bookId: 'bk_02',
      userId: 'usr_member_3',
      status: 'overdue',
      requestDate: daysAgoIso(19),
      borrowDate: daysAgoIso(18),
      dueDate: daysAgoIso(4),
      returnDate: null,
      extensionCount: 0,
    },
    {
      id: 'trx_04',
      bookId: 'bk_02',
      userId: 'usr_member_4',
      status: 'borrowed',
      requestDate: daysAgoIso(13),
      borrowDate: daysAgoIso(12),
      dueDate: daysFromNowIso(2),
      returnDate: null,
      extensionCount: 1,
    },
    {
      id: 'trx_05',
      bookId: 'bk_01',
      userId: 'usr_member_1',
      status: 'returned',
      requestDate: daysAgoIso(30),
      borrowDate: daysAgoIso(29),
      dueDate: daysAgoIso(15),
      returnDate: daysAgoIso(17),
      extensionCount: 0,
    },
    {
      id: 'trx_06',
      bookId: 'bk_06',
      userId: 'usr_member_1',
      status: 'pending',
      requestDate: daysAgoIso(1),
      borrowDate: null,
      dueDate: null,
      returnDate: null,
      extensionCount: 0,
      notes: 'Untuk referensi proyek desain',
    },
    {
      id: 'trx_07',
      bookId: 'bk_05',
      userId: 'usr_member_2',
      status: 'returned',
      requestDate: daysAgoIso(22),
      borrowDate: daysAgoIso(21),
      dueDate: daysAgoIso(7),
      returnDate: daysAgoIso(9),
      extensionCount: 0,
    },
    {
      id: 'trx_08',
      bookId: 'bk_04',
      userId: 'usr_member_3',
      status: 'borrowed',
      requestDate: daysAgoIso(4),
      borrowDate: daysAgoIso(3),
      dueDate: daysFromNowIso(11),
      returnDate: null,
      extensionCount: 0,
    },
    {
      id: 'trx_09',
      bookId: 'bk_07',
      userId: 'usr_member_3',
      status: 'returned',
      requestDate: daysAgoIso(40),
      borrowDate: daysAgoIso(39),
      dueDate: daysAgoIso(25),
      returnDate: daysAgoIso(26),
      extensionCount: 0,
    },
    {
      id: 'trx_10',
      bookId: 'bk_09',
      userId: 'usr_member_2',
      status: 'borrowed',
      requestDate: daysAgoIso(3),
      borrowDate: daysAgoIso(2),
      dueDate: daysFromNowIso(12),
      returnDate: null,
      extensionCount: 0,
    },
  ];

  const reservations: Reservation[] = [
    {
      id: 'res_01',
      bookId: 'bk_02',
      userId: 'usr_member_1',
      status: 'waiting',
      createdAt: daysAgoIso(2),
      notifiedAt: null,
    },
  ];

  const reviews: Review[] = [
    {
      id: 'rev_01',
      bookId: 'bk_01',
      userId: 'usr_member_1',
      userName: 'Raka Pratama',
      rating: 5,
      comment:
        'Ilustrasi dan penjelasan tentang pencahayaan ruang baca sangat aplikatif. Buku fisik terjaga rapi.',
      createdAt: daysAgoIso(16),
    },
    {
      id: 'rev_02',
      bookId: 'bk_01',
      userId: 'usr_member_2',
      userName: 'Siti Rahmawati',
      rating: 5,
      comment:
        'Referensi arsitektur tropis yang menenangkan sekaligus kaya detail teknis.',
      createdAt: daysAgoIso(10),
    },
    {
      id: 'rev_03',
      bookId: 'bk_02',
      userId: 'usr_member_2',
      userName: 'Siti Rahmawati',
      rating: 5,
      comment: 'Alur puitis dan atmosfer hutan yang terasa sangat hidup.',
      createdAt: daysAgoIso(5),
    },
    {
      id: 'rev_04',
      bookId: 'bk_03',
      userId: 'usr_member_1',
      userName: 'Raka Pratama',
      rating: 5,
      comment:
        'Diagram sistem terdistribusinya jernih dan langsung membantu pekerjaan rekayasa backend.',
      createdAt: daysAgoIso(3),
    },
    {
      id: 'rev_05',
      bookId: 'bk_05',
      userId: 'usr_member_2',
      userName: 'Siti Rahmawati',
      rating: 5,
      comment: 'Bacaan sore yang sangat reflektif dan menenangkan.',
      createdAt: daysAgoIso(8),
    },
  ];

  const wishlist: WishlistItem[] = [
    {
      id: 'wsh_01',
      userId: 'usr_member_1',
      bookId: 'bk_05',
      createdAt: daysAgoIso(7),
    },
    {
      id: 'wsh_02',
      userId: 'usr_member_1',
      bookId: 'bk_10',
      createdAt: daysAgoIso(3),
    },
    {
      id: 'wsh_03',
      userId: 'usr_member_2',
      bookId: 'bk_01',
      createdAt: daysAgoIso(4),
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'ntf_01',
      userId: 'usr_member_1',
      title: 'Pengajuan Peminjaman Diterima',
      message:
        'Pengajuan peminjaman "Tipografi Editorial dan Anatomi Halaman Digital" telah masuk antrean persetujuan pustakawan.',
      type: 'borrow_request',
      isRead: false,
      relatedBookId: 'bk_06',
      createdAt: daysAgoIso(1),
    },
    {
      id: 'ntf_02',
      userId: 'usr_member_1',
      title: 'Status Reservasi Menunggu',
      message:
        'Anda berada di antrean #1 untuk buku "The Silent Woods: Hutan Sunyi di Balik Kabut". Kami akan memberi tahu saat tersedia.',
      type: 'reservation_update',
      isRead: false,
      relatedBookId: 'bk_02',
      createdAt: daysAgoIso(2),
    },
    {
      id: 'ntf_03',
      userId: 'usr_member_1',
      title: 'Peminjaman Disetujui',
      message:
        'Buku "Systems Design: Principles and Practice for Complex Systems" disetujui. Batas pengembalian 9 hari lagi.',
      type: 'borrow_approved',
      isRead: true,
      relatedBookId: 'bk_03',
      createdAt: daysAgoIso(5),
    },
    {
      id: 'ntf_04',
      userId: 'usr_admin_1',
      title: 'Permintaan Peminjaman Baru',
      message:
        'Raka Pratama (PL-2026-001) mengajukan peminjaman "Tipografi Editorial dan Anatomi Halaman Digital".',
      type: 'borrow_request',
      isRead: false,
      relatedBookId: 'bk_06',
      createdAt: daysAgoIso(1),
    },
    {
      id: 'ntf_05',
      userId: 'usr_admin_1',
      title: 'Peringatan Keterlambatan',
      message:
        'Transaksi Dimas Wijaya untuk "The Silent Woods: Hutan Sunyi di Balik Kabut" telah melewati batas pengembalian (4 hari).',
      type: 'overdue_alert',
      isRead: false,
      relatedBookId: 'bk_02',
      createdAt: daysAgoIso(1),
    },
    {
      id: 'ntf_06',
      userId: 'usr_member_3',
      title: 'Keterlambatan Pengembalian',
      message:
        'Masa pinjam buku "The Silent Woods: Hutan Sunyi di Balik Kabut" telah berakhir 4 hari lalu. Harap segera dikembalikan.',
      type: 'overdue_alert',
      isRead: false,
      relatedBookId: 'bk_02',
      createdAt: daysAgoIso(1),
    },
  ];

  const settings: LibrarySettings = {
    libraryName: 'Path Library',
    maxBooksPerMember: 3,
    loanDurationDays: 14,
    allowExtension: true,
    maxExtensions: 1,
    extensionDays: 7,
    allowReservation: true,
    borrowingEnabled: true,
    autoApproveRequests: false,
  };

  return {
    users,
    books,
    transactions,
    reservations,
    reviews,
    wishlist,
    notifications,
    settings,
  };
}
