import { request } from "./apiClient";

export interface LeaderboardEntry {
  rank: number;
  participantId: string;
  participantName: string;
  totalPoints: number;
  firstAwards: number;
  secondAwards: number;
  thirdAwards: number;
  honorableAwards: number;
  totalAwards: number;
}

export const leaderboardService = {
  getTopParticipants: (limit = 10): Promise<LeaderboardEntry[]> =>
    request<LeaderboardEntry[]>(`/leaderboard?limit=${limit}`),
};
