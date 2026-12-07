import { useEffect, useState, type FormEvent } from 'react';
import { authService } from '../../../services/authService';
import { registrationService } from '../../../services/registrationService';
import { tv3, type Catalog, type CatalogType, type ContestOption, type Entry, type Frame, type Roll } from '../../../services/tv3Service';

const catalogFields: { name: string; label: string; type: CatalogType }[] = [
  {name:'filmBrand',label:'Hãng phim',type:'FILM_BRAND'},
  {name:'filmStock',label:'Dòng phim',type:'FILM_STOCK'},
  {name:'camera',label:'Máy ảnh',type:'CAMERA'},
  {name:'lens',label:'Ống kính',type:'LENS'},
  {name:'format',label:'Định dạng',type:'FILM_FORMAT'},
  {name:'developingLab',label:'Lab',type:'LAB'},
];

type Props = { onSubmitSuccess?: () => void; setActiveTab?: (tab:string) => void; entry?: Entry };
export function SubmitEntryForm({ onSubmitSuccess, setActiveTab, entry }: Props) {
  const [choices,setChoices] = useState<ContestOption[]>([]);
  const [catalog,setCatalog] = useState<Catalog[]>([]);
  const [rolls,setRolls] = useState<Roll[]>([]);
  const [frames,setFrames] = useState<Frame[]>([]);
  const [rollId,setRollId] = useState('');
  const [frameId,setFrameId] = useState('');
  const [contestId,setContestId] = useState(entry?.contestId ?? '');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const initial = entry?.metadata;
  const [brand,setBrand] = useState(initial?.filmBrand ?? '');
  const [stock,setStock] = useState(initial?.filmStock ?? '');
  const [camera,setCamera] = useState(initial?.camera ?? '');
  const [format,setFormat] = useState(initial?.filmFormat ?? '');
  const [iso,setIso] = useState(initial?.iso ?? 400);
  const [frameNumber,setFrameNumber] = useState(initial?.frameNumber ?? '1');
  useEffect(() => {
    let active = true;
    const user = authService.getCurrentUser();
    const contestOptions = entry ? Promise.resolve([]) : Promise.all([
      tv3.contests(), user ? registrationService.getRegistrationsByUser(user.id) : Promise.resolve([]),
    ]).then(([contests, registrations]) => contests.filter(contest =>
      registrations.some(reg => String(reg.contestId) === String(contest.id) && reg.status === 'APPROVED')));
    Promise.all([contestOptions,tv3.catalog(),entry ? Promise.resolve([]) : tv3.rolls()])
      .then(([approved,items,owned]) => {
        if (!active) return;
        setChoices(approved); setCatalog(items); setRolls(owned);
      }).catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => {active = false;};
  },[entry]);
  useEffect(() => {
    if (!rollId) return;
    let active = true;
    tv3.frames(rollId).then(items => {if(active) setFrames(items);})
      .catch(err => {if(active) setError(err.message);});
    return () => {active = false;};
  },[rollId]);
  const selected = choices.find(contest => String(contest.id) === contestId);
  const optionalCategory = !entry && selected && !selected.categoryName;
  const values: Record<string,[string,(value:string)=>void]> = {
    filmBrand:[brand,(value)=>{setBrand(value);setStock('');}], filmStock:[stock,setStock],
    camera:[camera,setCamera], format:[format,setFormat],
  };
  const defaults: Record<string,string> = {lens:initial?.lens ?? '',developingLab:initial?.developingLab ?? ''};
  const chooseFrame = (id:string) => {
    setFrameId(id);
    const frame = frames.find(item => item.id === id);
    const roll = rolls.find(item => item.id === rollId);
    if (frame && roll) {
      setBrand(roll.brand); setStock(''); setCamera(roll.cameraBody); setFormat(roll.format);
      setIso(roll.iso); setFrameNumber(String(frame.frameNumber));
    }
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(''); setBusy(true);
    const body = new FormData(event.currentTarget);
    body.set('contestId',contestId);
    if (!optionalCategory) body.set('category',entry?.category ?? selected?.categoryName ?? '');
    const linked = entry?.frameId ?? frameId;
    if (linked) body.set('frameId',linked);
    for (const key of ['file','negativeFile','shootingDate']) {
      const value = body.get(key);
      if (!value || (value instanceof File && !value.size)) body.delete(key);
    }
    try {
      await tv3.saveEntry(body,entry?.id);
      window.dispatchEvent(new Event('filmcontest:submissions-updated'));
      if (onSubmitSuccess) onSubmitSuccess(); else setActiveTab?.('my-entries');
    } catch (err) { setError(err instanceof Error ? err.message : 'Không lưu được bài dự thi.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-slate-900">
    <h2 className="text-xl font-bold text-[#0B356B]">{entry ? 'Sửa bài dự thi' : 'Nộp ảnh dự thi'}</h2>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {loading && <p>Đang tải dữ liệu…</p>}
    {!entry && !loading && !choices.length && <p>Bạn cần có đăng ký đã được duyệt để chọn cuộc thi.</p>}
    {!entry && <label className="block">Cuộc thi <select required value={contestId} onChange={e=>setContestId(e.target.value)} className="ml-2 rounded border p-2">
      <option value="">Chọn cuộc thi</option>{choices.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}
    </select></label>}
    {optionalCategory && <label className="block">Thể loại <input name="category" required maxLength={120} className="rounded border p-2" /></label>}
    {!entry && <div className="flex flex-wrap gap-3">
      <label>Cuộn phim <select value={rollId} onChange={e=>{setRollId(e.target.value);setFrames([]);setFrameId('');}} className="rounded border p-2">
        <option value="">Không liên kết</option>{rolls.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      {rollId && <label>Khung hình <select value={frameId} onChange={e=>chooseFrame(e.target.value)} className="rounded border p-2">
        <option value="">Không liên kết</option>{frames.map(f=><option key={f.id} value={f.id}>Khung {f.frameNumber}</option>)}</select></label>}
    </div>}
    <label className="block">Tên tác phẩm<input name="title" required maxLength={200} defaultValue={entry?.title} className="block w-full rounded border p-2" /></label>
    <label className="block">Mô tả<textarea name="description" maxLength={4000} defaultValue={entry?.description ?? ''} className="block w-full rounded border p-2" /></label>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {catalogFields.map(field=>{
        const binding=values[field.name];
        const brandId=catalog.find(x=>x.type==='FILM_BRAND' && x.name===brand)?.id;
        const options=catalog.filter(x=>x.type===field.type && (field.type!=='FILM_STOCK'||x.brandId===brandId));
        const current=binding?.[0] ?? defaults[field.name] ?? '';
        return <label key={field.name}>{field.label}<select required name={field.name}
          {...(binding ? {value:current,onChange:(e:React.ChangeEvent<HTMLSelectElement>)=>binding[1](e.target.value)} : {defaultValue:current})}
          className="block w-full rounded border p-2">
          <option value="">Chọn {field.label.toLowerCase()}</option>
          {current && !options.some(x=>x.name===current) && <option value={current}>{current}</option>}
          {options.map(x=><option key={x.id} value={x.name}>{x.name}</option>)}
        </select></label>;
      })}
      <label>ISO<input name="iso" required type="number" min="1" max="2147483647" value={iso} onChange={e=>setIso(Number(e.target.value))} className="block w-full rounded border p-2" /></label>
      <label>Số khung<input name="frameNumber" required pattern="[1-9][0-9]{0,8}" value={frameNumber} onChange={e=>setFrameNumber(e.target.value)} className="block w-full rounded border p-2" /></label>
      <label>Ngày chụp<input name="shootingDate" type="date" defaultValue={initial?.shootingDate ?? ''} className="block w-full rounded border p-2" /></label>
      <label>Địa điểm<input name="shootingLocation" required maxLength={300} defaultValue={initial?.shootingLocation} className="block w-full rounded border p-2" /></label>
      <label>Thông số scan<input name="scanningSpecs" required maxLength={500} defaultValue={initial?.scanSpec} className="block w-full rounded border p-2" /></label>
    </div>
    {!loading && !catalog.length && <p>Danh mục phim đang trống. Quản trị viên cần nhập danh mục trước.</p>}
    <label className="block">Ảnh dự thi {frameId && ' (có thể dùng scan của Frame)'} <input type="file" name="file" accept="image/*" required={!entry && !frameId} /></label>
    <label className="block">Ảnh âm bản <input type="file" name="negativeFile" accept="image/*" /></label>
    <button disabled={busy||loading||!contestId} className="rounded bg-[#0B356B] px-4 py-2 text-white disabled:opacity-50">{busy ? 'Đang lưu…' : entry ? 'Lưu bài' : 'Nộp bài'}</button>
  </form>;
}
