import type { Contest } from '../types/contest';
import { readContestSettings } from '../app/organizer/components/contestManagementStorage';
import { formatDate } from '../utils/formatDate';
import { getAllUnifiedContests } from './contestSyncService';

export interface ParticipantContest {
  id: string;
  title: string;
  category: string;
  dateRange: string;
  startDate: string;
  endDate: string;
  participantsCount: number;
  submissionsCount: number;
  bannerUrl: string;
  status: 'Đang diễn ra' | 'Sắp diễn ra' | 'Đã kết thúc';
  rawStatus: 'ONGOING' | 'UPCOMING' | 'ENDED';
  description: string;
  rules: string[];
  prizes: {
    first: string;
    second: string;
    third: string;
    consolation: string;
  };
  prizesList: { name: string; reward: string }[];
  judgeNames: string[];
  technicalRequirements: string;
  judgingCriteria: string[];
  organizer: string;
}

const DEFAULT_RULES = [
  'Tác phẩm bắt buộc phải được chụp bằng máy ảnh phim analog (35mm, 120mm, Large Format).',
  'Không chấp nhận ảnh kỹ thuật số (Digital) hoặc ảnh giả lập phim qua phần mềm chỉnh sửa.',
  'Mỗi thí sinh được gửi tối đa 05 tác phẩm dự thi kèm theo thông tin Metadata cuộn phim rõ ràng.',
  'Ban tổ chức có quyền yêu cầu thí sinh gửi âm bản gốc (Negative/Slide) để xác thực nếu lọt vào vòng chung khảo.',
];

const DEFAULT_CRITERIA = [
  'Bố cục và góc nhìn nghệ thuật (25%)',
  'Xử lý ánh sáng và độ tương phản tự nhiên (25%)',
  'Nội dung thông điệp truyền tải (25%)',
  'Kỹ thuật tráng scan và độ tinh xảo hạt film (25%)',
];

const DEFAULT_BANNER_URL = 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?q=85&w=1000&auto=format&fit=crop';

export function toParticipantContest(contest: Contest): ParticipantContest {
  const settings = readContestSettings(contest.id);
  const judgeNames = settings?.judgeNames ?? contest.judgeNames ?? [];

  let statusVi: 'Đang diễn ra' | 'Sắp diễn ra' | 'Đã kết thúc' = 'Đang diễn ra';
  if (contest.status === 'UPCOMING') statusVi = 'Sắp diễn ra';
  else if (contest.status === 'ENDED') statusVi = 'Đã kết thúc';

  const pList = contest.prizes && contest.prizes.length > 0
    ? contest.prizes
    : [
        { name: 'Giải Nhất', reward: 'Đang cập nhật' },
        { name: 'Giải Nhì', reward: 'Đang cập nhật' },
        { name: 'Giải Ba', reward: 'Đang cập nhật' },
      ];

  const rulesSource = settings?.rules || contest.rules || '';
  const rules = rulesSource
    ? rulesSource.split('\n').map((r) => r.trim()).filter(Boolean)
    : DEFAULT_RULES;

  const criteria = settings?.criteria && settings.criteria.length > 0
    ? settings.criteria
    : (contest.criteria && contest.criteria.length > 0 ? contest.criteria : DEFAULT_CRITERIA);

  return {
    id: contest.id,
    title: contest.name || contest.title || 'Cuộc thi nhiếp ảnh phim',
    category: (contest.tags && contest.tags.length > 0 ? contest.tags.join(' • ') : 'NHIẾP ẢNH PHIM').toUpperCase(),
    dateRange: `${formatDate(contest.startDate)} - ${formatDate(contest.endDate)}`,
    startDate: contest.startDate,
    endDate: contest.endDate,
    participantsCount: contest.participantCount ?? 0,
    submissionsCount: contest.submissionCount ?? 0,
    bannerUrl: contest.image || DEFAULT_BANNER_URL,
    status: statusVi,
    rawStatus: contest.status,
    description: contest.description || 'Cuộc thi nhiếp ảnh phim truyền thống.',
    rules: rules.length > 0 ? rules : DEFAULT_RULES,
    prizes: {
      first: pList[0]?.reward || 'Đang cập nhật',
      second: pList[1]?.reward || 'Đang cập nhật',
      third: pList[2]?.reward || 'Đang cập nhật',
      consolation: pList[3]?.reward || 'Đang cập nhật',
    },
    prizesList: pList,
    judgeNames,
    technicalRequirements: 'Ảnh scan độ phân giải tối thiểu 300 DPI, định dạng JPG/TIFF không đóng khung chữ ký, giữ nguyên hạt grain và thông số quang học gốc.',
    judgingCriteria: criteria,
    organizer: contest.organizer || 'FilmContest Studio',
  };
}

export function getUnifiedParticipantContests(): ParticipantContest[] {
  return getAllUnifiedContests().map(toParticipantContest);
}
