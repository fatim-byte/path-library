import { X, CheckCheck, Bell, BookOpen } from 'lucide-react';
import { formatRelativeTimeId } from '../lib/formatters';
import type { AppNotification } from '../types';

interface NotificationsDrawerProps {
  isOpen: boolean;
  notifications: AppNotification[];
  onClose: () => void;
  onMarkRead: (id?: string) => Promise<void>;
  onSelectBook: (bookId: string) => void;
}

export function NotificationsDrawer({
  isOpen,
  notifications,
  onClose,
  onMarkRead,
  onSelectBook,
}: NotificationsDrawerProps) {
  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[var(--color-ink)]/45 backdrop-blur-[1px]">
      <div
        className="w-full max-w-md bg-[var(--color-page)] border-l border-[var(--color-border-main)] h-full flex flex-col shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Pusat Notifikasi"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--color-border-main)] bg-[var(--color-lilac-soft)]">
          <div>
            <h2 className="font-editorial text-lg font-semibold text-[var(--color-ink)]">
              Notifikasi
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] tabular-nums">
              {unreadCount > 0 ? `${unreadCount} belum dibaca` : 'Semua telah dibaca'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => onMarkRead()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-blueberry)]/35 hover:bg-[var(--color-blueberry)]/55 text-xs font-medium text-[var(--color-ink)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Tandai dibaca
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup notifikasi"
              className="p-2 rounded-lg text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-lilac)]/50 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--color-border-soft)]">
          {notifications.length === 0 ? (
            <div className="p-10 text-center">
              <div className="w-10 h-10 rounded-full bg-[var(--color-lemon)] flex items-center justify-center mx-auto mb-3">
                <Bell className="w-5 h-5 text-[var(--color-ink)]" />
              </div>
              <p className="text-sm font-medium text-[var(--color-ink)]">Belum ada notifikasi</p>
              <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                Informasi peminjaman, pengembalian, dan reservasi akan muncul di sini.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-5 transition-colors ${
                  n.isRead ? 'bg-[var(--color-page)]' : 'bg-[var(--color-lilac)]/35'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {!n.isRead && (
                      <span className="px-1.5 py-0.5 rounded bg-[var(--color-lemon)] text-[10px] font-semibold text-[var(--color-ink)] shrink-0">
                        Baru
                      </span>
                    )}
                    <p className="text-sm font-semibold text-[var(--color-ink)] truncate">
                      {n.title}
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--color-ink-muted)] whitespace-nowrap shrink-0 tabular-nums">
                    {formatRelativeTimeId(n.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[var(--color-ink-muted)] leading-relaxed mt-1.5">
                  {n.message}
                </p>
                <div className="mt-3 flex items-center gap-3">
                  {n.relatedBookId && (
                    <button
                      type="button"
                      onClick={() => {
                        onMarkRead(n.id);
                        onSelectBook(n.relatedBookId!);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary-text)] hover:underline cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Lihat Buku
                    </button>
                  )}
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(n.id)}
                      className="text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                    >
                      Tandai dibaca
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
