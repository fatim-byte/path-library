import { useState } from 'react';
import type { Book } from '../types';

interface BookCoverProps {
  book: Pick<Book, 'title' | 'author' | 'category' | 'coverUrl' | 'coverTheme' | 'publishYear'>;
  className?: string;
  compact?: boolean;
}

export function BookCover({ book, className = '', compact = false }: BookCoverProps) {
  const [imgError, setImgError] = useState(false);
  const bg = book.coverTheme || '#5B3E6D';

  if (book.coverUrl && !imgError) {
    return (
      <div
        className={`relative overflow-hidden bg-[#EFE9F4] border border-[#E1D7EA] ${className}`}
      >
        <img
          src={book.coverUrl}
          alt={`Sampul buku ${book.title}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden border border-[#E1D7EA] flex flex-col justify-between select-none ${
        compact ? 'p-3' : 'p-5'
      } ${className}`}
      style={{ backgroundColor: bg }}
    >
      {/* Subtle spine crease */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/25 via-black/10 to-transparent pointer-events-none"
      />
      {/* Editorial geometric motif */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="absolute -right-6 -bottom-6 w-36 h-36 text-[#EFE9F4]/12 pointer-events-none"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <circle cx="60" cy="60" r="46" />
        <path d="M60 14 A46 46 0 0 1 106 60" />
        <rect x="28" y="28" width="64" height="64" rx="2" />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-[11px] text-[#EFE9F4]/80 font-mono tabular-nums">
        <span className="truncate pr-2">{book.category}</span>
        <span>{book.publishYear}</span>
      </div>

      <div className="relative z-10 my-auto py-2">
        <p
          className={`font-editorial font-semibold text-[#FAF8FC] leading-snug line-clamp-4 ${
            compact ? 'text-xs' : 'text-base md:text-lg'
          }`}
        >
          {book.title}
        </p>
      </div>

      <div className="relative z-10 pt-2 border-t border-[#EFE9F4]/20">
        <p
          className={`text-[#EFE9F4]/90 truncate ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          {book.author}
        </p>
      </div>
    </div>
  );
}
