import { TahfidzRecord, TahfidzTarget } from '../types';

export interface SurahInfo {
  number: number;
  name: string;
  ayahCount: number;
  defaultJuz: number;
}

export const QURAN_TOTAL_AYAHS = 6236;
export const AYAHS_PER_JUZ_AVG = QURAN_TOTAL_AYAHS / 30; // ~207.87

export const QURAN_SURAHS: SurahInfo[] = [
  { number: 1, name: 'Al-Fatihah', ayahCount: 7, defaultJuz: 1 },
  { number: 2, name: 'Al-Baqarah', ayahCount: 286, defaultJuz: 1 },
  { number: 3, name: 'Ali \'Imran', ayahCount: 200, defaultJuz: 3 },
  { number: 4, name: 'An-Nisa\'', ayahCount: 176, defaultJuz: 4 },
  { number: 5, name: 'Al-Ma\'idah', ayahCount: 120, defaultJuz: 6 },
  { number: 6, name: 'Al-An\'am', ayahCount: 165, defaultJuz: 7 },
  { number: 7, name: 'Al-A\'raf', ayahCount: 206, defaultJuz: 8 },
  { number: 8, name: 'Al-Anfal', ayahCount: 75, defaultJuz: 9 },
  { number: 9, name: 'At-Taubah', ayahCount: 129, defaultJuz: 10 },
  { number: 10, name: 'Yunus', ayahCount: 109, defaultJuz: 11 },
  { number: 11, name: 'Hud', ayahCount: 123, defaultJuz: 11 },
  { number: 12, name: 'Yusuf', ayahCount: 111, defaultJuz: 12 },
  { number: 13, name: 'Ar-Ra\'d', ayahCount: 43, defaultJuz: 13 },
  { number: 14, name: 'Ibrahim', ayahCount: 52, defaultJuz: 13 },
  { number: 15, name: 'Al-Hijr', ayahCount: 99, defaultJuz: 14 },
  { number: 16, name: 'An-Nahl', ayahCount: 128, defaultJuz: 14 },
  { number: 17, name: 'Al-Isra\'', ayahCount: 111, defaultJuz: 15 },
  { number: 18, name: 'Al-Kahf', ayahCount: 110, defaultJuz: 15 },
  { number: 19, name: 'Maryam', ayahCount: 98, defaultJuz: 16 },
  { number: 20, name: 'Taha', ayahCount: 135, defaultJuz: 16 },
  { number: 21, name: 'Al-Anbiya\'', ayahCount: 112, defaultJuz: 17 },
  { number: 22, name: 'Al-Hajj', ayahCount: 78, defaultJuz: 17 },
  { number: 23, name: 'Al-Mu\'minun', ayahCount: 118, defaultJuz: 18 },
  { number: 24, name: 'An-Nur', ayahCount: 64, defaultJuz: 18 },
  { number: 25, name: 'Al-Furqan', ayahCount: 77, defaultJuz: 18 },
  { number: 26, name: 'Asy-Syu\'ara\'', ayahCount: 227, defaultJuz: 19 },
  { number: 27, name: 'An-Naml', ayahCount: 93, defaultJuz: 19 },
  { number: 28, name: 'Al-Qasas', ayahCount: 88, defaultJuz: 20 },
  { number: 29, name: 'Al-\'Ankabut', ayahCount: 69, defaultJuz: 20 },
  { number: 30, name: 'Ar-Rum', ayahCount: 60, defaultJuz: 21 },
  { number: 31, name: 'Luqman', ayahCount: 34, defaultJuz: 21 },
  { number: 32, name: 'As-Sajdah', ayahCount: 30, defaultJuz: 21 },
  { number: 33, name: 'Al-Ahzab', ayahCount: 73, defaultJuz: 21 },
  { number: 34, name: 'Saba\'', ayahCount: 54, defaultJuz: 22 },
  { number: 35, name: 'Fatir', ayahCount: 45, defaultJuz: 22 },
  { number: 36, name: 'Yasin', ayahCount: 83, defaultJuz: 22 },
  { number: 37, name: 'As-Saffat', ayahCount: 182, defaultJuz: 23 },
  { number: 38, name: 'Sad', ayahCount: 88, defaultJuz: 23 },
  { number: 39, name: 'Az-Zumar', ayahCount: 75, defaultJuz: 23 },
  { number: 40, name: 'Gafir', ayahCount: 85, defaultJuz: 24 },
  { number: 41, name: 'Fussilat', ayahCount: 54, defaultJuz: 24 },
  { number: 42, name: 'Asy-Syura', ayahCount: 53, defaultJuz: 25 },
  { number: 43, name: 'Az-Zukhruf', ayahCount: 89, defaultJuz: 25 },
  { number: 44, name: 'Ad-Dukhan', ayahCount: 59, defaultJuz: 25 },
  { number: 45, name: 'Al-Jasiyah', ayahCount: 37, defaultJuz: 25 },
  { number: 46, name: 'Al-Ahqaf', ayahCount: 35, defaultJuz: 26 },
  { number: 47, name: 'Muhammad', ayahCount: 38, defaultJuz: 26 },
  { number: 48, name: 'Al-Fath', ayahCount: 29, defaultJuz: 26 },
  { number: 49, name: 'Al-Hujurat', ayahCount: 18, defaultJuz: 26 },
  { number: 50, name: 'Qaf', ayahCount: 45, defaultJuz: 26 },
  { number: 51, name: 'Az-Zariyat', ayahCount: 60, defaultJuz: 26 },
  { number: 52, name: 'At-Tur', ayahCount: 49, defaultJuz: 27 },
  { number: 53, name: 'An-Najm', ayahCount: 62, defaultJuz: 27 },
  { number: 54, name: 'Al-Qamar', ayahCount: 55, defaultJuz: 27 },
  { number: 55, name: 'Ar-Rahman', ayahCount: 78, defaultJuz: 27 },
  { number: 56, name: 'Al-Waqi\'ah', ayahCount: 96, defaultJuz: 27 },
  { number: 57, name: 'Al-Hadid', ayahCount: 29, defaultJuz: 27 },
  { number: 58, name: 'Al-Mujadalah', ayahCount: 22, defaultJuz: 28 },
  { number: 59, name: 'Al-Hasyr', ayahCount: 24, defaultJuz: 28 },
  { number: 60, name: 'Al-Mumtahanah', ayahCount: 13, defaultJuz: 28 },
  { number: 61, name: 'As-Saff', ayahCount: 14, defaultJuz: 28 },
  { number: 62, name: 'Al-Jumu\'ah', ayahCount: 11, defaultJuz: 28 },
  { number: 63, name: 'Al-Munafiqun', ayahCount: 11, defaultJuz: 28 },
  { number: 64, name: 'At-Tagabun', ayahCount: 18, defaultJuz: 28 },
  { number: 65, name: 'At-Talaq', ayahCount: 12, defaultJuz: 28 },
  { number: 66, name: 'At-Tahrim', ayahCount: 12, defaultJuz: 28 },
  { number: 67, name: 'Al-Mulk', ayahCount: 30, defaultJuz: 29 },
  { number: 68, name: 'Al-Qalam', ayahCount: 52, defaultJuz: 29 },
  { number: 69, name: 'Al-Haqqah', ayahCount: 52, defaultJuz: 29 },
  { number: 70, name: 'Al-Ma\'arij', ayahCount: 44, defaultJuz: 29 },
  { number: 71, name: 'Nuh', ayahCount: 28, defaultJuz: 29 },
  { number: 72, name: 'Al-Jinn', ayahCount: 28, defaultJuz: 29 },
  { number: 73, name: 'Al-Muzzammil', ayahCount: 20, defaultJuz: 29 },
  { number: 74, name: 'Al-Muddassir', ayahCount: 56, defaultJuz: 29 },
  { number: 75, name: 'Al-Qiyamah', ayahCount: 40, defaultJuz: 29 },
  { number: 76, name: 'Al-Insan', ayahCount: 31, defaultJuz: 29 },
  { number: 77, name: 'Al-Mursalat', ayahCount: 50, defaultJuz: 29 },
  { number: 78, name: 'An-Naba\'', ayahCount: 40, defaultJuz: 30 },
  { number: 79, name: 'An-Nazi\'at', ayahCount: 46, defaultJuz: 30 },
  { number: 80, name: '\'Abasa', ayahCount: 42, defaultJuz: 30 },
  { number: 81, name: 'At-Takwir', ayahCount: 29, defaultJuz: 30 },
  { number: 82, name: 'Al-Infitar', ayahCount: 19, defaultJuz: 30 },
  { number: 83, name: 'Al-Mutaffifin', ayahCount: 36, defaultJuz: 30 },
  { number: 84, name: 'Al-Insyiqaq', ayahCount: 25, defaultJuz: 30 },
  { number: 85, name: 'Al-Buruj', ayahCount: 22, defaultJuz: 30 },
  { number: 86, name: 'At-Tariq', ayahCount: 17, defaultJuz: 30 },
  { number: 87, name: 'Al-A\'la', ayahCount: 19, defaultJuz: 30 },
  { number: 88, name: 'Al-Gasyiyah', ayahCount: 26, defaultJuz: 30 },
  { number: 89, name: 'Al-Fajr', ayahCount: 30, defaultJuz: 30 },
  { number: 90, name: 'Al-Balad', ayahCount: 20, defaultJuz: 30 },
  { number: 91, name: 'Asy-Syams', ayahCount: 15, defaultJuz: 30 },
  { number: 92, name: 'Al-Lail', ayahCount: 21, defaultJuz: 30 },
  { number: 93, name: 'Ad-Duha', ayahCount: 11, defaultJuz: 30 },
  { number: 94, name: 'Asy-Syarh', ayahCount: 8, defaultJuz: 30 },
  { number: 95, name: 'At-Tin', ayahCount: 8, defaultJuz: 30 },
  { number: 96, name: 'Al-\'Alaq', ayahCount: 19, defaultJuz: 30 },
  { number: 97, name: 'Al-Qadr', ayahCount: 5, defaultJuz: 30 },
  { number: 98, name: 'Al-Bayyinah', ayahCount: 8, defaultJuz: 30 },
  { number: 99, name: 'Az-Zalzalah', ayahCount: 8, defaultJuz: 30 },
  { number: 100, name: 'Al-\'Adiyat', ayahCount: 11, defaultJuz: 30 },
  { number: 101, name: 'Al-Qari\'ah', ayahCount: 11, defaultJuz: 30 },
  { number: 102, name: 'At-Takasur', ayahCount: 8, defaultJuz: 30 },
  { number: 103, name: 'Al-\'Asr', ayahCount: 3, defaultJuz: 30 },
  { number: 104, name: 'Al-Humazah', ayahCount: 9, defaultJuz: 30 },
  { number: 105, name: 'Al-Fil', ayahCount: 5, defaultJuz: 30 },
  { number: 106, name: 'Quraisy', ayahCount: 4, defaultJuz: 30 },
  { number: 107, name: 'Al-Ma\'un', ayahCount: 7, defaultJuz: 30 },
  { number: 108, name: 'Al-Kausar', ayahCount: 3, defaultJuz: 30 },
  { number: 109, name: 'Al-Kafirun', ayahCount: 6, defaultJuz: 30 },
  { number: 110, name: 'An-Nasr', ayahCount: 3, defaultJuz: 30 },
  { number: 111, name: 'Al-Lahab', ayahCount: 5, defaultJuz: 30 },
  { number: 112, name: 'Al-Ikhlas', ayahCount: 4, defaultJuz: 30 },
  { number: 113, name: 'Al-Falaq', ayahCount: 5, defaultJuz: 30 },
  { number: 114, name: 'An-Nas', ayahCount: 6, defaultJuz: 30 },
];

export const SURAH_MAP: Record<number, SurahInfo> = Object.fromEntries(
  QURAN_SURAHS.map((s) => [s.number, s])
);

export interface StudentTahfidzSummary {
  uniqueAyahs: number;
  completedSurahsCount: number;
  touchedSurahsCount: number;
  juzEquivalent: number;
  murajaahSessions: number;
  ziyadahSessions: number;
  lastDepositDate: string | null;
  target: TahfidzTarget | null;
  targetProgressPct: number;
  reachedTarget: boolean;
}

/**
 * Menghitung capaian hafalan unik (tanpa penghitungan ganda) dari setoran tervalidasi.
 */
export function computeStudentTahfidzSummary(
  studentId: string,
  institutionId: string,
  classId: string,
  records: TahfidzRecord[],
  targets: TahfidzTarget[]
): StudentTahfidzSummary {
  const studentRecords = records.filter((r) => r.studentId === studentId);
  const ayahSetBySurah = new Map<number, Set<number>>();
  let murajaahSessions = 0;
  let ziyadahSessions = 0;
  let lastDepositDate: string | null = null;

  for (const rec of studentRecords) {
    if (!lastDepositDate || rec.depositDate > lastDepositDate) {
      lastDepositDate = rec.depositDate;
    }
    if (rec.activityType === 'murajaah') {
      murajaahSessions += 1;
      continue;
    }
    if (rec.achievementStatus !== 'tervalidasi') {
      continue;
    }
    ziyadahSessions += 1;
    const surahInfo = SURAH_MAP[rec.surahNumber];
    if (!surahInfo) continue;
    const start = Math.max(1, rec.ayahStart);
    const end = Math.min(surahInfo.ayahCount, rec.ayahEnd);
    let set = ayahSetBySurah.get(rec.surahNumber);
    if (!set) {
      set = new Set<number>();
      ayahSetBySurah.set(rec.surahNumber, set);
    }
    for (let ayah = start; ayah <= end; ayah++) {
      set.add(ayah);
    }
  }

  let uniqueAyahs = 0;
  let completedSurahsCount = 0;
  for (const [surahNum, ayahs] of ayahSetBySurah.entries()) {
    uniqueAyahs += ayahs.size;
    const info = SURAH_MAP[surahNum];
    if (info && ayahs.size >= info.ayahCount) {
      completedSurahsCount += 1;
    }
  }

  // Pilih target spesifik kelas terlebih dahulu, jika tidak ada gunakan target lembaga
  const classTarget = targets.find(
    (t) => t.institutionId === institutionId && t.classId === classId
  );
  const instTarget = targets.find(
    (t) => t.institutionId === institutionId && (!t.classId || t.classId === 'all')
  );
  const target = classTarget || instTarget || null;

  const targetAyat = target?.targetAyatCount || 0;
  const targetProgressPct =
    targetAyat > 0 ? Math.min(100, Math.round((uniqueAyahs / targetAyat) * 100)) : 0;
  const reachedTarget = targetAyat > 0 ? uniqueAyahs >= targetAyat : false;

  return {
    uniqueAyahs,
    completedSurahsCount,
    touchedSurahsCount: ayahSetBySurah.size,
    juzEquivalent: Number((uniqueAyahs / AYAHS_PER_JUZ_AVG).toFixed(2)),
    murajaahSessions,
    ziyadahSessions,
    lastDepositDate,
    target,
    targetProgressPct,
    reachedTarget,
  };
}
