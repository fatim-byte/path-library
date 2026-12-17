import type { ReservationStatus, TransactionStatus } from '../types';

export const LIBRARY_CATEGORIES = [
  'Arsitektur & Desain',
  'Sastra & Fiksi',
  'Teknologi & Sistem',
  'Sejarah & Budaya',
  'Filsafat & Esai',
  'Ekonomi & Bisnis',
  'Seni & Fotografi',
];

export const COLLECTION_TYPES = ['Cetak', 'E-Book', 'Referensi', 'Jurnal'] as const;

export const CURATED_COVERS = [
  {
    label: 'Sampul Terakota Arsitektur',
    url: '/src/assets/images/book_cover_architecture_1797410047203.jpg',
  },
  {
    label: 'Sampul Botani Sastra',
    url: '/src/assets/images/book_cover_literature_1797410047760.jpg',
  },
  {
    label: 'Sampul Geometris Teknologi',
    url: '/src/assets/images/book_cover_technology_1797410048012.jpg',
  },
  {
    label: 'Sampul Arsip Sejarah',
    url: '/src/assets/images/book_cover_history_1797410048470.jpg',
  },
  {
    label: 'Sampul Horizon Esai',
    url: '/src/assets/images/book_cover_philosophy_1797410048455.jpg',
  },
  {
    label: 'Sampul Tipografi Editorial (Otomatis)',
    url: '',
  },
];

export function formatDateId(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelativeTimeId(iso: string): string {
  const d = new Date(iso).getTime();
  const diffSec = Math.max(0, Math.floor((Date.now() - d) / 1000));
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays} hari lalu`;
  return formatDateId(iso);
}

export function getDaysRemaining(dueIso: string | null): number | null {
  if (!dueIso) return null;
  const diff = new Date(dueIso).getTime() - Date.now();
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export function getTransactionLabel(status: TransactionStatus): {
  label: string;
  toneClass: string;
} {
  switch (status) {
    case 'pending':
      return {
        label: 'Menunggu Persetujuan',
        toneClass: 'text-[#8C5319]',
      };
    case 'borrowed':
      return {
        label: 'Sedang Dipinjam',
        toneClass: 'text-[var(--color-primary-text)]',
      };
    case 'returned':
      return {
        label: 'Sudah Dikembalikan',
        toneClass: 'text-[#215E38]',
      };
    case 'overdue':
      return {
        label: 'Terlambat',
        toneClass: 'text-[#A62828]',
      };
    case 'rejected':
      return {
        label: 'Ditolak',
        toneClass: 'text-[var(--color-ink-muted)]',
      };
  }
}

export function getReservationLabel(status: ReservationStatus): {
  label: string;
  toneClass: string;
} {
  switch (status) {
    case 'waiting':
      return { label: 'Dalam Antrean', toneClass: 'text-[#8C5319]' };
    case 'ready':
      return { label: 'Siap Dipinjam', toneClass: 'text-[#215E38]' };
    case 'fulfilled':
      return { label: 'Terpenuhi', toneClass: 'text-[var(--color-ink-muted)]' };
    case 'cancelled':
      return { label: 'Dibatalkan', toneClass: 'text-[var(--color-ink-muted)]' };
  }
}
