/**
 * 3 nút mạng xã hội chuyển động (Facebook, Zalo, Telegram) cố định ở góc dưới bên phải trang Home.
 */
export function FloatingSocialButtons() {
  const items = [
    {
      name: 'Facebook',
      href: 'https://www.facebook.com',
      title: 'Kết nối qua Facebook',
      bgClass: 'bg-[#1877F2] hover:bg-[#0d65d9] shadow-blue-500/35',
      ringClass: 'ring-blue-300/60',
      delay: '0s',
      icon: (
        <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      ),
    },
    {
      name: 'Zalo',
      href: 'https://zalo.me',
      title: 'Nhắn tin qua Zalo',
      bgClass: 'bg-[#0068FF] hover:bg-[#0054d1] shadow-sky-500/35',
      ringClass: 'ring-sky-300/60',
      delay: '0.45s',
      icon: (
        <span className="text-[11px] font-extrabold tracking-tight leading-none">
          Zalo
        </span>
      ),
    },
    {
      name: 'Telegram',
      href: 'https://t.me',
      title: 'Tham gia kênh Telegram',
      bgClass: 'bg-[#229ED9] hover:bg-[#1989bf] shadow-cyan-500/35',
      ringClass: 'ring-cyan-300/60',
      delay: '0.9s',
      icon: (
        <svg className="h-5 w-5 fill-current -translate-x-0.5" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
        </svg>
      ),
    },
  ];

  return (
    <div
      className="fixed bottom-6 right-5 z-40 flex flex-col items-end gap-3"
      aria-label="Kênh kết nối nhanh"
    >
      {items.map((item) => (
        <a
          key={item.name}
          href={item.href}
          target="_blank"
          rel="noreferrer"
          title={item.title}
          aria-label={item.title}
          style={{ animationDelay: item.delay }}
          className={`group relative flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg ring-2 transition-all duration-300 hover:scale-110 animate-float-social ${item.bgClass} ${item.ringClass}`}
        >
          {item.icon}
          <span className="pointer-events-none absolute right-14 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white opacity-0 shadow-md transition-opacity duration-200 group-hover:opacity-100">
            {item.name}
          </span>
        </a>
      ))}
    </div>
  );
}
