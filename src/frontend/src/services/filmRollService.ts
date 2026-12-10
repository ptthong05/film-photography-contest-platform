import { request } from './apiClient';

export type MasterDataType =
  | 'FILM_BRAND'
  | 'FILM_STOCK'
  | 'FILM_FORMAT'
  | 'CAMERA'
  | 'LENS'
  | 'LAB';

export interface MasterDataItemDto {
  id: string;
  type: MasterDataType;
  name: string;
  brandId?: string | null;
  active: boolean;
}

export interface ApiFilmRoll {
  id: string;
  code: string;
  name: string;
  brand: string;
  iso: number;
  format: string;
  cameraBody: string;
  totalFrames: number;
  usedFrameNumbers: number[];
  version: number;
}

export interface FilmRollPayload {
  name: string;
  brand: string;
  iso: number;
  format: string;
  cameraBody: string;
  totalFrames: number;
  usedFrameNumbers?: number[];
}

export interface ApiFrame {
  id: string;
  filmRollId: string;
  frameNumber: number;
  notes?: string | null;
  version: number;
}

export interface FramePayload {
  frameNumber: number;
  notes?: string;
}

export const filmRollService = {
  listRolls: () => request<ApiFilmRoll[]>('/film-rolls'),

  getRoll: (id: string) => request<ApiFilmRoll>(`/film-rolls/${encodeURIComponent(id)}`),

  createRoll: (payload: FilmRollPayload) =>
    request<ApiFilmRoll>('/film-rolls', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRoll: (id: string, payload: FilmRollPayload) =>
    request<ApiFilmRoll>(`/film-rolls/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteRoll: (id: string) =>
    request<void>(`/film-rolls/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listFrames: (rollId: string) =>
    request<ApiFrame[]>(`/film-rolls/${encodeURIComponent(rollId)}/frames`),

  createFrame: (rollId: string, payload: FramePayload) =>
    request<ApiFrame>(`/film-rolls/${encodeURIComponent(rollId)}/frames`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateFrame: (rollId: string, frameId: string, payload: FramePayload) =>
    request<ApiFrame>(
      `/film-rolls/${encodeURIComponent(rollId)}/frames/${encodeURIComponent(frameId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),

  deleteFrame: (rollId: string, frameId: string) =>
    request<void>(
      `/film-rolls/${encodeURIComponent(rollId)}/frames/${encodeURIComponent(frameId)}`,
      {
        method: 'DELETE',
      },
    ),

  listMasterData: (type?: MasterDataType) => {
    const query = type ? `?type=${encodeURIComponent(type)}` : '';
    return request<MasterDataItemDto[]>(`/master-data${query}`);
  },
};
