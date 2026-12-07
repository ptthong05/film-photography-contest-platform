import { useEffect, useState, type FormEvent } from 'react';
import { Tv3Image } from './Tv3Image';
import { tv3, type HistoryEvent } from '../services/tv3Service';

export function SubmissionEvidence({id, manager = false, pending}: {id:string; manager?:boolean; pending:boolean}) {
  const [history,setHistory] = useState<HistoryEvent[]>([]);
  const [state,setState] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [revision,setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([tv3.history(id),tv3.context(id)]).then(([events,context])=>{
      if(active){setHistory(events);setState(context.evidenceState);}
    }).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[id,revision]);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form=e.currentTarget;
    const data=new FormData(form);
    setBusy(true);setError('');
    try {
      if(manager) await tv3.askEvidence(id,String(data.get('reason')));
      else {
        const file=data.get('file');
        if(!(file instanceof File)||!file.size) throw new Error('Vui lòng chọn ảnh bằng chứng.');
        await tv3.provideEvidence(id,file,String(data.get('note') ?? ''));
      }
      form.reset();setRevision(value=>value+1);
    } catch(err) {setError(err instanceof Error ? err.message : 'Không lưu được bằng chứng.');}
    finally {setBusy(false);}
  }
  return <section className="space-y-3 rounded-xl border bg-white p-4">
    <h3 className="font-bold">Lịch sử xác minh</h3>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <p>Trạng thái bằng chứng: {({NONE:'Chưa yêu cầu',REQUESTED:'Đang chờ thí sinh',PROVIDED:'Đã bổ sung'} as Record<string,string>)[state] || 'Đang tải…'}</p>
    {pending && state && (manager ? state!=='REQUESTED' : state==='REQUESTED') && <form onSubmit={submit} className="flex flex-wrap gap-2">
      {manager ? <input name="reason" required maxLength={1000} placeholder="Lý do yêu cầu" aria-label="Lý do yêu cầu" className="rounded border p-2" /> :
       <><label>Ảnh bằng chứng <input name="file" type="file" accept="image/*" required /></label><input name="note" placeholder="Ghi chú" aria-label="Ghi chú" maxLength={1000} className="rounded border p-2" /></>}
      <button disabled={busy} className="rounded bg-[#0B356B] px-4 py-2 text-white">{manager?'Yêu cầu bằng chứng':'Gửi bằng chứng'}</button>
    </form>}
    <ul className="space-y-2">{history.map(event=><li key={event.id} className="rounded border p-2">
      <strong>{({EVIDENCE_REQUESTED:'Yêu cầu bổ sung',EVIDENCE_PROVIDED:'Đã gửi bằng chứng',VERIFIED:'Đã duyệt',REJECTED:'Đã từ chối'} as Record<string,string>)[event.action] ?? event.action}</strong>
      <p>{event.actorRole} · {new Date(event.createdAt).toLocaleString('vi-VN')} · {event.reason}</p>
      {event.evidencePath && <Tv3Image path={event.evidencePath} alt="Bằng chứng xác minh" className="max-h-48 object-contain" />}
    </li>)}</ul>
  </section>;
}
