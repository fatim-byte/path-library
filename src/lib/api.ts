import type {
  Book,
  LibraryBootstrapPayload,
  LibrarySettings,
  MembershipStatus,
  Reservation,
  Review,
  Transaction,
  User,
  UserRole,
} from '../types';

const TOKEN_KEY = 'path_library_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Terjadi kesalahan saat memproses permintaan.');
  }
  return data as T;
}

export const api = {
  bootstrap: () => request<LibraryBootstrapPayload>('/api/bootstrap'),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
    favoriteCategories: string[];
  }) =>
    request<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProfile: (payload: {
    fullName?: string;
    phone?: string;
    email?: string;
    favoriteCategories?: string[];
    newPassword?: string;
  }) =>
    request<{ user: User }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  createBook: (payload: Partial<Book>) =>
    request<{ book: Book }>('/api/books', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateBook: (id: string, payload: Partial<Book>) =>
    request<{ book: Book }>(`/api/books/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteBook: (id: string) =>
    request<{ success: boolean }>(`/api/books/${id}`, {
      method: 'DELETE',
    }),

  requestBorrow: (bookId: string, notes?: string) =>
    request<{ transaction: Transaction }>('/api/transactions/request', {
      method: 'POST',
      body: JSON.stringify({ bookId, notes }),
    }),

  approveTransaction: (id: string) =>
    request<{ transaction: Transaction }>(`/api/transactions/${id}/approve`, {
      method: 'POST',
    }),

  rejectTransaction: (id: string, reason: string) =>
    request<{ transaction: Transaction }>(`/api/transactions/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  returnTransaction: (id: string) =>
    request<{ transaction: Transaction }>(`/api/transactions/${id}/return`, {
      method: 'POST',
    }),

  extendTransaction: (id: string) =>
    request<{ transaction: Transaction }>(`/api/transactions/${id}/extend`, {
      method: 'POST',
    }),

  createReservation: (bookId: string) =>
    request<{ reservation: Reservation }>('/api/reservations', {
      method: 'POST',
      body: JSON.stringify({ bookId }),
    }),

  cancelReservation: (id: string) =>
    request<{ reservation: Reservation }>(`/api/reservations/${id}/cancel`, {
      method: 'POST',
    }),

  toggleWishlist: (bookId: string) =>
    request<{ saved: boolean }>('/api/wishlist/toggle', {
      method: 'POST',
      body: JSON.stringify({ bookId }),
    }),

  submitReview: (bookId: string, rating: number, comment: string) =>
    request<{ book: Book; reviews: Review[] }>('/api/reviews', {
      method: 'POST',
      body: JSON.stringify({ bookId, rating, comment }),
    }),

  markNotificationsRead: (notificationId?: string) =>
    request<{ success: boolean }>('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ notificationId }),
    }),

  createMember: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password?: string;
    membershipStatus: MembershipStatus;
    role: UserRole;
  }) =>
    request<{ member: User }>('/api/members', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMember: (
    id: string,
    payload: {
      fullName?: string;
      email?: string;
      phone?: string;
      membershipStatus?: MembershipStatus;
      role?: UserRole;
    }
  ) =>
    request<{ member: User }>(`/api/members/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateSettings: (payload: Partial<LibrarySettings>) =>
    request<{ settings: LibrarySettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
