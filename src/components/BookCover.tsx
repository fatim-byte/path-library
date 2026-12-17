import { useState } from 'react';
import type { Book } from '../types';

interface BookCoverProps {
  book: Pick<Book, 'title' | 'author' | 'category' | 'coverUrl' | 'coverTheme' | 'publishYear'>;
  className?: string;
  compact?: boolean;
}

const PASTEL_COVER_PALETTES = [
  'var(--color-lilac)',
  'var(--color-blueberry)',
  'var(--color-lilac-soft)',
  '#D8C4F7',
  '#B6C7EA',
];

function resolvePastelCoverBg(book: Pick<Book, 'title' | 'coverTheme'>): string {
  if (book.coverTheme && ['#E7BEF8', '#93ABD9', '#F2619C', '#EDE986'].includes(book.coverTheme)) {
    return book.coverTheme;
  }
  let hash = 0;
  for (let i = 0; i < book.title.length; i++) {
    hash = (hash * 31 + book.title.charCodeAt(i)) >>> 0;
  }
  return PASTEL_COVER_PALETTES[hash % PASTEL_COVER_PALETTES.length];
}

export function BookCover({ book, className = '', compact = false }: BookCoverProps) {
  const [imgError, setImgError] = useState(false);
  const bg = resolvePastelCoverBg(book);

  if (book.coverUrl && !imgError) {
    return (
      <div
        className={`relative overflow-hidden bg-[var(--color-lilac-soft)] border border-[var(--color-border-soft)] ${className}`}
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
      className={`relative overflow-hidden border border-[var(--color-border-main)] flex flex-col justify-between select-none ${
        compact ? 'p-3' : 'p-5'
      } ${className}`}
      style={{ backgroundColor: bg }}
    >
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-[#3B1F4A]/15 via-[#3B1F4A]/5 to-transparent pointer-events-none"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 120 120"
        className="absolute -right-6 -bottom-6 w-36 h-36 text-[#3B1F4A]/10 pointer-events-none"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <circle cx="60" cy="60" r="46" />
        <path d="M60 14 A46 46 0 0 1 106 60" />
        <rect x="28" y="28" width="64" height="64" rx="2" />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-[11px] text-[var(--color-ink)]/80 font-mono tabular-nums">
        <span className="truncate pr-2">{book.category}</span>
        <span>{book.publishYear}</span>
      </div>

      <div className="relative z-10 my-auto py-2">
        <p
          className={`font-editorial font-semibold text-[var(--color-ink)] leading-snug line-clamp-4 ${
            compact ? 'text-xs' : 'text-base md:text-lg'
          }`}
        >
          {book.title}
        </p>
      </div>

      <div className="relative z-10 pt-2 border-t border-[var(--color-ink)]/20">
        <p
          className={`text-[var(--color-ink)]/85 truncate ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          {book.author}
        </p>
      </div>
    </div>
  );
}
