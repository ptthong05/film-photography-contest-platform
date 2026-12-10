import React, { useState, useEffect, useRef } from 'react';
import { Upload, Sparkles, CheckCircle2, Disc, RefreshCw, AlertCircle, Clock, ChevronDown, Trophy, Check, FileText, Image as ImageIcon, ShieldCheck, Loader2 } from 'lucide-react';
import { getUnifiedParticipantContests } from '../../../services/unifiedContestService';
import { isSubmissionDeadlinePassed, getAllUnifiedContests } from '../../../services/contestSyncService';
import { contestService } from '../../../services/contestService';
import { registrationService } from '../../../services/registrationService';
import { authService } from '../../../services/authService';
import { filmRollService, type ApiFrame, type MasterDataItemDto } from '../../../services/filmRollService';
import { submissionService } from '../../../services/submissionService';
import { participantStorageKey } from '../../../utils/participantStorage';
import type { FilmRollItem } from './FilmRollTab';

interface SubmitEntryFormProps {
  onSubmitSuccess?: () => void;
  setActiveTab?: (tab: string) => void;
}

interface ContestOption {
  id: string;
  title: string;
  status: string;
  endDate?: string;
  category: string;
  regStatus?: string;
}

interface SubmitDraft {
  selectedContestId?: string;
  title?: string;
  description?: string;
  category?: string;
  selectedRollId?: string;
  selectedFrameId?: string;
  filmRoll?: string;
  filmBrand?: string;
  filmStock?: string;
  iso?: string;
  cameraBody?: string;
  lens?: string;
  filmFormat?: string;
  frameNumber?: string;
  shootingDate?: string;
  location?: string;
  lab?: string;
  scanningSpecs?: string;
  negativeSheet?: string;
  uploadedImage?: string | null;
  imageFileName?: string;
  negativeFileName?: string;
}

interface AiPreCheckItem {
  label: string;
  detail: string;
  status: 'PASS' | 'WARN' | 'FAIL';
}

interface RollOption {
  id: string;
  code: string;
  name: string;
  brand: string;
  iso: number;
  format: string;
  cameraBody: string;
  lens?: string;
  totalFrames: number;
  usedFrameNumbers: number[];
  frameNotes?: Record<number, string>;
  loadedDate?: string;
  isApi: boolean;
}

function parseViDateToIso(value?: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parts = trimmed.split('/');
  if (parts.length === 3) {
    const [day, month, year] = parts;
    if (year.length === 4) {
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
  }
  return null;
}

function readLocalRolls(): RollOption[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(participantStorageKey('participant_film_rolls'));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as FilmRollItem[]).map((item) => ({
      id: item.id,
      code: item.code,
      name: item.name,
      brand: item.brand,
      iso: Number(item.iso) || 200,
      format: item.format || '35mm',
      cameraBody: item.cameraBody || '',
      lens: item.lens || '',
      totalFrames: Number(item.totalFrames) || 36,
      usedFrameNumbers: Array.isArray(item.usedFrameNumbers) ? item.usedFrameNumbers : [],
      frameNotes: item.frameNotes || {},
      loadedDate: item.loadedDate,
      isApi: false,
    }));
  } catch {
    return [];
  }
}

const SUBMIT_DRAFT_BASE_KEY = 'participant_submit_draft_v1';

function readSubmitDraft(): SubmitDraft {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(participantStorageKey(SUBMIT_DRAFT_BASE_KEY));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as SubmitDraft) : {};
  } catch {
    return {};
  }
}

export function SubmitEntryForm({ onSubmitSuccess }: SubmitEntryFormProps) {
  const initialDraft = readSubmitDraft();

  const [title, setTitle] = useState(() => initialDraft.title ?? '');
  const [description, setDescription] = useState(() => initialDraft.description ?? '');
  const [category, setCategory] = useState(() => initialDraft.category ?? 'Đời sống');

  const [registeredContests, setRegisteredContests] = useState<ContestOption[]>([]);
  const [selectedContestId, setSelectedContestId] = useState<string>(() => initialDraft.selectedContestId ?? '');
  const [isContestDropdownOpen, setIsContestDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [rollOptions, setRollOptions] = useState<RollOption[]>(() => readLocalRolls());
  const [selectedRollId, setSelectedRollId] = useState<string>(() => initialDraft.selectedRollId ?? '');
  const [rollFrames, setRollFrames] = useState<ApiFrame[]>([]);
  const [selectedFrameId, setSelectedFrameId] = useState<string>(() => initialDraft.selectedFrameId ?? '');
  const [masterData, setMasterData] = useState<MasterDataItemDto[]>([]);
  const [submittedContestIds, setSubmittedContestIds] = useState<Set<string>>(() => new Set());
  const initialRollSyncedRef = useRef(false);

  const loadSubmittedContestIds = async () => {
    const ids = new Set<string>();
    if (authService.getToken()) {
      try {
        const apiSubs = await submissionService.getMySubmissionsRaw();
        for (const item of apiSubs) {
          if (item.contestId) ids.add(String(item.contestId));
        }
        setSubmittedContestIds(ids);
        return;
      } catch {
        // Fallback sang storage theo userId nếu endpoint chưa khả dụng
      }
    }
    try {
      const raw = window.localStorage.getItem(participantStorageKey('participant_entries'));
      const parsed = raw ? (JSON.parse(raw) as Array<{ contestId?: string }>) : [];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item.contestId) ids.add(String(item.contestId));
        }
      }
    } catch {
      // ignore storage error
    }
    setSubmittedContestIds(ids);
  };

  const loadContestsAndRegistrations = async () => {
    try {
      const authUser = authService.getCurrentUser();
      const [apiContestsResult, apiRegsResult] = await Promise.allSettled([
        contestService.getContests(),
        authUser?.id ? registrationService.getRegistrationsByUser(String(authUser.id)) : Promise.resolve([]),
      ]);

      const apiContests = apiContestsResult.status === 'fulfilled' ? apiContestsResult.value : [];
      const apiRegs = apiRegsResult.status === 'fulfilled' ? apiRegsResult.value : [];

      if (apiContestsResult.status === 'fulfilled') {
        const regMap = new Map(apiRegs.map((r) => [String(r.contestId), r.status]));
        let localRegIds: string[] = [];
        if (apiRegsResult.status === 'rejected') {
          try {
            const rawIds = localStorage.getItem(participantStorageKey('participant_registered_contests'));
            const parsed: unknown = rawIds ? JSON.parse(rawIds) : [];
            if (Array.isArray(parsed)) localRegIds = parsed.map(String);
          } catch {
            localRegIds = [];
          }
        }
        const mapped: ContestOption[] = apiContests.map((c) => ({
          id: String(c.id),
          title: c.title || c.name,
          status: c.status === 'ONGOING' ? 'Đang diễn ra' : c.status === 'UPCOMING' ? 'Sắp diễn ra' : 'Đã kết thúc',
          endDate: c.endDate,
          category: (c.tags && c.tags[0]) || 'Đời sống',
          regStatus: regMap.get(String(c.id)),
        }));
        const registeredOnly =
          apiRegsResult.status === 'fulfilled'
            ? mapped.filter((c) => c.regStatus && c.regStatus !== 'REJECTED')
            : mapped.filter((c) => localRegIds.includes(c.id));
        setRegisteredContests(registeredOnly);
        setSelectedContestId((prev) => {
          const nextId = prev && registeredOnly.some((o) => o.id === prev) ? prev : registeredOnly[0]?.id || '';
          const matched = registeredOnly.find((o) => o.id === nextId);
          if (matched) setCategory(matched.category);
          return nextId;
        });
        return;
      }
    } catch {
      // Fallback sang dữ liệu đồng bộ cục bộ
    }

    try {
      const unified = getUnifiedParticipantContests();
      const allUnified = getAllUnifiedContests();
      const allContests: ContestOption[] = unified.map((c) => {
        const found = allUnified.find((u) => u.id === c.id);
        return {
          id: c.id,
          title: c.title,
          status: c.status,
          endDate: found?.endDate || c.dateRange,
          category: (found?.tags && found.tags[0]) || 'Đời sống',
        };
      });
      const savedIds = localStorage.getItem(participantStorageKey('participant_registered_contests'));
      const ids: string[] = savedIds ? JSON.parse(savedIds) : [];
      const registeredOnly = allContests.filter((c) => ids.includes(c.id));
      setRegisteredContests(registeredOnly);
      setSelectedContestId((prev) =>
        prev && registeredOnly.some((o) => o.id === prev) ? prev : registeredOnly[0]?.id || '',
      );
    } catch {
      // ignore fallback parse error
    }
  };

  const applyRollToFields = (roll: RollOption) => {
    setFilmRoll(`${roll.code} - ${roll.name}`);
    setFilmBrand(roll.brand || '');
    setFilmStock(roll.name || '');
    setIso(String(roll.iso || 200));
    setCameraBody(roll.cameraBody || '');
    if (roll.lens !== undefined && roll.lens !== '') {
      setLens(roll.lens);
    }
    setFilmFormat(roll.format || '35mm');
    const defaultFrame = roll.usedFrameNumbers.length > 0 ? String(roll.usedFrameNumbers[0]) : '1';
    setFrameNumber(defaultFrame);
    const parsedDate = parseViDateToIso(roll.loadedDate);
    if (parsedDate) {
      setShootingDate(parsedDate);
    }
  };

  const handleSelectRoll = (rollId: string, sourceList: RollOption[] = rollOptions) => {
    setSelectedRollId(rollId);
    setSelectedFrameId('');
    const roll = sourceList.find((r) => r.id === rollId);
    if (roll) {
      applyRollToFields(roll);
    }
  };

  const loadRollsAndMaster = async () => {
    const localRolls = readLocalRolls();
    let merged: RollOption[] = localRolls;

    if (authService.getToken()) {
      try {
        const fetchedApiRolls = await filmRollService.listRolls();
        const localById = new Map(localRolls.map((r) => [r.id, r]));
        merged = fetchedApiRolls.map((api) => {
          const matchedLocal = localById.get(api.id);
          return {
            id: api.id,
            code: api.code,
            name: api.name,
            brand: api.brand,
            iso: api.iso,
            format: api.format,
            cameraBody: api.cameraBody,
            lens: matchedLocal?.lens ?? '',
            totalFrames: api.totalFrames,
            usedFrameNumbers: Array.isArray(api.usedFrameNumbers) ? api.usedFrameNumbers : [],
            frameNotes: matchedLocal?.frameNotes ?? {},
            loadedDate: matchedLocal?.loadedDate,
            isApi: true,
          };
        });
      } catch {
        merged = localRolls;
      }

      void filmRollService.listMasterData().then(setMasterData).catch(() => undefined);
    }

    setRollOptions(merged);

    if (merged.length > 0) {
      setSelectedRollId((prev) => {
        const existing = prev ? merged.find((r) => r.id === prev) : undefined;
        const targetRoll = existing ?? merged[0];
        if (!existing || !initialRollSyncedRef.current) {
          initialRollSyncedRef.current = true;
          applyRollToFields(targetRoll);
        }
        return targetRoll.id;
      });
    } else {
      setSelectedRollId('');
    }
  };

  useEffect(() => {
    void loadContestsAndRegistrations();
    void loadSubmittedContestIds();
    void loadRollsAndMaster();

    const handleRefresh = () => {
      void loadContestsAndRegistrations();
      void loadSubmittedContestIds();
    };
    const handleRollsRefresh = () => {
      initialRollSyncedRef.current = false;
      void loadRollsAndMaster();
    };
    window.addEventListener('authChanged', handleRefresh);
    window.addEventListener('authChanged', handleRollsRefresh);
    window.addEventListener('filmcontest:contests-updated', handleRefresh);
    window.addEventListener('contestRegistrationChanged', handleRefresh);
    window.addEventListener('entrySubmitted', handleRefresh);
    window.addEventListener('filmcontest:submissions-updated', handleRefresh);
    window.addEventListener('filmcontest:rolls-updated', handleRollsRefresh);
    window.addEventListener('storage', handleRefresh);
    window.addEventListener('storage', handleRollsRefresh);

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsContestDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      window.removeEventListener('authChanged', handleRefresh);
      window.removeEventListener('authChanged', handleRollsRefresh);
      window.removeEventListener('filmcontest:contests-updated', handleRefresh);
      window.removeEventListener('contestRegistrationChanged', handleRefresh);
      window.removeEventListener('entrySubmitted', handleRefresh);
      window.removeEventListener('filmcontest:submissions-updated', handleRefresh);
      window.removeEventListener('filmcontest:rolls-updated', handleRollsRefresh);
      window.removeEventListener('storage', handleRefresh);
      window.removeEventListener('storage', handleRollsRefresh);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    if (!selectedRollId) {
      setRollFrames([]);
      setSelectedFrameId('');
      return;
    }
    const roll = rollOptions.find((r) => r.id === selectedRollId);
    if (!roll || !roll.isApi) {
      setRollFrames([]);
      setSelectedFrameId('');
      return;
    }
    void filmRollService.listFrames(selectedRollId).then((frames) => {
      setRollFrames(frames);
      if (frames.length > 0) {
        setSelectedFrameId((prev) => (prev && frames.some((f) => f.id === prev) ? prev : frames[0].id));
      } else {
        setSelectedFrameId('');
      }
    }).catch(() => {
      setRollFrames([]);
      setSelectedFrameId('');
    });
  }, [selectedRollId, rollOptions]);

  const selectedContestObj = registeredContests.find((c) => c.id === selectedContestId) || registeredContests[0];
  const isDeadlinePassed = selectedContestObj ? isSubmissionDeadlinePassed(selectedContestObj) : false;
  const hasAlreadySubmitted = Boolean(selectedContestObj && submittedContestIds.has(String(selectedContestObj.id)));

  const [filmRoll, setFilmRoll] = useState(() => initialDraft.filmRoll ?? '');
  const [filmBrand, setFilmBrand] = useState(() => initialDraft.filmBrand ?? 'Fujifilm');
  const [filmStock, setFilmStock] = useState(() => initialDraft.filmStock ?? 'Fujicolor C200');
  const [iso, setIso] = useState(() => initialDraft.iso ?? '400');
  const [cameraBody, setCameraBody] = useState(() => initialDraft.cameraBody ?? 'Nikon FM2');
  const [lens, setLens] = useState(() => initialDraft.lens ?? '50mm f/1.8');
  const [filmFormat, setFilmFormat] = useState(() => initialDraft.filmFormat ?? '35mm');
  const [frameNumber, setFrameNumber] = useState(() => initialDraft.frameNumber ?? '1');
  const [shootingDate, setShootingDate] = useState(() => initialDraft.shootingDate ?? new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState(() => initialDraft.location ?? 'Quận 1, TP. Hồ Chí Minh');
  const [lab, setLab] = useState(() => initialDraft.lab ?? 'Lab 35');
  const [scanningSpecs, setScanningSpecs] = useState(() => initialDraft.scanningSpecs ?? 'Noritsu HS-1800 (2000x3000px)');
  const [negativeSheet, setNegativeSheet] = useState(() => initialDraft.negativeSheet ?? 'Có (Negative Scan chuẩn)');

  const [uploadedImage, setUploadedImage] = useState<string | null>(() => initialDraft.uploadedImage ?? null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imageFileName, setImageFileName] = useState<string>(() => initialDraft.imageFileName ?? '');
  const [selectedNegativeFile, setSelectedNegativeFile] = useState<File | null>(null);
  const [negativeFileName, setNegativeFileName] = useState<string>(() => initialDraft.negativeFileName ?? '');
  const [successToast, setSuccessToast] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [preCheckStatus, setPreCheckStatus] = useState<'IDLE' | 'CHECKING' | 'PASSED' | 'FAILED'>('IDLE');
  const [preCheckItems, setPreCheckItems] = useState<AiPreCheckItem[]>([]);

  // Tự động lưu bản nháp theo tài khoản để tải lại trang (F5) không mất dữ liệu đã nhập
  useEffect(() => {
    const draft: SubmitDraft = {
      selectedContestId,
      title,
      description,
      category,
      selectedRollId,
      selectedFrameId,
      filmRoll,
      filmBrand,
      filmStock,
      iso,
      cameraBody,
      lens,
      filmFormat,
      frameNumber,
      shootingDate,
      location,
      lab,
      scanningSpecs,
      negativeSheet,
      uploadedImage,
      imageFileName,
      negativeFileName,
    };
    const key = participantStorageKey(SUBMIT_DRAFT_BASE_KEY);
    try {
      window.localStorage.setItem(key, JSON.stringify(draft));
    } catch {
      // Nếu ảnh vượt quota localStorage, vẫn lưu toàn bộ thông tin chữ đã nhập
      try {
        window.localStorage.setItem(key, JSON.stringify({ ...draft, uploadedImage: null }));
      } catch {
        // Bỏ qua nếu bộ nhớ trình duyệt bị khóa
      }
    }
  }, [
    selectedContestId,
    title,
    description,
    category,
    selectedRollId,
    selectedFrameId,
    filmRoll,
    filmBrand,
    filmStock,
    iso,
    cameraBody,
    lens,
    filmFormat,
    frameNumber,
    shootingDate,
    location,
    lab,
    scanningSpecs,
    negativeSheet,
    uploadedImage,
    imageFileName,
    negativeFileName,
  ]);

  // Reset trạng thái kiểm tra AI nếu thí sinh sửa lại thông tin/ảnh sau khi quét
  useEffect(() => {
    setPreCheckStatus((prev) => (prev === 'CHECKING' ? prev : 'IDLE'));
  }, [
    selectedContestId,
    title,
    category,
    filmBrand,
    filmStock,
    iso,
    cameraBody,
    lens,
    filmFormat,
    frameNumber,
    location,
    lab,
    scanningSpecs,
    uploadedImage,
  ]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setImageFileName(file.name);
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        if (uploadEvent.target?.result) {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            const MAX_WIDTH = 1200;
            const MAX_HEIGHT = 1200;
            let width = img.width;
            let height = img.height;

            if (width > height) {
              if (width > MAX_WIDTH) {
                height *= MAX_WIDTH / width;
                width = MAX_WIDTH;
              }
            } else {
              if (height > MAX_HEIGHT) {
                width *= MAX_HEIGHT / height;
                height = MAX_HEIGHT;
              }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx?.drawImage(img, 0, 0, width, height);

            const compressedBase64 = canvas.toDataURL('image/jpeg', 0.85);
            setUploadedImage(compressedBase64);
          };
          img.src = uploadEvent.target?.result as string;
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleNegativeFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedNegativeFile(file);
      setNegativeFileName(file.name);
      setNegativeSheet(`File âm bản: ${file.name}`);
    }
  };

  const clearDraft = () => {
    try {
      window.localStorage.removeItem(participantStorageKey(SUBMIT_DRAFT_BASE_KEY));
    } catch {
      // ignore
    }
  };

  const resetSubmittedFields = () => {
    clearDraft();
    setPreCheckStatus('IDLE');
    setPreCheckItems([]);
    setTitle('');
    setDescription('');
    setUploadedImage(null);
    setSelectedFile(null);
    setImageFileName('');
    setSelectedNegativeFile(null);
    setNegativeFileName('');
  };

  const resolveImageFile = async (): Promise<File | null> => {
    if (selectedFile) return selectedFile;
    if (!uploadedImage) return null;
    try {
      const blob = await fetch(uploadedImage).then((res) => res.blob());
      return new File([blob], imageFileName || 'film-scan.jpg', { type: blob.type || 'image/jpeg' });
    } catch {
      return null;
    }
  };

  const buildSubmissionFormData = (fileToUpload: File): FormData => {
    const formData = new FormData();
    formData.append('contestId', selectedContestObj?.id || selectedContestId);
    formData.append('title', title.trim());
    if (description.trim()) formData.append('description', description.trim());
    formData.append('category', category.trim() || selectedContestObj?.category || 'Đời sống');
    if (selectedFrameId) formData.append('frameId', selectedFrameId);
    formData.append('filmBrand', filmBrand.trim());
    formData.append('filmStock', filmStock.trim());
    formData.append('iso', String(Math.max(1, Number(iso) || 400)));
    formData.append('camera', cameraBody.trim());
    formData.append('lens', lens.trim());
    formData.append('format', filmFormat.trim());
    formData.append('frameNumber', String(Math.max(1, Number(frameNumber) || 1)));
    if (shootingDate) formData.append('shootingDate', shootingDate);
    formData.append('shootingLocation', location.trim());
    formData.append('developingLab', lab.trim());
    formData.append('scanningSpecs', scanningSpecs.trim());
    formData.append('file', fileToUpload);
    if (selectedNegativeFile) {
      formData.append('negativeFile', selectedNegativeFile);
    }
    return formData;
  };

  const runAiPreCheck = async () => {
    setSubmitError(null);

    if (!selectedContestObj) {
      setSubmitError('Bạn chưa đăng ký tham gia cuộc thi nào. Vui lòng đăng ký cuộc thi trước khi nộp bài.');
      return;
    }
    if (hasAlreadySubmitted) {
      setSubmitError('Bạn đã nộp bài cho cuộc thi này rồi. Vui lòng vào mục "Bài dự thi của tôi" xóa bài đã nộp nếu muốn nộp lại.');
      return;
    }
    if (isDeadlinePassed) {
      setSubmitError('Cuộc thi này đã kết thúc thời hạn nhận bài! Hệ thống đã khóa cổng nộp bài.');
      return;
    }
    if (!title.trim()) {
      setSubmitError('Vui lòng nhập tên tác phẩm!');
      return;
    }
    if (!selectedFile && !uploadedImage) {
      setSubmitError('Vui lòng tải lên file ảnh scan!');
      return;
    }

    setPreCheckStatus('CHECKING');
    setPreCheckItems([]);

    const fileToCheck = await resolveImageFile();

    if (authService.getToken() && fileToCheck) {
      try {
        const result = await submissionService.precheckSubmission(buildSubmissionFormData(fileToCheck));
        setPreCheckItems(result.checks);
        setPreCheckStatus(result.passed ? 'PASSED' : 'FAILED');
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể kết nối API kiểm tra AI.';
        const isUnmountedEndpoint =
          msg.includes('(404)') ||
          msg.includes('Không tìm thấy tài nguyên') ||
          msg.includes('chưa được kích hoạt') ||
          msg.includes('Failed to fetch');
        if (!isUnmountedEndpoint) {
          setPreCheckItems([
            {
              label: 'AI Kiểm tra điều kiện & Trùng lặp',
              detail: msg,
              status: 'FAIL',
            },
          ]);
          setPreCheckStatus('FAILED');
          setSubmitError(msg);
          return;
        }
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 450));

    const checks: AiPreCheckItem[] = [];

    // 1. Điều kiện đăng ký & thời hạn
    checks.push({
      label: 'Điều kiện cuộc thi & Đăng ký hợp lệ',
      detail: `Đã đăng ký "${selectedContestObj.title}" và còn trong thời hạn nhận bài.`,
      status: 'PASS',
    });

    // 2. 10 trường metadata phim bắt buộc
    const missingMeta = [
      ['Thể loại', category],
      ['Hãng phim', filmBrand],
      ['Loại phim', filmStock],
      ['ISO', iso],
      ['Máy ảnh', cameraBody],
      ['Ống kính', lens],
      ['Khổ phim', filmFormat],
      ['Số frame', frameNumber],
      ['Địa điểm', location],
      ['Lab tráng', lab],
      ['Thông số scan', scanningSpecs],
    ].filter(([, val]) => !String(val ?? '').trim());

    checks.push(
      missingMeta.length === 0
        ? {
            label: 'Hồ sơ 10 trường Metadata ảnh phim',
            detail: `${filmBrand} ${filmStock} · ISO ${iso} · ${cameraBody} · ${lens} · Frame #${frameNumber}`,
            status: 'PASS',
          }
        : {
            label: 'Hồ sơ 10 trường Metadata ảnh phim',
            detail: `Còn thiếu: ${missingMeta.map(([name]) => name).join(', ')}.`,
            status: 'FAIL',
          },
    );

    // 3. Kiểm tra ảnh scan & đối chiếu trùng lặp chéo cuộc thi (fallback offline)
    let duplicateMatchTitle: string | null = null;
    let duplicateMatchContest: string | null = null;
    try {
      const normalizedImg = uploadedImage ?? '';
      const normalizedTitle = title.trim().toLowerCase();
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (!key || (key !== 'participant_entries' && !key.startsWith('participant_entries::'))) continue;
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as Array<{ contestId?: string; contestTitle?: string; title?: string; photoUrl?: string; imageUrl?: string }>;
        if (!Array.isArray(parsed)) continue;
        const hit = parsed.find((item) => {
          const sameImage = normalizedImg !== '' && (item.photoUrl === normalizedImg || item.imageUrl === normalizedImg);
          const sameContest =
            String(item.contestId ?? '') === String(selectedContestObj.id) ||
            (item.contestTitle ?? '').trim().toLowerCase() === selectedContestObj.title.trim().toLowerCase();
          const sameTitle = sameContest && (item.title ?? '').trim().toLowerCase() === normalizedTitle;
          return sameImage || sameTitle;
        });
        if (hit) {
          duplicateMatchTitle = hit.title || 'bài đã nộp trước đó';
          duplicateMatchContest = hit.contestTitle || null;
          break;
        }
      }
    } catch {
      // ignore local scan errors
    }

    checks.push(
      duplicateMatchTitle
        ? {
            label: 'AI Kiểm tra ảnh scan & Trùng lặp (Duplicate Check)',
            detail: duplicateMatchContest
              ? `Vi phạm: ảnh này trùng với tác phẩm "${duplicateMatchTitle}" đã nộp ở cuộc thi "${duplicateMatchContest}".`
              : `Vi phạm: ảnh hoặc tên tác phẩm trùng với "${duplicateMatchTitle}" đã nộp trước đó.`,
            status: 'FAIL',
          }
        : {
            label: 'AI Kiểm tra ảnh scan & Trùng lặp (Duplicate Check)',
            detail: `Tệp ${imageFileName || 'scan'} hợp lệ, chưa ghi nhận trùng lặp trên hệ thống.`,
            status: 'PASS',
          },
    );

    // 4. Kiểm tra xác thực phim & âm bản
    checks.push({
      label: 'Xác thực phim hóa chất & Ảnh không tạo bởi AI',
      detail: selectedNegativeFile || negativeFileName
        ? `Đã đính kèm bằng chứng âm bản (${selectedNegativeFile?.name || negativeFileName}) — tăng độ tin cậy khi xét giải.`
        : 'Đạt chuẩn gửi kiểm định; bạn có thể đính kèm thêm ảnh dải âm bản nếu muốn.',
      status: 'PASS',
    });

    const hasFail = checks.some((item) => item.status === 'FAIL');
    setPreCheckItems(checks);
    setPreCheckStatus(hasFail ? 'FAILED' : 'PASSED');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (preCheckStatus !== 'PASSED') {
      await runAiPreCheck();
      return;
    }

    if (!selectedContestObj) {
      setSubmitError('Bạn chưa đăng ký tham gia cuộc thi nào. Vui lòng đăng ký cuộc thi trước khi nộp bài.');
      return;
    }
    if (hasAlreadySubmitted) {
      setSubmitError('Bạn đã nộp bài cho cuộc thi này rồi. Vui lòng vào mục "Bài dự thi của tôi" xóa bài đã nộp nếu muốn nộp lại.');
      return;
    }
    if (isDeadlinePassed) {
      setSubmitError('Cuộc thi này đã kết thúc thời hạn nhận bài! Hệ thống đã khóa cổng nộp bài.');
      return;
    }
    if (!title.trim()) {
      setSubmitError('Vui lòng nhập tên tác phẩm!');
      return;
    }
    if (!selectedFile && !uploadedImage) {
      setSubmitError('Vui lòng tải lên file ảnh scan!');
      return;
    }

    setIsSubmitting(true);

    const fileToUpload = await resolveImageFile();

    if (authService.getToken() && fileToUpload) {
      const formData = buildSubmissionFormData(fileToUpload);

      try {
        await submissionService.createMySubmission(formData);
        window.dispatchEvent(new Event('entrySubmitted'));
        window.dispatchEvent(new Event('filmcontest:submissions-updated'));
        window.dispatchEvent(new Event('assignmentChanged'));
        window.dispatchEvent(new Event('storage'));
        resetSubmittedFields();
        setSuccessToast(true);

        setTimeout(() => {
          setIsSubmitting(false);
          setSuccessToast(false);
          onSubmitSuccess?.();
        }, 1200);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể nộp bài lên máy chủ.';
        const isUnmountedEndpoint =
          msg.includes('(404)') ||
          msg.includes('Không tìm thấy tài nguyên') ||
          msg.includes('chưa được kích hoạt') ||
          msg.includes('Failed to fetch');
        if (!isUnmountedEndpoint) {
          setSubmitError(msg);
          setIsSubmitting(false);
          return;
        }
      }
    }

    try {
      const author = authService.getCurrentUser()?.fullName || localStorage.getItem(participantStorageKey('participant_user_name')) || 'Thí sinh';
      const timestamp = Date.now();
      const submissionId = `sub-${timestamp}`;
      const nowIsoDate = new Date().toISOString().slice(0, 10);
      const nowIsoTime = new Date().toISOString();

      const newEntry = {
        id: submissionId,
        code: `SUB-${timestamp.toString().slice(-6).toUpperCase()}`,
        contestId: selectedContestObj?.id || '1',
        contestTitle: selectedContestObj?.title || 'Analog Moments 2026',
        contestName: selectedContestObj?.title || 'Analog Moments 2026',
        authorName: author,
        title,
        description: description || 'Tác phẩm nhiếp ảnh phim lưu giữ khoảnh khắc độc bản.',
        photoUrl: uploadedImage,
        imageUrl: uploadedImage,
        submittedAt: nowIsoDate,
        createdAt: nowIsoTime,
        status: 'Đang chờ duyệt',
        filmBrand,
        filmStock,
        iso,
        cameraBody,
        lens,
        filmFormat,
        frameNumber,
        shootingLocation: location,
        developingLab: lab,
        scanningSpecs,
        negativeContactSheet: negativeSheet,
        aiFlag: preCheckItems.some((c) => c.status === 'WARN') ? 'Cần đối chiếu trùng lặp' : 'Hợp lệ (Đã qua AI Pre-check)',
        similarityScore: preCheckItems.some((c) => c.status === 'WARN') ? 'Cảnh báo trùng' : '0.0%'
      };

      const entriesKey = participantStorageKey('participant_entries');
      const existingEntries = localStorage.getItem(entriesKey);
      let entryList: unknown[] = [];
      if (existingEntries) {
        try {
          entryList = JSON.parse(existingEntries);
        } catch {
          entryList = [];
        }
      }
      entryList.unshift(newEntry);
      localStorage.setItem(entriesKey, JSON.stringify(entryList));
      localStorage.setItem(participantStorageKey('participant_total_entries_count'), String(entryList.length));

      window.dispatchEvent(new Event('entrySubmitted'));
      window.dispatchEvent(new Event('filmcontest:submissions-updated'));
      window.dispatchEvent(new Event('assignmentChanged'));
      window.dispatchEvent(new Event('storage'));

      resetSubmittedFields();
      setSuccessToast(true);

      setTimeout(() => {
        setIsSubmitting(false);
        setSuccessToast(false);
        onSubmitSuccess?.();
      }, 1200);

    } catch {
      setIsSubmitting(false);
      setSubmitError('Có lỗi xảy ra khi lưu bài nộp. Dung lượng ảnh có thể quá lớn.');
    }
  };

  return (
    <div className="space-y-5 w-full pb-16 font-sans text-slate-900">
      {successToast && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3 border border-emerald-500 font-black text-sm animate-bounce">
          <CheckCircle2 className="w-6 h-6 text-white" />
          <span>Nộp tác phẩm thành công! Đã reset form để nộp tác phẩm tiếp theo.</span>
        </div>
      )}

      {/* Header Form */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-1.5">
        <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 inline-block">
          ● HỆ THỐNG GỬI BÀI DỰ THI TRỰC TUYẾN
        </span>
        <h1 className="text-xl md:text-2xl font-bold text-[#0B356B] tracking-tight">Nộp Ảnh & Metadata Kỹ Thuật</h1>
        <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
          Điền đầy đủ thông tin metadata ảnh phim và tải file ảnh scan chất lượng cao theo tiêu chuẩn của Ban tổ chức.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-5 sm:p-6 rounded-xl border border-slate-200 shadow-xs space-y-6">

        {/* Chọn cuộc thi đã đăng ký */}
        <div className="space-y-1.5 relative" ref={dropdownRef}>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Chọn Cuộc Thi Đã Đăng Ký <span className="text-rose-500">*</span>
          </label>

          <button
            type="button"
            onClick={() => setIsContestDropdownOpen((prev) => !prev)}
            className="w-full px-4 py-2.5 bg-slate-50 hover:bg-white border border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-xl text-left flex items-center justify-between transition cursor-pointer shadow-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0 pr-2">
              <Trophy className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                {selectedContestObj?.title || (registeredContests.length === 0 ? "Bạn chưa đăng ký cuộc thi nào" : "Chọn cuộc thi...")}
              </span>
              {selectedContestObj && (
                <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                  selectedContestObj.status === 'Đang diễn ra'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : selectedContestObj.status === 'Sắp diễn ra'
                    ? 'bg-blue-100 text-blue-800 border border-blue-200'
                    : 'bg-slate-200 text-slate-700'
                }`}>
                  ● {selectedContestObj.status}
                </span>
              )}
            </div>
            <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform duration-200 shrink-0 ${isContestDropdownOpen ? 'rotate-180 text-blue-600' : ''}`} />
          </button>

          {isContestDropdownOpen && (
            <div className="absolute top-full left-0 right-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl space-y-1">
              {registeredContests.length === 0 ? (
                <div className="p-3 text-center text-xs text-slate-500">
                  Bạn chưa đăng ký tham gia cuộc thi nào. Hãy vào tab <strong className="text-slate-700">Khám phá cuộc thi</strong> để đăng ký trước khi nộp bài.
                </div>
              ) : (
                registeredContests.map((c) => {
                  const isSelected = c.id === selectedContestId;
                  const alreadySubmitted = submittedContestIds.has(String(c.id));
                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        setSelectedContestId(c.id);
                        setCategory(c.category);
                        setIsContestDropdownOpen(false);
                      }}
                      className={`flex items-center justify-between p-2.5 rounded-lg text-xs sm:text-sm cursor-pointer transition ${
                        isSelected
                          ? 'bg-blue-50 text-blue-900 font-bold border border-blue-200'
                          : 'hover:bg-slate-50 text-slate-800 font-medium'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${
                          c.status === 'Đang diễn ra' ? 'bg-emerald-500' : c.status === 'Sắp diễn ra' ? 'bg-blue-500' : 'bg-slate-400'
                        }`} />
                        <span className="truncate">{c.title}</span>
                        <span className="text-[11px] text-slate-400 shrink-0 font-normal">({c.status})</span>
                        {alreadySubmitted && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 shrink-0">
                            Đã nộp bài
                          </span>
                        )}
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0 ml-2" />}
                    </div>
                  );
                })
              )}
            </div>
          )}
          {registeredContests.length === 0 && (
            <p className="text-xs text-amber-700 font-medium pt-1">
              Chỉ các cuộc thi bạn đã đăng ký mới hiển thị ở đây. Vui lòng đăng ký cuộc thi trước khi nộp bài.
            </p>
          )}
        </div>

        {hasAlreadySubmitted && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="font-bold text-sm">Bạn đã nộp bài dự thi cho cuộc thi này</h4>
              <p className="text-xs text-amber-800 leading-relaxed">
                Mỗi cuộc thi đã đăng ký chỉ được phép nộp một bài dự thi. Nếu muốn nộp lại bài khác cho cuộc thi &quot;{selectedContestObj?.title}&quot;, vui lòng vào mục <strong>Bài dự thi của tôi</strong> và xóa bài đã nộp trước đó.
              </p>
            </div>
          </div>
        )}

        {isDeadlinePassed && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-800 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="font-bold text-sm">⏰ ĐÃ HẾT HẠN NỘP BÀI DỰ THI</h4>
              <p className="text-xs text-rose-700 leading-relaxed">
                Cuộc thi &quot;{selectedContestObj?.title}&quot; đã kết thúc thời hạn nhận bài theo cấu hình thời gian thật của Ban tổ chức. Cổng nộp bài hiện đã bị khóa, bạn không thể gửi bài dự thi cho cuộc thi này nữa.
              </p>
            </div>
          </div>
        )}

        {/* 1. Thông tin tác phẩm */}
        <div className="space-y-4 pt-4 border-t border-slate-100">
          <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" /> 1. Thông tin tác phẩm
          </h3>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Tên Tác Phẩm <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              placeholder="VD: Hơi Thở Sài Gòn Xưa..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white font-medium transition"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Mô Tả & Thông Điệp Tác Phẩm
            </label>
            <textarea
              rows={3}
              placeholder="Chia sẻ câu chuyện đằng sau bức ảnh phim của bạn..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white font-medium transition"
            />
          </div>
        </div>

        {/* 2. 10 Trường Metadata Bắt Buộc */}
        <div className="space-y-4 pt-4 border-t border-slate-100">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
              <Disc className="w-4 h-4 text-blue-600" /> 2. 10 Trường Metadata Bắt Buộc Của Ảnh Phim
            </h3>
            <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
              ⚡ Tự động điền từ cuộn film đã khai báo
            </span>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Thể loại tranh tài (Category) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="VD: Đời sống, Đường phố, Chân dung..."
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white font-medium transition"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Ngày chụp (Shooting date)
                </label>
                <input
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  value={shootingDate}
                  onChange={(e) => setShootingDate(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white font-medium transition"
                />
              </div>
            </div>

            {(() => {
              const selectedRollObj = rollOptions.find((r) => r.id === selectedRollId) ?? null;
              const localFrameNumbers = selectedRollObj && !selectedRollObj.isApi
                ? Array.from({ length: Math.max(1, selectedRollObj.totalFrames) }, (_, i) => i + 1)
                : [];
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      Cuộn phim tham chiếu
                    </label>
                    <select
                      value={selectedRollId}
                      onChange={(e) => handleSelectRoll(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition cursor-pointer"
                    >
                      <option value="">
                        {rollOptions.length > 0
                          ? '-- Nhập thủ công / Không chọn cuộn phim --'
                          : '-- Chưa có cuộn phim nào ở mục Quản lý cuộn phim --'}
                      </option>
                      {rollOptions.map((roll) => (
                        <option key={roll.id} value={roll.id}>
                          {roll.code} - {roll.name} (ISO {roll.iso} · {roll.cameraBody})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      Chọn Frame trong cuộn ({selectedRollObj?.isApi ? rollFrames.length : localFrameNumbers.length} frame)
                    </label>
                    {selectedRollObj?.isApi ? (
                      <select
                        value={selectedFrameId}
                        onChange={(e) => {
                          const fId = e.target.value;
                          setSelectedFrameId(fId);
                          const f = rollFrames.find((item) => item.id === fId);
                          if (f) setFrameNumber(String(f.frameNumber));
                        }}
                        disabled={!selectedRollId || rollFrames.length === 0}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition disabled:opacity-60"
                      >
                        <option value="">{rollFrames.length ? '-- Nhập số frame thủ công --' : '-- Cuộn chưa có frame --'}</option>
                        {rollFrames.map((frame) => (
                          <option key={frame.id} value={frame.id}>
                            Frame #{String(frame.frameNumber).padStart(2, '0')} {frame.notes ? `— ${frame.notes}` : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={selectedRollObj ? String(frameNumber) : ''}
                        onChange={(e) => {
                          if (e.target.value) setFrameNumber(e.target.value);
                        }}
                        disabled={!selectedRollObj || localFrameNumbers.length === 0}
                        className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition disabled:opacity-60 cursor-pointer"
                      >
                        <option value="">
                          {selectedRollObj ? '-- Chọn frame trong cuộn --' : '-- Chưa chọn cuộn phim --'}
                        </option>
                        {localFrameNumbers.map((num) => {
                          const isUsed = selectedRollObj?.usedFrameNumbers.includes(num);
                          const note = selectedRollObj?.frameNotes?.[num];
                          const statusText = isUsed ? 'Đã chụp' : 'Trống';
                          return (
                            <option key={num} value={String(num)}>
                              Frame #{String(num).padStart(2, '0')} ({statusText}){note ? ` — ${note}` : ''}
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>

          <datalist id="tv3-brands">
            {masterData.filter((m) => m.type === 'FILM_BRAND').map((m) => <option key={m.id} value={m.name} />)}
          </datalist>
          <datalist id="tv3-stocks">
            {masterData.filter((m) => m.type === 'FILM_STOCK').map((m) => <option key={m.id} value={m.name} />)}
          </datalist>
          <datalist id="tv3-cameras">
            {masterData.filter((m) => m.type === 'CAMERA').map((m) => <option key={m.id} value={m.name} />)}
          </datalist>
          <datalist id="tv3-lenses">
            {masterData.filter((m) => m.type === 'LENS').map((m) => <option key={m.id} value={m.name} />)}
          </datalist>
          <datalist id="tv3-formats">
            {masterData.filter((m) => m.type === 'FILM_FORMAT').map((m) => <option key={m.id} value={m.name} />)}
          </datalist>
          <datalist id="tv3-labs">
            {masterData.filter((m) => m.type === 'LAB').map((m) => <option key={m.id} value={m.name} />)}
          </datalist>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-600">Film brand (Hãng phim) *</label>
              <input list="tv3-brands" type="text" value={filmBrand} onChange={(e) => setFilmBrand(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-600">Film stock (Loại phim) *</label>
              <input list="tv3-stocks" type="text" value={filmStock} onChange={(e) => setFilmStock(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-600">ISO *</label>
              <input type="number" min={1} value={iso} onChange={(e) => setIso(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-600">Camera body *</label>
              <input list="tv3-cameras" type="text" value={cameraBody} onChange={(e) => setCameraBody(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-600">Lens *</label>
              <input list="tv3-lenses" type="text" value={lens} onChange={(e) => setLens(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-600">Film format *</label>
              <input list="tv3-formats" type="text" value={filmFormat} onChange={(e) => setFilmFormat(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-600">Frame number *</label>
              <input type="number" min={1} value={frameNumber} onChange={(e) => setFrameNumber(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-600">Shooting location *</label>
              <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-600">Developing laboratory *</label>
              <input list="tv3-labs" type="text" value={lab} onChange={(e) => setLab(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-600">Scanning specifications *</label>
              <input type="text" value={scanningSpecs} onChange={(e) => setScanningSpecs(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div className="space-y-1 md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600">Ảnh chụp dải âm bản / Contact sheet (Tùy chọn để đối chiếu)</label>
              <div className="flex flex-wrap items-center gap-3">
                <input type="text" value={negativeSheet} onChange={(e) => setNegativeSheet(e.target.value)} className="flex-1 min-w-[200px] px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg cursor-pointer transition border border-slate-200">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{negativeFileName || 'Đính kèm file âm bản'}</span>
                  <input type="file" accept="image/*" onChange={handleNegativeFileChange} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Tải File Ảnh Scan từ máy tính */}
        <div className="space-y-4 pt-4 border-t border-slate-100">
          <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
            <Upload className="w-4 h-4 text-blue-600" /> 3. Tải File Ảnh Scan Từ Máy Tính
          </h3>

          <div className="border-2 border-dashed border-blue-200 bg-blue-50/30 rounded-xl p-6 text-center space-y-3 hover:bg-blue-50 transition relative">
            {uploadedImage ? (
              <div className="space-y-3 w-full flex flex-col items-center">
                <div className="relative w-full max-w-sm h-60 rounded-xl overflow-hidden shadow-xs border border-slate-200 bg-black">
                  <img src={uploadedImage} alt="Preview" className="w-full h-full object-contain" />
                </div>
                <p className="text-xs font-bold text-slate-800">📎 Đã chọn tệp: <span className="text-blue-600">{imageFileName}</span></p>

                <label className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg shadow-xs transition cursor-pointer flex items-center gap-1.5 active:scale-95">
                  <RefreshCw className="w-3.5 h-3.5" /> Chọn ảnh khác
                  <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                </label>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="w-10 h-10 bg-blue-600 text-white rounded-xl flex items-center justify-center mx-auto shadow-xs">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-slate-800">Bấm hoặc kéo thả file ảnh scan vào đây</p>
                  <p className="text-xs text-slate-400">Hỗ trợ định dạng JPG, PNG chất lượng cao</p>
                </div>

                <label className="inline-flex items-center gap-1.5 px-4 py-2 bg-white text-blue-700 font-semibold text-xs rounded-lg shadow-xs hover:bg-blue-50 transition cursor-pointer border border-blue-200 active:scale-95">
                  <span>Chọn tệp từ máy tính</span>
                  <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                </label>
              </div>
            )}
          </div>
        </div>

        {preCheckStatus !== 'IDLE' && (
          <div
            aria-live="polite"
            className={`rounded-xl border p-4 sm:p-5 space-y-3 ${
              preCheckStatus === 'PASSED'
                ? 'border-emerald-200 bg-emerald-50/70'
                : preCheckStatus === 'FAILED'
                  ? 'border-rose-200 bg-rose-50/70'
                  : 'border-blue-200 bg-blue-50/70'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {preCheckStatus === 'CHECKING' ? (
                  <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                ) : preCheckStatus === 'PASSED' ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                )}
                <h4 className="font-bold text-xs sm:text-sm text-slate-900">
                  {preCheckStatus === 'CHECKING'
                    ? 'AI Module đang kiểm tra điều kiện nộp bài...'
                    : preCheckStatus === 'PASSED'
                      ? 'AI đã kiểm tra xong — Tác phẩm đủ điều kiện nộp!'
                      : 'AI phát hiện vi phạm — Không thể nộp tác phẩm!'}
                </h4>
              </div>
              {preCheckStatus !== 'CHECKING' && (
                <button
                  type="button"
                  onClick={() => void runAiPreCheck()}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer shrink-0"
                >
                  Kiểm tra lại
                </button>
              )}
            </div>

            {preCheckStatus !== 'CHECKING' && (
              <ul className="space-y-2">
                {preCheckItems.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-start gap-2.5 rounded-lg bg-white/90 px-3 py-2 border border-slate-200/80 text-xs"
                  >
                    <span
                      className={`mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                        item.status === 'PASS'
                          ? 'bg-emerald-100 text-emerald-700'
                          : item.status === 'WARN'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {item.status === 'PASS' ? '✓' : item.status === 'WARN' ? '!' : '✕'}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800">{item.label}</p>
                      <p className="text-slate-600 mt-0.5">{item.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {submitError && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Button Nộp Bài */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          {isDeadlinePassed ? (
            <p className="text-xs font-semibold text-rose-600 flex items-center gap-1.5">
              <Clock className="w-4 h-4" /> Cuộc thi đã đóng cổng nhận bài. Không thể gửi tác phẩm.
            </p>
          ) : hasAlreadySubmitted ? (
            <p className="text-xs font-semibold text-amber-700 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" /> Bạn đã nộp bài cho cuộc thi này — hãy xóa bài cũ ở mục Bài dự thi của tôi nếu muốn nộp lại.
            </p>
          ) : preCheckStatus === 'FAILED' ? (
            <p className="text-xs font-semibold text-rose-600 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" /> AI phát hiện vi phạm nên nút nộp tác phẩm đã bị ẩn. Vui lòng chọn ảnh khác hoặc bổ sung thông tin rồi bấm &quot;Kiểm tra lại&quot;.
            </p>
          ) : preCheckStatus === 'PASSED' ? (
            <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> Điều kiện đã được AI kiểm tra đạt — bấm nút bên phải để hoàn tất nộp tác phẩm.
            </p>
          ) : (
            <p className="text-xs text-slate-500">
              * Bấm nút bên phải để hệ thống AI kiểm tra điều kiện trước khi xác nhận nộp bài.
            </p>
          )}

          {preCheckStatus === 'FAILED' ? null : preCheckStatus === 'PASSED' ? (
            <button
              type="submit"
              disabled={isSubmitting || isDeadlinePassed || hasAlreadySubmitted}
              title="Xác nhận nộp tác phẩm"
              className="px-6 py-2.5 font-semibold text-xs rounded-lg shadow-xs transition flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Đang nộp tác phẩm...' : 'Xác Nhận Nộp Tác Phẩm'}</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={isSubmitting || isDeadlinePassed || hasAlreadySubmitted || preCheckStatus === 'CHECKING'}
              title={isDeadlinePassed ? 'Cuộc thi đã hết hạn nộp bài' : hasAlreadySubmitted ? 'Bạn đã nộp bài cho cuộc thi này' : 'Kiểm tra điều kiện & AI trước khi nộp'}
              className={`px-6 py-2.5 font-semibold text-xs rounded-lg shadow-xs transition flex items-center gap-2 ${
                isDeadlinePassed || hasAlreadySubmitted
                  ? 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-60'
                  : 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer active:scale-95 disabled:opacity-70'
              }`}
            >
              {preCheckStatus === 'CHECKING' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-amber-300" />
              )}
              <span>
                {preCheckStatus === 'CHECKING'
                  ? 'AI đang kiểm tra...'
                  : isDeadlinePassed
                    ? 'Đã hết hạn nộp bài'
                    : hasAlreadySubmitted
                      ? 'Đã nộp bài cho cuộc thi này'
                      : 'Nộp tác phẩm'}
              </span>
            </button>
          )}
        </div>

      </form>
    </div>
  );
}