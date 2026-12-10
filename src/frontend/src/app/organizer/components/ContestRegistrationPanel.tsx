import { useEffect, useState } from 'react';
import { registrationService, type RegistrationItem } from '../../../services/registrationService';

export function ContestRegistrationPanel({
  contestId,
}: {
  contestId: string;
  createdById?: string | null;
}) {
  const [items, setItems] = useState<RegistrationItem[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    registrationService.getRegistrationsByContest(contestId)
      .then(result => { if (active) setItems(result); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [contestId]);
  async function review(id: number, status: 'APPROVED' | 'REJECTED') {
    setBusy(true);
    setError('');
    try {
      const updated = await registrationService.reviewRegistration(id, status);
      setItems(current => current.map(item => item.id === id ? updated : item));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không duyệt được đăng ký.');
    } finally { setBusy(false); }
  }
  return <section className="space-y-2 rounded-xl border bg-white p-4">
    <h2 className="font-bold">Đăng ký tham gia</h2>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!error && items.length === 0 && <p>Chưa có đơn đăng ký.</p>}
    <ul className="divide-y">{items.map(item => <li key={item.id} className="flex flex-wrap items-center gap-3 py-2">
      <span className="flex-1">Đơn #{item.id} · {item.userId} · {item.status}</span>
      {item.status === 'PENDING' && <>
        <button disabled={busy} onClick={() => void review(item.id, 'APPROVED')} className="rounded border px-2">Chấp nhận</button>
        <button disabled={busy} onClick={() => void review(item.id, 'REJECTED')} className="rounded border px-2 text-red-700">Từ chối</button>
      </>}
    </li>)}</ul>
  </section>;
}
