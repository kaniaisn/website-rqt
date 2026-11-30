import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { INSTITUTION_NAME_MAP, InstitutionScope } from '../types';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n || 0);
}

export function formatDateId(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimestampId(ts: unknown): string {
  if (!ts) return '-';
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  const d = new Date(String(ts));
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString('id-ID');
}

export function exportToExcel(
  rows: Record<string, string | number | boolean | null | undefined>[],
  fileName: string,
  sheetName = 'Data'
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${fileName}.xlsx`);
}

export function exportToCsv(
  rows: Record<string, string | number | boolean | null | undefined>[],
  fileName: string
): void {
  if (rows.length === 0) {
    const blob = new Blob(['\uFEFF'], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `${fileName}.csv`);
    return;
  }
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, `${fileName}.csv`);
}

function escapeCsvCell(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface PdfExportOptions {
  title: string;
  subtitle?: string;
  institutionScope: InstitutionScope;
  periodLabel?: string;
  columns: string[];
  rows: (string | number)[][];
  summaryLines?: { label: string; value: string }[];
  fileName: string;
  orientation?: 'portrait' | 'landscape';
}

export function exportToPdf(options: PdfExportOptions): void {
  const doc = new jsPDF({
    orientation: options.orientation || 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  // Kop Surat Rumah Qur'an Temi
  doc.setFillColor(13, 148, 136); // Tosca #0D9488
  doc.rect(14, 10, pageWidth - 28, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text("YAYASAN PENDIDIKAN RUMAH QUR'AN TEMI", 14, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(15, 118, 110);
  doc.text(INSTITUTION_NAME_MAP[options.institutionScope], 14, 24.5);

  doc.setDrawColor(200, 146, 43); // Emas #C8922B
  doc.setLineWidth(0.6);
  doc.line(14, 28, pageWidth - 14, 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(options.title, 14, 35);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const metaParts: string[] = [];
  if (options.subtitle) metaParts.push(options.subtitle);
  if (options.periodLabel) metaParts.push(`Periode: ${options.periodLabel}`);
  metaParts.push(`Dicetak: ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })}`);
  doc.text(metaParts.join('  |  '), 14, 40.5);

  autoTable(doc, {
    startY: 45,
    head: [options.columns],
    body: options.rows,
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  if (options.summaryLines && options.summaryLines.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 60;
    let y = finalY + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    for (const item of options.summaryLines) {
      doc.text(`${item.label}: ${item.value}`, 14, y);
      y += 5;
    }
  }

  doc.save(`${options.fileName}.pdf`);
}

export interface StudentReportPdfOptions {
  studentName: string;
  institutionName: string;
  institutionId: InstitutionScope;
  className: string;
  academicYearName: string;
  semester: string;
  parentName?: string;
  homeroomTeacherName?: string;
  averageScore: number;
  tahfidzAyat: number;
  juzEquivalent: number;
  achievementCount: number;
  homeroomNotes?: string;
  issuedAt: string;
  issuedByName: string;
  grades: Array<{
    subjectName: string;
    kkm: number;
    taskScore: number;
    practiceScore: number;
    examScore: number;
    finalScore: number;
    description?: string;
  }>;
  achievements: Array<{
    activityName: string;
    rankLabel: string;
    levelLabel: string;
    eventDate: string;
  }>;
}

export function exportStudentReportPdf(opts: StudentReportPdfOptions): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Kop Surat Rumah Qur'an Temi
  doc.setFillColor(13, 148, 136);
  doc.rect(14, 10, pageWidth - 28, 2.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text("YAYASAN PENDIDIKAN RUMAH QUR'AN TEMI", 14, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(15, 118, 110);
  doc.text(opts.institutionName || INSTITUTION_NAME_MAP[opts.institutionId], 14, 24.5);

  doc.setDrawColor(200, 146, 43);
  doc.setLineWidth(0.7);
  doc.line(14, 28, pageWidth - 14, 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('LAPORAN HASIL BELAJAR SISWA', 14, 36);

  // Student Metadata Block
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Nama Siswa     : ${opts.studentName}`, 14, 44);
  doc.text(`Kelas          : ${opts.className}`, 14, 49.5);
  doc.text(`Orang Tua/Wali : ${opts.parentName || '-'}`, 14, 55);

  doc.text(`Tahun Ajaran   : ${opts.academicYearName}`, 115, 44);
  doc.text(`Semester       : ${opts.semester}`, 115, 49.5);
  doc.text(`Tanggal Terbit : ${formatDateId(opts.issuedAt)}`, 115, 55);

  const predikat = (score: number) =>
    score >= 90 ? 'A (Mumtaz)' : score >= 80 ? 'B (Baik)' : score >= 70 ? 'C (Cukup)' : 'D (Bimbingan)';

  autoTable(doc, {
    startY: 61,
    head: [['No', 'Mata Pelajaran', 'KKM', 'Tugas', 'Praktik', 'Ujian', 'Akhir', 'Predikat', 'Deskripsi Perkembangan']],
    body: opts.grades.map((g, idx) => [
      idx + 1,
      g.subjectName,
      g.kkm,
      g.taskScore,
      g.practiceScore,
      g.examScore,
      g.finalScore,
      predikat(g.finalScore),
      g.description || 'Mengikuti pembelajaran dengan baik',
    ]),
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      2: { cellWidth: 11, halign: 'center' },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 13, halign: 'center' },
      5: { cellWidth: 12, halign: 'center' },
      6: { cellWidth: 13, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: 22 },
    },
    margin: { left: 14, right: 14 },
  });

  let y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 100) + 8;

  // Ringkasan Akademik & Tahfidz
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Ringkasan Capaian Semester', 14, y);
  y += 5.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Rata-Rata Nilai Akademik: ${opts.averageScore}   |   Hafalan Al-Qur'an: ${opts.tahfidzAyat} ayat (~${opts.juzEquivalent} Juz)   |   Prestasi Terpublikasi: ${opts.achievementCount}`,
    14,
    y
  );
  y += 7;

  if (opts.achievements.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Catatan Prestasi Siswa', 14, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    for (const ach of opts.achievements.slice(0, 5)) {
      doc.text(
        `- ${ach.activityName} (${ach.rankLabel}, Tingkat ${ach.levelLabel}, ${formatDateId(ach.eventDate)})`,
        16,
        y
      );
      y += 4.5;
    }
    y += 3;
  }

  // Catatan Wali Kelas / Lembaga
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Catatan Perkembangan Wali Kelas / Pembimbing:', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const noteLines = doc.splitTextToSize(
    opts.homeroomNotes || 'Ananda menunjukkan perkembangan belajar yang baik dan istiqomah dalam mengikuti kegiatan pembelajaran.',
    pageWidth - 28
  );
  doc.text(noteLines, 14, y);
  y += noteLines.length * 4.5 + 12;

  // Signature
  if (y < 260) {
    doc.setFontSize(9);
    doc.text(`Diterbitkan oleh ${opts.institutionName}`, pageWidth - 78, y);
    doc.text(opts.homeroomTeacherName ? `Wali Kelas: ${opts.homeroomTeacherName}` : 'Wali Kelas / Pembimbing', pageWidth - 78, y + 18);
    doc.setFont('helvetica', 'bold');
    doc.text(opts.issuedByName || "Pengurus Rumah Qur'an Temi", pageWidth - 78, y + 23);
  }

  const safeName = opts.studentName.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`Rapor_${safeName}_${opts.academicYearName.replace(/\//g, '-')}_${opts.semester}.pdf`);
}

export interface ImportedStudentRow {
  nis: string;
  nisGenerated?: boolean;
  nisn?: string;
  fullName: string;
  gender: 'L' | 'P';
  institutionHint?: 'tkq' | 'sdit' | 'mdtu';
  birthPlace?: string;
  birthDate?: string;
  address?: string;
  parentName?: string;
  parentPhone?: string;
  className?: string;
  entryYear?: number;
  status?: 'aktif' | 'lulus' | 'pindah' | 'nonaktif';
}

export interface ParsedStudentsResult {
  rows: ImportedStudentRow[];
  skippedRows: number;
  sheetName: string;
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[.:/\\()_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanImportedCell(val: unknown, maxLen: number): string | undefined {
  if (val === null || val === undefined) return undefined;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const iso = val.toISOString().slice(0, 10);
    return iso.slice(0, maxLen);
  }
  const str = String(val).trim();
  if (!str || str === '-' || str === '—' || str.toLowerCase() === 'null' || str.toLowerCase() === 'n/a') {
    return undefined;
  }
  return str.slice(0, maxLen);
}

function formatImportedDateCell(val: unknown): string | undefined {
  if (val === null || val === undefined) return undefined;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const yyyy = val.getFullYear();
    const mm = String(val.getMonth() + 1).padStart(2, '0');
    const dd = String(val.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  if (typeof val === 'number' && Number.isFinite(val) && val > 1000 && val < 100000) {
    // Excel serial date fallback
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  return cleanImportedCell(val, 20);
}

function parseCsvTextToMatrix(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  // Detect delimiter from first 5 lines (Indonesian Excel exports CSV with ';')
  const sample = lines.slice(0, 5).join('\n');
  const semiCount = (sample.match(/;/g) || []).length;
  const commaCount = (sample.match(/,/g) || []).length;
  const tabCount = (sample.match(/\t/g) || []).length;
  const delimiter = tabCount > semiCount && tabCount > commaCount ? '\t' : semiCount > commaCount ? ';' : ',';

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) matrix.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== '')) matrix.push(row);
  }
  return matrix;
}

const NAME_HEADER_ALIASES = new Set([
  'nama lengkap',
  'nama siswa',
  'nama santri',
  'nama',
  'full name',
  'fullname',
  'name',
  'peserta didik',
]);

const NIS_HEADER_ALIASES = new Set([
  'nis',
  'no induk',
  'nomor induk',
  'no induk siswa',
  'nomor induk siswa',
  'nis nisn',
  'id siswa',
]);

function pickHeaderValue(rowMap: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    if (k in rowMap && rowMap[k] !== '' && rowMap[k] !== undefined && rowMap[k] !== null) {
      return rowMap[k];
    }
  }
  return undefined;
}

function detectInstitutionHint(raw?: string): 'tkq' | 'sdit' | 'mdtu' | undefined {
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower.includes('tkq')) return 'tkq';
  if (lower.includes('sdit') || lower.includes('maksudi')) return 'sdit';
  if (lower.includes('mdtu') || lower.includes('qur\'ani') || lower.includes('qurani')) return 'mdtu';
  return undefined;
}

export async function parseStudentsSpreadsheet(file: File): Promise<ParsedStudentsResult> {
  const isCsv = /\.(csv|tsv|txt)$/i.test(file.name);
  let matrix: unknown[][] = [];
  let sheetName = 'CSV';

  if (isCsv) {
    const text = await file.text();
    matrix = parseCsvTextToMatrix(text);
  } else {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
    const chosenSheetName =
      workbook.SheetNames.find((name) => {
        const s = workbook.Sheets[name];
        return s && s['!ref'];
      }) || workbook.SheetNames[0];

    if (!chosenSheetName) {
      return { rows: [], skippedRows: 0, sheetName: '' };
    }
    sheetName = chosenSheetName;
    const sheet = workbook.Sheets[chosenSheetName];
    // Read both raw (to detect Date/numbers accurately) and formatted display strings
    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true });
    const textMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: false });

    matrix = rawMatrix.map((r, rIdx) =>
      r.map((cellVal, cIdx) => {
        if (cellVal instanceof Date) return cellVal;
        const textVal = textMatrix[rIdx]?.[cIdx];
        if (typeof cellVal === 'number' && typeof textVal === 'string' && textVal.trim()) {
          // Keep formatted text if it avoids scientific notation or preserves date formatting
          return textVal.includes('E+') || textVal.includes('e+') ? String(cellVal) : textVal;
        }
        return textVal !== undefined && textVal !== '' ? textVal : cellVal;
      })
    );
  }

  if (matrix.length === 0) {
    return { rows: [], skippedRows: 0, sheetName };
  }

  // Locate header row in the first 15 rows
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 15); i++) {
    const normalizedCells = matrix[i].map((c) => normalizeHeaderKey(String(c ?? '')));
    const hasName = normalizedCells.some((c) => NAME_HEADER_ALIASES.has(c));
    const hasNis = normalizedCells.some((c) => NIS_HEADER_ALIASES.has(c));
    if (hasName || hasNis) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = matrix[headerRowIdx].map((c) => normalizeHeaderKey(String(c ?? '')));
  const results: ImportedStudentRow[] = [];
  let skippedRows = 0;
  const currentYear = new Date().getFullYear();

  for (let rIdx = headerRowIdx + 1; rIdx < matrix.length; rIdx++) {
    const rawRow = matrix[rIdx];
    if (!rawRow || rawRow.every((c) => String(c ?? '').trim() === '')) continue;

    const rowMap: Record<string, unknown> = {};
    headers.forEach((h, cIdx) => {
      if (h && !(h in rowMap)) {
        rowMap[h] = rawRow[cIdx];
      }
    });

    const fullName = cleanImportedCell(
      pickHeaderValue(rowMap, [
        'nama lengkap',
        'nama siswa',
        'nama santri',
        'nama',
        'full name',
        'fullname',
        'name',
        'peserta didik',
      ]),
      150
    );

    if (!fullName || fullName.length < 2) {
      skippedRows += 1;
      continue;
    }

    const rawNis = cleanImportedCell(
      pickHeaderValue(rowMap, [
        'nis',
        'no induk',
        'nomor induk',
        'no induk siswa',
        'nomor induk siswa',
        'nis nisn',
        'id siswa',
      ]),
      40
    );

    const nisGenerated = !rawNis;
    const nis = rawNis || `NIS-${String(Date.now()).slice(-4)}-${String(rIdx + 1).padStart(3, '0')}`.slice(0, 40);

    const rawGenderVal = String(
      pickHeaderValue(rowMap, ['jenis kelamin', 'jk', 'l p', 'kelamin', 'gender', 'sex']) ?? 'L'
    )
      .trim()
      .toUpperCase();
    const gender: 'L' | 'P' =
      rawGenderVal === 'P' ||
      rawGenderVal.startsWith('P ') ||
      rawGenderVal.startsWith('PR') ||
      rawGenderVal.includes('PEREMPUAN') ||
      rawGenderVal.includes('PUTRI') ||
      rawGenderVal.includes('WANITA') ||
      rawGenderVal.includes('AKHWAT') ||
      rawGenderVal === 'F' ||
      rawGenderVal === 'FEMALE'
        ? 'P'
        : 'L';

    const rawStatus = String(
      pickHeaderValue(rowMap, ['status', 'status siswa']) ?? 'aktif'
    )
      .trim()
      .toLowerCase();
    const status: 'aktif' | 'lulus' | 'pindah' | 'nonaktif' =
      rawStatus === 'lulus'
        ? 'lulus'
        : rawStatus === 'pindah' || rawStatus === 'mutasi'
        ? 'pindah'
        : rawStatus === 'nonaktif' || rawStatus === 'tidak aktif' || rawStatus === 'keluar'
        ? 'nonaktif'
        : 'aktif';

    const entryYearNum = Number(
      String(pickHeaderValue(rowMap, ['tahun masuk', 'angkatan', 'entry year', 'entry_year']) ?? currentYear)
        .replace(/[^\d]/g, '')
        .slice(0, 4)
    );
    const entryYear =
      Number.isFinite(entryYearNum) && entryYearNum >= 1990 && entryYearNum <= 2100
        ? entryYearNum
        : currentYear;

    const institutionHint = detectInstitutionHint(
      cleanImportedCell(pickHeaderValue(rowMap, ['lembaga', 'unit', 'instansi', 'sekolah', 'institution']), 100)
    );

    results.push({
      nis,
      nisGenerated,
      nisn: cleanImportedCell(pickHeaderValue(rowMap, ['nisn']), 40),
      fullName,
      gender,
      institutionHint,
      birthPlace: cleanImportedCell(
        pickHeaderValue(rowMap, ['tempat lahir', 'tmp lahir', 'kota lahir', 'birth place']),
        80
      ),
      birthDate: formatImportedDateCell(
        pickHeaderValue(rowMap, ['tanggal lahir', 'tgl lahir', 'birth date'])
      ),
      address: cleanImportedCell(pickHeaderValue(rowMap, ['alamat', 'alamat lengkap', 'domisili', 'address']), 300),
      parentName: cleanImportedCell(
        pickHeaderValue(rowMap, [
          'nama orang tua',
          'orang tua wali',
          'orang tua',
          'nama wali',
          'wali murid',
          'wali',
          'parent name',
        ]),
        120
      ),
      parentPhone: cleanImportedCell(
        pickHeaderValue(rowMap, [
          'telepon orang tua',
          'telp orang tua',
          'no hp orang tua',
          'no hp',
          'hp',
          'no telp',
          'telepon',
          'telp',
          'no wa',
          'whatsapp',
          'wa',
          'parent phone',
        ]),
        30
      ),
      className: cleanImportedCell(
        pickHeaderValue(rowMap, ['kelas rombel', 'kelas', 'rombel', 'nama kelas', 'tingkat', 'class']),
        60
      ),
      entryYear,
      status,
    });
  }

  return { rows: results, skippedRows, sheetName };
}

export function downloadStudentImportTemplate(sampleClassName = 'Kelas 1A', institutionCode = 'SDIT'): void {
  const sampleRows = [
    {
      NIS: '2026001',
      NISN: '0123456789',
      'Nama Lengkap': 'Ahmad Fauzan',
      'Jenis Kelamin': 'L',
      Lembaga: institutionCode,
      Kelas: sampleClassName,
      'Tempat Lahir': 'Bekasi',
      'Tanggal Lahir': '2016-05-12',
      Alamat: 'Jl. Melati No. 10',
      'Nama Orang Tua': 'Bapak Hendra',
      'Telepon Orang Tua': '081234567890',
      'Tahun Masuk': new Date().getFullYear(),
      Status: 'aktif',
    },
    {
      NIS: '2026002',
      NISN: '0123456790',
      'Nama Lengkap': 'Aisyah Azzahra',
      'Jenis Kelamin': 'P',
      Lembaga: institutionCode,
      Kelas: sampleClassName,
      'Tempat Lahir': 'Bekasi',
      'Tanggal Lahir': '2016-08-20',
      Alamat: 'Jl. Kenanga No. 5',
      'Nama Orang Tua': 'Ibu Fatimah',
      'Telepon Orang Tua': '081298765432',
      'Tahun Masuk': new Date().getFullYear(),
      Status: 'aktif',
    },
  ];
  exportToExcel(sampleRows, 'Template_Impor_Siswa_RQT', 'Data Siswa');
}

