import { useEffect, useState, type FormEvent } from 'react';
import { Tv3Image } from '../../../components/Tv3Image';
import { SubmissionEvidence } from '../../../components/SubmissionEvidence';
import { tv3, type Entry } from '../../../services/tv3Service';
import { SubmitEntryForm } from './SubmitEntryForm';

const labels={PENDING:'Chờ duyệt',VERIFIED:'Đã duyệt',REJECTED:'Từ chối'};
export function MyEntriesList() {
  const [entries,setEntries]=useState<Entry[]>([]);
  const [selected,setSelected]=useState('');
  const [editing,setEditing]=useState(false);
  const [revision,refresh]=useState(0);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [filter,setFilter]=useState('');
  useEffect(()=>{
    let active=true;
    tv3.mine().then(items=>{if(active)setEntries(items);})
      .catch(err=>{if(active)setError(err.message);})
      .finally(()=>{if(active)setLoaded(true);});
    return ()=>{active=false;};
  },[revision]);
  const entry=entries.find(item=>item.id===selected);
  function changed() {
    refresh(n=>n+1);
    window.dispatchEvent(new Event('filmcontest:submissions-updated'));
  }
  async function act(action:()=>Promise<unknown>) {
    setError('');setBusy(true);
    try {await action();changed();}
    catch(err){setError(err instanceof Error ? err.message : 'Thao tác không thành công.');}
    finally {setBusy(false);}
  }
  function upload(e:FormEvent<HTMLFormElement>, id:string, kind:'negative'|'contact-sheet') {
    e.preventDefault();
    const form=e.currentTarget;
    const file=new FormData(form).get('file');
    if(file instanceof File && file.size) void act(async()=>{await tv3.asset(id,kind,file);form.reset();});
  }
  if (entry && editing) return <section className="space-y-3">
    <button type="button" onClick={()=>setEditing(false)}>← Quay lại bài</button>
    <SubmitEntryForm key={entry.id} entry={entry} onSubmitSuccess={()=>{setEditing(false);changed();}} />
  </section>;
  return <div className="space-y-4 text-slate-900">
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-700">{error}</p>}
    {entry ? <article className="space-y-4 rounded-xl border bg-white p-5">
      <button onClick={()=>setSelected('')}>← Danh sách bài</button>
      <h2 className="text-xl font-bold">{entry.title}</h2>
      <div>{labels[entry.status]} · {entry.code} · {entry.contestTitle ?? entry.contestId}</div>
      {entry.rejectionReason && <p>Lý do từ chối: {entry.rejectionReason}</p>}
      {entry.imageUrls[0] && <Tv3Image key={revision} path={entry.imageUrls[0]} alt={entry.title} className="max-h-96 object-contain" />}
      <p>{entry.description}</p>
      {entry.metadata && <p>{entry.metadata.filmBrand} {entry.metadata.filmStock} · ISO {entry.metadata.iso} · Khung {entry.metadata.frameNumber}</p>}
      {entry.status==='PENDING' && <div className="flex gap-3">
        <button disabled={busy} onClick={()=>setEditing(true)} className="rounded border px-3 py-2">Sửa bài</button>
        <button disabled={busy} onClick={()=>{if(confirm('Bạn muốn rút bài dự thi này?')) void act(async()=>{await tv3.withdraw(entry.id);setSelected('');});}} className="rounded border px-3 py-2 text-red-700">Rút bài</button>
      </div>}
      {(['negative','contact-sheet'] as const).map(kind=>{
        const path=kind==='negative'?entry.negativeUrls[0]:entry.contactSheetUrl;
        const label=kind==='negative'?'Ảnh âm bản':'Contact Sheet';
        return <section key={kind} className="space-y-2 rounded border p-3"><h3 className="font-semibold">{label}</h3>
          {path && <Tv3Image key={revision} path={path} alt={label} className="max-h-48 object-contain" />}
          {entry.status==='PENDING' && <form onSubmit={e=>upload(e,entry.id,kind)} className="flex flex-wrap gap-2">
            <input aria-label={label} name="file" type="file" accept="image/*" required />
            <button disabled={busy} className="rounded border px-3">Lưu ảnh</button>
            {path && <button type="button" disabled={busy} onClick={()=>void act(()=>tv3.deleteAsset(entry.id,kind))} className="rounded border px-3 text-red-700">Gỡ ảnh</button>}
          </form>}
        </section>;
      })}
      <SubmissionEvidence id={entry.id} pending={entry.status==='PENDING'} />
    </article> : <section className="space-y-3 rounded-xl border bg-white p-5">
      <h2 className="text-xl font-bold">Bài dự thi của tôi</h2>
      <label>Trạng thái <select value={filter} onChange={e=>setFilter(e.target.value)} className="rounded border p-2">
        <option value="">Tất cả</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      {!loaded && <p>Đang tải bài dự thi…</p>}
      {loaded && !error && !entries.length && <p>Bạn chưa có bài dự thi.</p>}
      <ul className="divide-y">{entries.filter(item=>!filter||item.status===filter).map(item=>
        <li key={item.id} className="flex items-center justify-between gap-3 py-3">
          <div><strong>{item.title}</strong><p>{item.code} · {labels[item.status]}</p></div>
          <button onClick={()=>setSelected(item.id)} className="rounded border px-3 py-2">Xem chi tiết</button>
        </li>)}</ul>
    </section>}
  </div>;
}
