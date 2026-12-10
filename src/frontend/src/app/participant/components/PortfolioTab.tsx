import { useEffect, useState, type FormEvent } from 'react';
import { Tv3Image } from '../../../components/Tv3Image';
import { tv3, type Frame, type Portfolio, type Roll } from '../../../services/tv3Service';

export function PublicPortfolio({id}: {id:string}) {
  const [portfolio,setPortfolio]=useState<Portfolio>();
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    tv3.publicPortfolio(id).then(item=>{if(active)setPortfolio(item);}).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[id]);
  return <main className="mx-auto max-w-5xl space-y-4 p-6">
    <a href="/" className="text-blue-700">← Trang chủ</a>
    {error ? <p role="alert">{error}</p> : portfolio ? <>
      <h1 className="text-2xl font-bold">{portfolio.title}</h1><p>{portfolio.description}</p>
      <div className="grid gap-3 sm:grid-cols-3">{portfolio.frames.map(frame=>frame.scanPath&&<Tv3Image key={frame.frameId} path={frame.scanPath} alt={`Khung ${frame.frameNumber}`} />)}</div>
    </> : <p>Đang tải bộ sưu tập…</p>}
  </main>;
}
export function PortfolioTab() {
  const [items,setItems]=useState<Portfolio[]>([]);
  const [rolls,setRolls]=useState<Roll[]>([]);
  const [frames,setFrames]=useState<Frame[]>([]);
  const [roll,setRoll]=useState('');
  const [editing,setEditing]=useState<Portfolio|null>(null);
  const [selected,setSelected]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [revision,refresh]=useState(0);
  const portfolio=items.find(item=>item.id===selected);
  useEffect(()=>{
    let active=true;
    Promise.all([tv3.portfolios(),tv3.rolls()]).then(([portfolios,owned])=>{if(active){setItems(portfolios);setRolls(owned);}})
      .catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[revision]);
  useEffect(()=>{
    if(!roll) return;
    let active=true;
    tv3.frames(roll).then(result=>{if(active)setFrames(result);}).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[roll]);
  async function act(action:()=>Promise<unknown>) {
    setBusy(true);setError('');
    try {await action();refresh(n=>n+1);}
    catch(err){setError(err instanceof Error ? err.message : 'Không cập nhật được Portfolio.');}
    finally{setBusy(false);}
  }
  function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form=e.currentTarget;const data=new FormData(form);
    void act(async()=>{
      const item=await tv3.savePortfolio({title:String(data.get('title')),description:String(data.get('description')),
        visibility:data.get('visibility')==='PUBLIC'?'PUBLIC':'PRIVATE'},editing?.id);
      setSelected(item.id);setEditing(null);form.reset();
    });
  }
  return <section className="space-y-4 rounded-xl border bg-white p-5">
    <h2 className="text-xl font-bold text-[#0B356B]">Portfolio</h2>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    <form key={editing?.id??'new'} onSubmit={save} className="flex flex-wrap gap-2">
      <input name="title" aria-label="Tên bộ sưu tập" placeholder="Tên bộ sưu tập" required maxLength={120} defaultValue={editing?.title} className="rounded border p-2" />
      <input name="description" aria-label="Mô tả bộ sưu tập" placeholder="Mô tả" maxLength={2000} defaultValue={editing?.description??''} className="rounded border p-2" />
      <select name="visibility" aria-label="Chế độ hiển thị" defaultValue={editing?.visibility??'PRIVATE'} className="rounded border p-2"><option value="PRIVATE">Riêng tư</option><option value="PUBLIC">Công khai</option></select>
      <button disabled={busy} className="rounded bg-[#0B356B] px-3 text-white">{editing?'Lưu thay đổi':'Tạo bộ sưu tập'}</button>
      {editing&&<button type="button" onClick={()=>setEditing(null)}>Hủy</button>}
    </form>
    <label>Bộ sưu tập <select value={selected} onChange={e=>setSelected(e.target.value)} className="rounded border p-2">
      <option value="">Chọn bộ sưu tập</option>{items.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
    </select></label>
    {portfolio && <div className="space-y-3">
      <div className="flex flex-wrap gap-3"><button onClick={()=>setEditing(portfolio)}>Sửa</button>
        <button disabled={busy} onClick={()=>{if(confirm('Xóa bộ sưu tập này?'))void act(async()=>{await tv3.deletePortfolio(portfolio.id);setSelected('');});}} className="text-red-700">Xóa</button>
        {portfolio.visibility==='PUBLIC'&&<a className="text-blue-700" href={`?portfolio=${encodeURIComponent(portfolio.id)}`} target="_blank" rel="noreferrer">Mở liên kết công khai</a>}
      </div>
      <form onSubmit={e=>{e.preventDefault();const id=new FormData(e.currentTarget).get('frame');if(id)void act(()=>tv3.link(portfolio.id,String(id)));}} className="flex flex-wrap gap-2">
        <select aria-label="Cuộn phim" value={roll} onChange={e=>{setRoll(e.target.value);setFrames([]);}} className="rounded border p-2"><option value="">Chọn cuộn</option>{rolls.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select>
        <select aria-label="Frame" name="frame" required className="rounded border p-2"><option value="">Chọn Frame đã có scan</option>{frames.map(f=><option key={f.id} value={f.id}>Khung {f.frameNumber}</option>)}</select>
        <button disabled={busy} className="rounded border px-3">Thêm Frame</button>
      </form>
      <ul className="grid gap-3 sm:grid-cols-3">{portfolio.frames.map(frame=><li key={frame.frameId} className="rounded border p-2">
        {frame.scanPath&&<Tv3Image path={frame.scanPath} alt={`Khung ${frame.frameNumber}`} className="max-h-48 object-contain" />}
        <button disabled={busy} onClick={()=>void act(()=>tv3.link(portfolio.id,frame.frameId,true))}>Gỡ khung {frame.frameNumber}</button>
      </li>)}</ul>
    </div>}
  </section>;
}
