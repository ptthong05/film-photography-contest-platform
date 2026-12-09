import type { ParticipantResult } from '../types/participantResult';
import { request } from './apiClient';

/** Kết quả chính thức của thí sinh đang đăng nhập: chỉ các cuộc thi đã công bố, giám khảo ẩn danh */
export const participantResultService = {
  getMyResults: () => request<ParticipantResult[]>('/participant/me/results'),
};
