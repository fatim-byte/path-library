import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { formatDateId, getTransactionLabel } from './formatters';
import type { Book, Transaction, User } from '../types';

export type ReportType =
  | 'collections'
  | 'members'
  | 'transactions'
  | 'overdue'
  | 'popular'
  | 'summary';

export interface ReportTableData {
  title: string;
  subtitle: string;
  headers: string[];
  rows: (string | number)[][];
  summaryMetrics: { label: string; value: string | number }[];
}

export function buildReportData(
  type: ReportType,
  params: {
    books: Book[];
    members: User[];
    transactions: Transaction[];
    startDate: string;
    endDate: string;
    categoryFilter: string;
  }
): ReportTableData {
  const { books, members, transactions, startDate, endDate, categoryFilter } = params;
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const userMap = new Map(members.map((m) => [m.id, m]));

  const startMs = startDate ? new Date(`${startDate}T00:00:00`).getTime() : 0;
  const endMs = endDate ? new Date(`${endDate}T23:59:59`).getTime() : Number.MAX_SAFE_INTEGER;

  const inRange = (iso: string | null) => {
    if (!iso) return false;
    const ms = new Date(iso).getTime();
    return ms >= startMs && ms <= endMs;
  };

  const rangeLabel =
    startDate || endDate
      ? `Periode: ${startDate || 'Awal'} s.d. ${endDate || 'Sekarang'}`
      : 'Periode: Seluruh Waktu';

  switch (type) {
    case 'collections': {
      const filtered = books.filter(
        (b) => categoryFilter === 'Semua' || b.category === categoryFilter
      );
      return {
        title: 'Laporan Koleksi Buku Path Library',
        subtitle: `${rangeLabel} · Kategori: ${categoryFilter}`,
        headers: ['ISBN', 'Judul Buku', 'Penulis', 'Kategori', 'Jenis', 'Stok', 'Tersedia', 'Status'],
        rows: filtered.map((b) => [
          b.isbn,
          b.title,
          b.author,
          b.category,
          b.collectionType,
          b.totalCopies,
          b.availableCopies,
          b.status,
        ]),
        summaryMetrics: [
          { label: 'Total Judul', value: filtered.length },
          {
            label: 'Total Eksemplar',
            value: filtered.reduce((acc, b) => acc + b.totalCopies, 0),
          },
          {
            label: 'Tersedia',
            value: filtered.reduce((acc, b) => acc + b.availableCopies, 0),
          },
        ],
      };
    }

    case 'members': {
      const onlyMembers = members.filter((m) =>
        inRange(m.registrationDate)
      );
      return {
        title: 'Laporan Data Anggota Terdaftar',
        subtitle: rangeLabel,
        headers: ['ID Anggota', 'Nama Lengkap', 'Email', 'Telepon', 'Peran', 'Tgl Daftar', 'Status'],
        rows: onlyMembers.map((m) => [
          m.memberCode,
          m.fullName,
          m.email,
          m.phone,
          m.role === 'admin' ? 'Admin' : 'Member',
          formatDateId(m.registrationDate),
          m.membershipStatus,
        ]),
        summaryMetrics: [
          { label: 'Total Akun', value: onlyMembers.length },
          {
            label: 'Anggota Aktif',
            value: onlyMembers.filter((m) => m.membershipStatus === 'Aktif').length,
          },
          {
            label: 'Ditangguhkan / Nonaktif',
            value: onlyMembers.filter((m) => m.membershipStatus !== 'Aktif').length,
          },
        ],
      };
    }

    case 'transactions': {
      const filtered = transactions.filter((t) => {
        if (!inRange(t.requestDate)) return false;
        if (categoryFilter !== 'Semua') {
          const bk = bookMap.get(t.bookId);
          if (bk?.category !== categoryFilter) return false;
        }
        return true;
      });
      return {
        title: 'Laporan Transaksi Peminjaman & Pengembalian',
        subtitle: `${rangeLabel} · Kategori: ${categoryFilter}`,
        headers: ['ID', 'Anggota', 'Judul Buku', 'Tgl Pengajuan', 'Tgl Pinjam', 'Batas Kembali', 'Tgl Kembali', 'Status'],
        rows: filtered.map((t) => [
          t.id.slice(0, 10),
          userMap.get(t.userId)?.fullName || t.userId,
          bookMap.get(t.bookId)?.title || t.bookId,
          formatDateId(t.requestDate),
          formatDateId(t.borrowDate),
          formatDateId(t.dueDate),
          formatDateId(t.returnDate),
          getTransactionLabel(t.status).label,
        ]),
        summaryMetrics: [
          { label: 'Total Transaksi', value: filtered.length },
          {
            label: 'Dipinjam / Menunggu',
            value: filtered.filter((t) => t.status === 'borrowed' || t.status === 'pending').length,
          },
          {
            label: 'Dikembalikan',
            value: filtered.filter((t) => t.status === 'returned').length,
          },
        ],
      };
    }

    case 'overdue': {
      const overdueList = transactions.filter(
        (t) => t.status === 'overdue' && inRange(t.requestDate)
      );
      return {
        title: 'Laporan Keterlambatan Pengembalian',
        subtitle: rangeLabel,
        headers: ['ID Transaksi', 'Anggota', 'Telepon', 'Judul Buku', 'Tgl Pinjam', 'Batas Pengembalian', 'Keterlambatan'],
        rows: overdueList.map((t) => {
          const member = userMap.get(t.userId);
          const lateDays = t.dueDate
            ? Math.max(
                1,
                Math.ceil((Date.now() - new Date(t.dueDate).getTime()) / (24 * 60 * 60 * 1000))
              )
            : 0;
          return [
            t.id.slice(0, 10),
            member?.fullName || t.userId,
            member?.phone || '-',
            bookMap.get(t.bookId)?.title || t.bookId,
            formatDateId(t.borrowDate),
            formatDateId(t.dueDate),
            `${lateDays} hari`,
          ];
        }),
        summaryMetrics: [
          { label: 'Total Terlambat', value: overdueList.length },
        ],
      };
    }

    case 'popular': {
      const sorted = [...books]
        .filter((b) => categoryFilter === 'Semua' || b.category === categoryFilter)
        .sort((a, b) => b.borrowCount - a.borrowCount);
      return {
        title: 'Laporan Buku Paling Populer',
        subtitle: `${rangeLabel} · Kategori: ${categoryFilter}`,
        headers: ['Peringkat', 'Judul Buku', 'Penulis', 'Kategori', 'Total Dipinjam', 'Rating Rata-Rata', 'Ulasan'],
        rows: sorted.map((b, idx) => [
          idx + 1,
          b.title,
          b.author,
          b.category,
          b.borrowCount,
          b.averageRating > 0 ? b.averageRating.toFixed(1) : '—',
          b.reviewCount,
        ]),
        summaryMetrics: [
          { label: 'Judul Dianalisis', value: sorted.length },
          {
            label: 'Total Sirkulasi Pinjam',
            value: sorted.reduce((acc, b) => acc + b.borrowCount, 0),
          },
        ],
      };
    }

    case 'summary': {
      const catCounts = new Map<string, { titles: number; copies: number; borrows: number }>();
      for (const b of books) {
        const cur = catCounts.get(b.category) || { titles: 0, copies: 0, borrows: 0 };
        cur.titles += 1;
        cur.copies += b.totalCopies;
        cur.borrows += b.borrowCount;
        catCounts.set(b.category, cur);
      }
      return {
        title: 'Ringkasan Statistik Aktivitas Perpustakaan',
        subtitle: rangeLabel,
        headers: ['Kategori Koleksi', 'Jumlah Judul', 'Total Eksemplar', 'Akumulasi Peminjaman'],
        rows: Array.from(catCounts.entries()).map(([cat, stats]) => [
          cat,
          stats.titles,
          stats.copies,
          stats.borrows,
        ]),
        summaryMetrics: [
          { label: 'Total Koleksi', value: books.length },
          { label: 'Total Anggota', value: members.filter((m) => m.role === 'member').length },
          { label: 'Total Transaksi', value: transactions.length },
        ],
      };
    }
  }
}

export function downloadReportPdf(report: ReportTableData): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFillColor(91, 62, 109);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 64, 'F');

  doc.setTextColor(250, 248, 252);
  doc.setFontSize(16);
  doc.text('PATH LIBRARY — LAPORAN PERPUSTAKAAN', 40, 30);
  doc.setFontSize(10);
  doc.text(`${report.title} (${report.subtitle})`, 40, 48);

  doc.setTextColor(31, 23, 38);
  doc.setFontSize(9);
  const summaryLine = report.summaryMetrics.map((m) => `${m.label}: ${m.value}`).join('   |   ');
  doc.text(
    `${summaryLine}   |   Dicetak: ${new Date().toLocaleDateString('id-ID')}`,
    40,
    84
  );

  autoTable(doc, {
    startY: 98,
    head: [report.headers],
    body: report.rows.map((r) => r.map(String)),
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [31, 23, 38],
    },
    headStyles: {
      fillColor: [91, 62, 109],
      textColor: [250, 248, 252],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [239, 233, 244],
    },
  });

  const slug = report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`${slug}.pdf`);
}

export function downloadReportExcel(report: ReportTableData): void {
  const wb = XLSX.utils.book_new();

  const detailSheetData = [
    [report.title],
    [report.subtitle],
    [`Dicetak: ${new Date().toLocaleString('id-ID')}`],
    [],
    report.headers,
    ...report.rows,
  ];
  const detailSheet = XLSX.utils.aoa_to_sheet(detailSheetData);
  XLSX.utils.book_append_sheet(wb, detailSheet, 'Data Laporan');

  const summarySheetData = [
    ['Ringkasan Metrik', 'Nilai'],
    ...report.summaryMetrics.map((m) => [m.label, m.value]),
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summarySheetData);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Ringkasan');

  const slug = report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  XLSX.writeFile(wb, `${slug}.xlsx`);
}
