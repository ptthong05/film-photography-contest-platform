import { useEffect, useState, type FormEvent } from 'react';
import { tv3, type Catalog, type CatalogType } from '../../../services/tv3Service';

const titles:Record<CatalogType,string>={FILM_BRAND:'Hãng phim',FILM_STOCK:'Dòng phim',FILM_FORMAT:'Định dạng',CAMERA:'Máy ảnh',LENS:'Ống kính',LAB:'Lab'};
export function MasterDataPanel() {
  const [items,setItems]=useState<Catalog[]>([]);
  const [type,setType]=useState<CatalogType>('FILM_BRAND');
  const [editing,setEditing]=useState<Catalog|null>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [revision,refresh]=useState(0);
  useEffect(()=>{
    let active=true;
    tv3.catalog(true).then(result=>{if(active)setItems(result);}).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[revision]);
  async function act(task:()=>Promise<unknown>) {
    setBusy(true);setError('');
    try{await task();refresh(n=>n+1);}
    catch(err){setError(err instanceof Error?err.message:'Không lưu được danh mục.');}
    finally{setBusy(false);}
  }
  function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();const form=e.currentTarget;const data=new FormData(form);
    void act(async()=>{await tv3.saveCatalog({type,name:String(data.get('name')),brandId:type==='FILM_STOCK'?String(data.get('brandId')):null,active:data.has('active')},editing?.id);setEditing(null);form.reset();});
  }
  return <section className="space-y-3 rounded-xl border bg-white p-4">
    <h2 className="text-lg font-bold">Danh mục phim và thiết bị</h2>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    <label>Loại <select value={type} onChange={e=>{setType(e.target.value as CatalogType);setEditing(null);}} className="rounded border p-2">
      {Object.entries(titles).map(([id,title])=><option key={id} value={id}>{title}</option>)}
    </select></label>
    <form key={editing?.id??type} onSubmit={save} className="flex flex-wrap gap-2">
      <input name="name" aria-label="Tên mục" placeholder="Tên mục" required maxLength={120} defaultValue={editing?.name} className="rounded border p-2" />
      {type==='FILM_STOCK'&&<select aria-label="Hãng phim" name="brandId" required defaultValue={editing?.brandId??''} className="rounded border p-2">
        <option value="">Chọn hãng phim</option>{items.filter(i=>i.type==='FILM_BRAND'&&i.active).map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select>}
      <label><input type="checkbox" name="active" defaultChecked={editing?.active??true} /> Đang dùng</label>
      <button disabled={busy} className="rounded bg-[#0B356B] px-4 text-white">{editing?'Lưu thay đổi':'Thêm mục'}</button>
      {editing&&<button type="button" onClick={()=>setEditing(null)}>Hủy</button>}
    </form>
    <ul className="divide-y">{items.filter(i=>i.type===type).map(i=><li key={i.id} className="flex gap-3 py-2">
      <span className="flex-1">{i.name}{i.active?'':' · Ngừng dùng'}</span>
      <button onClick={()=>setEditing(i)}>Sửa</button>
      {i.active&&<button disabled={busy} onClick={()=>void act(()=>tv3.deactivate(i.id))} className="text-red-700">Ngừng dùng</button>}
    </li>)}</ul>
  </section>;
}
