export interface VnProvince {
  code: number;
  name: string;
  division_type?: string;
}

export interface VnWard {
  code: number;
  name: string;
  division_type?: string;
  province_code?: number;
}

const API_V2_BASE = 'https://provinces.open-api.vn/api/v2';

let cachedProvinces: VnProvince[] | null = null;
const cachedWardsByProvince = new Map<number, VnWard[]>();

export function normalizeVnLocationName(value: string): string {
  return value
    .toLowerCase()
    .replace(/^thành phố\s+/i, '')
    .replace(/^tp\.?\s*/i, '')
    .replace(/^tỉnh\s+/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export async function fetchVietnamProvinces(): Promise<VnProvince[]> {
  if (cachedProvinces && cachedProvinces.length > 0) {
    return cachedProvinces;
  }
  const response = await fetch(`${API_V2_BASE}/p/`);
  if (!response.ok) {
    throw new Error('Không tải được danh sách Tỉnh / Thành phố Việt Nam.');
  }
  const data = (await response.json()) as VnProvince[];
  const list = Array.isArray(data) ? data : [];
  cachedProvinces = list;
  return list;
}

export async function fetchVietnamWards(provinceCode: number): Promise<VnWard[]> {
  const existing = cachedWardsByProvince.get(provinceCode);
  if (existing) {
    return existing;
  }
  const response = await fetch(`${API_V2_BASE}/p/${provinceCode}?depth=2`);
  if (!response.ok) {
    throw new Error('Không tải được danh sách Phường / Xã.');
  }
  const data = (await response.json()) as { wards?: VnWard[] };
  const wards = Array.isArray(data?.wards) ? data.wards : [];
  cachedWardsByProvince.set(provinceCode, wards);
  return wards;
}
