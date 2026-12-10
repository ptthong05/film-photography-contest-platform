import { unifiedUserService } from "./unifiedUserService";
import { adminOperationsService } from "./adminOperationsService";
import type { Judge, Participant } from "../types/organizerUser";
import { mockRequest } from "./mockClient";

const DEFAULT_JUDGES_STORAGE_KEY = "filmcontest.organizer.default-judges.v1";

function readDefaultJudgeOverrides(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(DEFAULT_JUDGES_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, boolean>)
      : {};
  } catch {
    return {};
  }
}

function writeDefaultJudgeOverride(id: string, isDefault: boolean): void {
  if (typeof window === "undefined") return;
  try {
    const next = { ...readDefaultJudgeOverrides(), [id]: isDefault };
    window.localStorage.setItem(DEFAULT_JUDGES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export const organizerUserService = {
  getParticipants: () => {
    return mockRequest<Participant[]>(unifiedUserService.getParticipants());
  },
  getJudges: async (): Promise<Judge[]> => {
    try {
      const apiUsers = await adminOperationsService.getUsers();
      const overrides = readDefaultJudgeOverrides();
      const localMap = new Map(
        unifiedUserService.getJudges().map((item) => [item.email.toLowerCase(), item]),
      );
      return apiUsers
        .filter((user) => user.role === "JUDGE")
        .map((user): Judge => {
          const localMatch = localMap.get((user.email ?? "").toLowerCase());
          const normalizedStatus = String(user.status ?? "ACTIVE").toUpperCase();
          return {
            id: user.id,
            fullName: user.name,
            email: user.email,
            specialty: localMatch?.specialty || "Nhiếp ảnh phim & Nghệ thuật analog",
            contestCount: localMatch?.contestCount ?? 0,
            status: normalizedStatus === "LOCKED" || normalizedStatus === "SUSPENDED" ? "LOCKED" : "ACTIVE",
            isDefault: overrides[user.id] ?? localMatch?.isDefault ?? false,
          };
        });
    } catch {
      return mockRequest<Judge[]>(unifiedUserService.getJudges());
    }
  },
  setDefaultJudge: (id: string, isDefault: boolean) => {
    writeDefaultJudgeOverride(id, isDefault);
    unifiedUserService.setDefaultJudge(id, isDefault);
    return mockRequest<void>(undefined, 50);
  },
  createJudge: (judge: Judge) => {
    unifiedUserService.addUser({
      id: judge.id,
      fullName: judge.fullName,
      email: judge.email,
      role: 'JUDGE',
      specialty: judge.specialty,
      contestCount: judge.contestCount || 1,
      status: judge.status === 'LOCKED' ? 'LOCKED' : 'ACTIVE',
      isDefault: Boolean(judge.isDefault),
      joinedAt: new Date().toLocaleDateString('sv-SE'),
    });
    return mockRequest<Judge>(judge, 50);
  },
};
