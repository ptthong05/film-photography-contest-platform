import { request } from './apiClient';

export type CatalogType = 'FILM_BRAND' | 'FILM_STOCK' | 'FILM_FORMAT' | 'CAMERA' | 'LENS' | 'LAB';
export type Catalog = { id: string; type: CatalogType; name: string; brandId: string | null; active: boolean };
export type RollDraft = { name: string; brand: string; iso: number; format: string; cameraBody: string; totalFrames: number };
export type Roll = RollDraft & { id: string; code: string; usedFrameNumbers: number[] };
export type Frame = { id: string; filmRollId: string; frameNumber: number; notes: string | null };
export type Portfolio = { id: string; title: string; description: string | null; visibility: 'PUBLIC' | 'PRIVATE'; frames: { frameId: string; frameNumber: number; scanPath: string | null }[] };
export type Metadata = { filmBrand: string; filmStock: string; iso: number; camera: string; lens: string; filmFormat: string; frameNumber: string; shootingDate: string | null; shootingLocation: string; developingLab: string; scanSpec: string };
export type Entry = { id: string; code: string; contestId: string; contestTitle: string | null; category: string; title: string; description: string | null; frameId: string | null; metadata: Metadata; imageUrls: string[]; negativeUrls: string[]; contactSheetUrl: string | null; status: 'PENDING' | 'VERIFIED' | 'REJECTED'; rejectionReason: string | null };
export type HistoryEvent = { id: string; action: string; reason: string; actorRole: string; createdAt: string; evidencePath: string | null; aiState: string; aiDuplicate: boolean | null; aiGenerated: boolean | null; toStatus: string; toEvidence: string };
export type ContestOption = { id: number; title: string; categoryName: string | null };

const json = (method: string, body: unknown) => ({ method, body: JSON.stringify(body) });
const upload = (file: File, note?: string) => {
  const body = new FormData();
  body.set('file', file);
  if (note) body.set('note', note);
  return { method: 'POST', body };
};
const frames = (roll: string) => `/film-rolls/${roll}/frames`;
export const tv3 = {
  contests: () => request<ContestOption[]>('/contests'),
  catalog: (all = false) => request<Catalog[]>(`/master-data${all ? '?includeInactive=true' : ''}`),
  saveCatalog: (body: Omit<Catalog,'id'>, id?: string) => request<Catalog>(id ? `/master-data/${id}` : '/master-data', json(id ? 'PUT' : 'POST', body)),
  deactivate: (id: string) => request<void>(`/master-data/${id}`, { method: 'DELETE' }),
  rolls: () => request<Roll[]>('/film-rolls'),
  saveRoll: (body: RollDraft, id?: string) => request<Roll>(id ? `/film-rolls/${id}` : '/film-rolls', json(id ? 'PUT' : 'POST', body)),
  deleteRoll: (id: string) => request<void>(`/film-rolls/${id}`, { method: 'DELETE' }),
  frames: (roll: string) => request<Frame[]>(frames(roll)),
  saveFrame: (roll: string, body: {frameNumber: number; notes: string}, id?: string) => request<Frame>(id ? `${frames(roll)}/${id}` : frames(roll),json(id ? 'PUT' : 'POST',body)),
  deleteFrame: (roll: string, id: string) => request<void>(`${frames(roll)}/${id}`,{method:'DELETE'}),
  scan: (roll: string, id: string, file: File) => request<void>(`${frames(roll)}/${id}/scan`,upload(file)),
  deleteScan: (roll: string, id: string) => request<void>(`${frames(roll)}/${id}/scan`,{method:'DELETE'}),
  mine: () => request<Entry[]>('/submissions/mine'),
  entry: (id: string) => request<Entry>(`/submissions/${id}`),
  saveEntry: (body: FormData, id?: string) => request<Entry>(id ? `/submissions/${id}` : '/submissions', {method:id ? 'PUT' : 'POST',body}),
  withdraw: (id: string) => request<void>(`/submissions/${id}`,{method:'DELETE'}),
  asset: (id: string, kind: 'negative' | 'contact-sheet', file: File) => request<void>(`/submissions/${id}/assets/${kind}`,upload(file)),
  deleteAsset: (id: string, kind: 'negative' | 'contact-sheet') => request<void>(`/submissions/${id}/assets/${kind}`,{method:'DELETE'}),
  history: (id: string) => request<HistoryEvent[]>(`/submissions/${id}/verification-history`),
  context: (id: string) => request<{evidenceState: string; ai: {state: string}}>(`/submissions/${id}/verification-context`),
  askEvidence: (id: string, reason: string) => request<void>(`/submissions/${id}/evidence-requests`,json('POST',{reason})),
  provideEvidence: (id: string, file: File, note: string) => request<void>(`/submissions/${id}/evidence`,upload(file,note)),
  portfolios: () => request<Portfolio[]>('/portfolios'),
  publicPortfolio: (id: string) => request<Portfolio>(`/portfolios/public/${encodeURIComponent(id)}`),
  savePortfolio: (body: Pick<Portfolio,'title'|'description'|'visibility'>, id?: string) => request<Portfolio>(id ? `/portfolios/${id}` : '/portfolios',json(id ? 'PUT' : 'POST',body)),
  deletePortfolio: (id: string) => request<void>(`/portfolios/${id}`,{method:'DELETE'}),
  link: (id: string, frame: string, remove = false) => request<Portfolio>(`/portfolios/${id}/frames/${frame}`,{method:remove ? 'DELETE':'PUT'}),
};
