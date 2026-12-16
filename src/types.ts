export type UserRole = 'admin' | 'member';
export type MembershipStatus = 'Aktif' | 'Ditangguhkan' | 'Nonaktif';

export interface User {
  id: string;
  memberCode: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  membershipStatus: MembershipStatus;
  favoriteCategories: string[];
  registrationDate: string; // ISO string
  avatarInitials: string;
}

export type CollectionType = 'Cetak' | 'E-Book' | 'Referensi' | 'Jurnal';
export type BookStatus = 'Tersedia' | 'Dipinjam Semua' | 'Pemeliharaan';

export interface Book {
  id: string;
  title: string;
  isbn: string;
  author: string;
  publisher: string;
  publishYear: number;
  category: string;
  collectionType: CollectionType;
  description: string;
  coverUrl: string;
  coverTheme?: string;
  totalCopies: number;
  availableCopies: number;
  status: BookStatus;
  borrowCount: number;
  averageRating: number;
  reviewCount: number;
  createdAt: string;
}

export type TransactionStatus =
  | 'pending'
  | 'borrowed'
  | 'returned'
  | 'rejected'
  | 'overdue';

export interface Transaction {
  id: string;
  bookId: string;
  userId: string;
  status: TransactionStatus;
  requestDate: string;
  borrowDate: string | null;
  dueDate: string | null;
  returnDate: string | null;
  extensionCount: number;
  notes?: string;
  rejectionReason?: string;
}

export type ReservationStatus = 'waiting' | 'ready' | 'fulfilled' | 'cancelled';

export interface Reservation {
  id: string;
  bookId: string;
  userId: string;
  status: ReservationStatus;
  createdAt: string;
  notifiedAt?: string | null;
}

export interface Review {
  id: string;
  bookId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export type NotificationType =
  | 'borrow_request'
  | 'borrow_approved'
  | 'borrow_rejected'
  | 'return_confirmed'
  | 'due_reminder'
  | 'overdue_alert'
  | 'reservation_update'
  | 'extension_approved'
  | 'system';

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  relatedBookId?: string;
  createdAt: string;
}

export interface LibrarySettings {
  libraryName: string;
  maxBooksPerMember: number;
  loanDurationDays: number;
  allowExtension: boolean;
  maxExtensions: number;
  extensionDays: number;
  allowReservation: boolean;
  borrowingEnabled: boolean;
  autoApproveRequests: boolean;
}

export interface WishlistItem {
  id: string;
  userId: string;
  bookId: string;
  createdAt: string;
}

export interface LibraryBootstrapPayload {
  user: User | null;
  books: Book[];
  transactions: Transaction[];
  reservations: Reservation[];
  reviews: Review[];
  wishlist: WishlistItem[];
  notifications: AppNotification[];
  members: User[];
  settings: LibrarySettings;
}
