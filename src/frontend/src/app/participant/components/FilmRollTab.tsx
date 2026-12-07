import { useEffect, useState, type FormEvent } from 'react';
import { Tv3Image } from '../../../components/Tv3Image';
import { tv3, type Frame, type Roll, type RollDraft } from '../../../services/tv3Service';

export function FilmRollTab() {
  const [rolls,setRolls]=useState<Roll[]>([]);
  const [frames,setFrames]=useState<Frame[]>([]);
  const [rollId,setRollId]=useState('');
  const [number,setNumber]=useState(1);
  const [notes,setNotes]=useState('');
  const [editing,setEditing]=useState<Roll|null|undefined>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [revision,refresh]=useState(0);
  const roll=rolls.find(item=>item.id===rollId);
  const frame=frames.find(item=>item.frameNumber===number);
  useEffect(()=>{
    let active=true;
    tv3.rolls().then(items=>{
      if(active){setRolls(items);setRollId(id=>items.some(item=>item.id===id)?id:items[0]?.id??'');}
    }).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[revision]);
  useEffect(()=>{
    if(!rollId)return;
    let active=true;
    tv3.frames(rollId).then(items=>{if(active)setFrames(items);}).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[rollId,revision]);
  useEffect(()=>{setNotes(frame?.notes??'');},[frame,number]);
  async function act(task:()=>Promise<unknown>) {
    setBusy(true);setError('');
    try {await task();refresh(n=>n+1);}
    catch(err){setError(err instanceof Error ? err.message : 'Thao tác không thành công.');}
    finally {setBusy(false);}
  }
  function saveRoll(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    const draft:RollDraft={name:String(data.get('name')),brand:String(data.get('brand')),iso:Number(data.get('iso')),
      format:String(data.get('format')),cameraBody:String(data.get('cameraBody')),totalFrames:Number(data.get('totalFrames'))};
    void act(async()=>{
      const saved=await tv3.saveRoll(draft,editing?.id);
      setRolls(items=>items.some(x=>x.id===saved.id)?items.map(x=>x.id===saved.id?saved:x):[...items,saved]);
      setRollId(saved.id);setNumber(1);setEditing(undefined);
    });
  }
  function saveFrame(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(!roll)return;
    const data=new FormData(e.currentTarget);
    const desired=Number(data.get('frameNumber'));
    void act(async()=>{await tv3.saveFrame(roll.id,{frameNumber:desired,notes},frame?.id);setNumber(desired);});
  }
  function saveScan(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form=e.currentTarget;
    const file=new FormData(form).get('file');
    if (roll && frame && file instanceof File && file.size) void act(async()=>{await tv3.scan(roll.id,frame.id,file);form.reset();});
  }
  return <section className="space-y-4 rounded-2xl border bg-white p-5 text-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-bold text-[#0B356B]">Quản lý cuộn phim</h2>
      <button onClick={()=>setEditing(null)} className="rounded bg-[#0B356B] px-4 py-2 text-white">Khai báo cuộn phim mới</button>
    </div>
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-700">{error}</p>}
    {editing!==undefined && <form key={editing?.id??'new'} onSubmit={saveRoll} className="grid gap-3 rounded border p-4 sm:grid-cols-2">
      <label>Tên cuộn<input name="name" required maxLength={120} defaultValue={editing?.name} className="block w-full rounded border p-2" /></label>
      <label>Hãng phim<input name="brand" required maxLength={120} defaultValue={editing?.brand} className="block w-full rounded border p-2" /></label>
      <label>ISO<input name="iso" required type="number" min={1} defaultValue={editing?.iso??400} className="block w-full rounded border p-2" /></label>
      <label>Định dạng<input name="format" required maxLength={40} defaultValue={editing?.format??'35mm'} className="block w-full rounded border p-2" /></label>
      <label>Máy ảnh<input name="cameraBody" required maxLength={200} defaultValue={editing?.cameraBody} className="block w-full rounded border p-2" /></label>
      <label>Số khung<input name="totalFrames" required type="number" min={1} defaultValue={editing?.totalFrames??36} className="block w-full rounded border p-2" /></label>
      <div className="flex gap-2"><button disabled={busy} className="rounded bg-[#0B356B] px-4 py-2 text-white">Lưu cuộn</button>
        <button type="button" onClick={()=>setEditing(undefined)}>Hủy</button></div>
    </form>}
    <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
      <aside className="space-y-2">
        <h3 className="font-semibold">Cuộn phim của bạn</h3>
        {!rolls.length && <p>Chưa có cuộn phim.</p>}
        {rolls.map(item=><button key={item.id} onClick={()=>{if(rollId!==item.id){setFrames([]);setRollId(item.id);setNumber(1);}}} className={`block w-full rounded border p-3 text-left ${rollId===item.id?'border-blue-600 bg-blue-50':''}`}>
          <strong>{item.name}</strong><p>{item.brand} · ISO {item.iso} · {item.usedFrameNumbers.length}/{item.totalFrames} khung</p>
        </button>)}
      </aside>
      {roll && <div className="space-y-4">
        <div className="flex gap-3"><h3 className="font-bold">{roll.name}</h3>
          <button onClick={()=>setEditing(roll)} className="rounded border px-2">Sửa cuộn</button>
          <button disabled={busy} onClick={()=>{if(confirm('Xóa cuộn phim này?'))void act(()=>tv3.deleteRoll(roll.id));}} className="rounded border px-2 text-red-700">Xóa cuộn</button>
        </div>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-9">{Array.from({length:Math.min(roll.totalFrames,120)},(_,i)=>i+1).map(n=>
          <button key={n} onClick={()=>setNumber(n)} aria-pressed={n===number} className={`rounded border py-2 ${n===number?'border-blue-700 bg-blue-100':roll.usedFrameNumbers.includes(n)?'bg-green-100':'bg-slate-50'}`}>{n}</button>)}</div>
        {roll.totalFrames>120 && <label>Chọn khung <input type="number" min={1} max={roll.totalFrames} value={number} onChange={e=>setNumber(Number(e.target.value))} className="rounded border p-2" /></label>}
        <form key={`${rollId}:${number}`} onSubmit={saveFrame} className="space-y-2 rounded border p-3">
          <label>Số khung <input name="frameNumber" required type="number" min={1} max={roll.totalFrames} defaultValue={number} className="rounded border p-2" /></label>
          <label className="block">Ghi chú<textarea maxLength={1000} value={notes} onChange={e=>setNotes(e.target.value)} className="block w-full rounded border p-2" /></label>
          <button disabled={busy} className="rounded border px-3 py-2">{frame?'Lưu khung':'Tạo khung'}</button>
          {frame && <button type="button" disabled={busy} onClick={()=>{if(confirm('Xóa khung hình này?'))void act(()=>tv3.deleteFrame(roll.id,frame.id));}} className="ml-2 rounded border px-3 py-2 text-red-700">Xóa khung</button>}
        </form>
        {frame && <div className="space-y-2 rounded border p-3">
          <Tv3Image key={revision} path={`/api/frames/${frame.id}/scan`} alt="Ảnh scan" className="max-h-60 object-contain" />
          <form onSubmit={saveScan} className="flex flex-wrap gap-2"><label>Ảnh scan <input name="file" type="file" accept="image/*" required /></label>
            <button disabled={busy} className="rounded border px-3">Lưu ảnh scan</button>
            <button type="button" disabled={busy} onClick={()=>void act(()=>tv3.deleteScan(roll.id,frame.id))} className="rounded border px-3 text-red-700">Gỡ ảnh scan</button>
          </form>
        </div>}
      </div>}
    </div>
  </section>;
}
