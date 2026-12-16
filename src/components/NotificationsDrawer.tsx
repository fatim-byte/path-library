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
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1F1726]/45 backdrop-blur-[1px]">
      <div
        className="w-full max-w-md bg-[#FAF8FC] border-l border-[#E1D7EA] h-full flex flex-col shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Pusat Notifikasi"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E1D7EA] bg-[#EFE9F4]/50">
          <div>
            <h2 className="font-editorial text-lg font-semibold text-[#1F1726]">
              Notifikasi
            </h2>
            <p className="text-xs text-[#61536E] tabular-nums">
              {unreadCount > 0 ? `${unreadCount} belum dibaca` : 'Semua telah dibaca'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => onMarkRead()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#5B3E6D] hover:bg-[#EFE9F4] transition-colors whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Tandai dibaca
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup notifikasi"
              className="p-2 rounded-lg text-[#61536E] hover:text-[#1F1726] hover:bg-[#EFE9F4] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#E1D7EA]">
          {notifications.length === 0 ? (
            <div className="p-10 text-center">
              <Bell className="w-8 h-8 text-[#9B7BB5] mx-auto mb-3" />
              <p className="text-sm font-medium text-[#1F1726]">Belum ada notifikasi</p>
              <p className="text-xs text-[#61536E] mt-1">
                Informasi peminjaman, pengembalian, dan reservasi akan muncul di sini.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-5 transition-colors ${
                  n.isRead ? 'bg-[#FAF8FC]' : 'bg-[#EFE9F4]/55'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-[#1F1726]">{n.title}</p>
                  <span className="text-[11px] text-[#61536E] whitespace-nowrap shrink-0 tabular-nums">
                    {formatRelativeTimeId(n.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[#61536E] leading-relaxed mt-1.5">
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
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5B3E6D] hover:underline cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Lihat Buku
                    </button>
                  )}
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(n.id)}
                      className="text-xs text-[#61536E] hover:text-[#1F1726] cursor-pointer"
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
