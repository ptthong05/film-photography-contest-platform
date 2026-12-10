import React, { useEffect, useState } from 'react';
import { Users, Calendar, Image as ImageIcon, Trophy, TrendingUp } from 'lucide-react';
import { contestService } from '../../../services/contestService';
import { request } from '../../../services/apiClient';

export function StatsSection() {
  const [counts, setCounts] = useState({
    users: 0,
    contests: 0,
    photos: 0,
    awards: 0,
  });

  useEffect(() => {
    let active = true;
    const loadStats = async () => {
      const [contestsRes, usersRes, awardsRes] = await Promise.allSettled([
        contestService.getContests(),
        request<unknown[]>('/users'),
        request<unknown[]>('/results/awards'),
      ]);
      if (!active) return;
      const contestsList = contestsRes.status === 'fulfilled' ? contestsRes.value : [];
      const totalSubmissions = contestsList.reduce((acc, c) => acc + (c.submissionCount ?? 0), 0);
      setCounts({
        users: usersRes.status === 'fulfilled' && Array.isArray(usersRes.value) ? usersRes.value.length : 0,
        contests: contestsList.length,
        photos: totalSubmissions,
        awards: awardsRes.status === 'fulfilled' && Array.isArray(awardsRes.value) ? awardsRes.value.length : 0,
      });
    };
    void loadStats();
    const onRefresh = () => {
      void loadStats();
    };
    window.addEventListener('filmcontest:contests-updated', onRefresh);
    window.addEventListener('filmcontest:submissions-updated', onRefresh);
    window.addEventListener('filmcontest:published-results-updated', onRefresh);
    return () => {
      active = false;
      window.removeEventListener('filmcontest:contests-updated', onRefresh);
      window.removeEventListener('filmcontest:submissions-updated', onRefresh);
      window.removeEventListener('filmcontest:published-results-updated', onRefresh);
    };
  }, []);

  const stats = [
    {
      id: 'users',
      label: 'Người dùng',
      value: counts.users.toLocaleString('vi-VN'),
      change: 'CSDL thực tế',
      icon: Users,
      iconColor: 'text-blue-600',
      bgColor: 'bg-blue-50',
      badgeColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      id: 'contests',
      label: 'Cuộc thi đã tổ chức',
      value: counts.contests.toLocaleString('vi-VN'),
      change: 'Đồng bộ DB',
      icon: Calendar,
      iconColor: 'text-purple-600',
      bgColor: 'bg-purple-50',
      badgeColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      id: 'photos',
      label: 'Tác phẩm dự thi',
      value: counts.photos.toLocaleString('vi-VN'),
      change: 'Thực tế',
      icon: ImageIcon,
      iconColor: 'text-emerald-600',
      bgColor: 'bg-emerald-50',
      badgeColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      id: 'awards',
      label: 'Giải thưởng',
      value: counts.awards.toLocaleString('vi-VN'),
      change: 'Đã công bố',
      icon: Trophy,
      iconColor: 'text-amber-600',
      bgColor: 'bg-amber-50',
      badgeColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
  ];

  return (
    <section className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-14 sm:-mt-16 lg:-mt-20 mb-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.id}
              className="relative bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/90 shadow-xl shadow-slate-900/8 hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 flex items-center justify-between group overflow-hidden"
            >
              {/* Subtle decorative chart wave in background */}
              <div className="absolute right-0 bottom-0 w-28 h-14 opacity-15 pointer-events-none">
                <svg viewBox="0 0 100 40" className="w-full h-full fill-none stroke-emerald-600 stroke-[3]">
                  <path d="M0 35 Q 25 32, 50 20 T 100 8" />
                </svg>
              </div>

              {/* Icon & Label */}
              <div className="flex items-center gap-4 relative z-10">
                <div
                  className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center ${stat.bgColor} ${stat.iconColor} transition-transform group-hover:scale-105 shrink-0`}
                >
                  <Icon className="w-6.5 h-6.5 sm:w-7 sm:h-7" />
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-none mb-1.5">
                    {stat.value}
                  </div>
                  <div className="text-xs sm:text-sm font-medium text-slate-500">
                    {stat.label}
                  </div>
                </div>
              </div>

              {/* Growth Badge */}
              <div
                className={`relative z-10 flex items-center gap-1 text-[11px] sm:text-xs font-bold px-2.5 py-1 rounded-full border ${stat.badgeColor}`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{stat.change}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
