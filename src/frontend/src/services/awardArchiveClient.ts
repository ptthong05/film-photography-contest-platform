import type { PhotoDetailItem } from '../app/home/components/photosHighlight/data';
import type { PrizeRank } from '../types/judgingAdmin';
import { organizerJudgingService, type AwardArchiveRecord } from './organizerJudgingService';

export interface HomeAwardPhoto extends PhotoDetailItem {
  prizeRank: PrizeRank;
  ranking: number;
  averageScore: number;
}

const DEFAULT_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1200&q=80';

const PRIZE_LABELS: Record<PrizeRank, string> = {
  FIRST: 'Giải Nhất',
  SECOND: 'Giải Nhì',
  THIRD: 'Giải Ba',
  HONORABLE: 'Giải Khuyến khích',
};

function formatFilmStock(metadata: AwardArchiveRecord['metadata']): string {
  if (!metadata) return 'Phim 35mm';
  const brand = metadata.filmBrand?.trim() ?? '';
  const stock = metadata.filmStock?.trim() ?? '';
  if (brand && stock) {
    return stock.toLowerCase().startsWith(brand.toLowerCase()) ? stock : `${brand} ${stock}`;
  }
  return stock || brand || 'Phim 35mm';
}

export function mapAwardRecordToHomePhoto(record: AwardArchiveRecord): HomeAwardPhoto {
  const prizeLabel = PRIZE_LABELS[record.prizeRank] ?? 'Đạt giải';
  const score = Number(record.averageScore ?? 0);
  const yearStr = String(record.year || (record.publishedAt ? record.publishedAt.slice(0, 4) : new Date().getFullYear()));
  return {
    id: record.submissionId,
    title: record.title,
    author: record.authorName ?? 'Thí sinh',
    image: record.imageUrl || DEFAULT_FALLBACK_IMAGE,
    award: `${prizeLabel} · Hạng ${record.ranking}`,
    contestId: record.contestId,
    contestName: record.contestTitle,
    category: record.category || 'Nhiếp ảnh Phim',
    filmStock: formatFilmStock(record.metadata),
    camera: record.metadata?.camera || 'Máy phim Analog',
    lens: record.metadata?.lens || 'Ống kính phim',
    shutterSpeed: '1/125s',
    aperture: 'f/2.8',
    iso: record.metadata?.iso != null ? String(record.metadata.iso) : '400',
    lab: record.metadata?.developingLab || 'Lab tráng phim chuyên nghiệp',
    location: record.metadata?.shootingLocation || 'Việt Nam',
    dateTaken: record.metadata?.shootingDate || (record.publishedAt ? record.publishedAt.slice(0, 10) : yearStr),
    story: `Tác phẩm xuất sắc đạt ${prizeLabel} (Hạng #${record.ranking}, điểm trung bình ${score.toFixed(1)}/10) tại cuộc thi "${record.contestTitle}".`,
    views: 0,
    likes: 0,
    year: yearStr,
    prizeRank: record.prizeRank,
    ranking: record.ranking,
    averageScore: score,
  };
}

export async function fetchHomeAwardArchive(): Promise<HomeAwardPhoto[]> {
  const records = await organizerJudgingService.getAwardArchive();
  return records.map(mapAwardRecordToHomePhoto);
}
