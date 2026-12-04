import React, { useState } from 'react';
import type { Portal } from '../../types/portal';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { StatsSection } from './components/StatsSection';
import { LiveContestsSection, type ContestItem } from './components/LiveContestsSection';
import { FeaturedArticlesSection } from './components/FeaturedArticlesSection';
import { ExhibitionSection } from './components/ExhibitionSection';
import { LeaderboardSection } from './components/LeaderboardSection';
import { AiTechSection } from './components/AiTechSection';
import { FaqSection } from './components/FaqSection';
import { ContestStepsGuideSection } from './components/ContestStepsGuideSection';
import { Footer } from './components/Footer';
import { ContestDetailModal } from './components/ContestDetailModal';

interface HomePageProps {
  onSelectPortal: (portal: Portal) => void;
  onOpenAuth?: (mode: 'LOGIN' | 'REGISTER') => void;
  onOpenContestDetail?: (contestId: string) => void;
  onOpenPhotoDetail?: (photoId: string) => void;
  onOpenArticleDetail?: (articleId: string) => void;
  onOpenAuthorProfile?: (authorName: string) => void;
  onViewAllArticles?: () => void;
}

export default function HomePage({
  onSelectPortal,
  onOpenAuth,
  onOpenContestDetail,
  onOpenPhotoDetail,
  onOpenArticleDetail,
  onOpenAuthorProfile,
  onViewAllArticles,
}: HomePageProps) {
  const [activeTab, setActiveTab] = useState<string>('Trang chủ');
  const [selectedContest, setSelectedContest] = useState<ContestItem | null>(null);

  const handleNavigateTab = (tab: string) => {
    setActiveTab(tab);
    if (tab === 'Cuộc thi') {
      onSelectPortal('CONTESTS');
    } else if (tab === 'Bảng xếp hạng') {
      onSelectPortal('LEADERBOARD');
    } else if (tab === 'Tin tức') {
      if (onViewAllArticles) {
        onViewAllArticles();
      } else {
        onSelectPortal('ARTICLES');
      }
    } else if (tab === 'Kho ảnh đạt giải') {
      onSelectPortal('WINNING_PHOTOS');
    } else if (tab === 'Hướng dẫn') {
      onSelectPortal('GUIDE');
    } else if (tab === 'Trang chủ') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };


  const handleRegister = () => {
    if (onOpenAuth) {
      onOpenAuth('REGISTER');
    } else {
      onSelectPortal('AUTH');
    }
  };

  const handleLogin = () => {
    if (onOpenAuth) {
      onOpenAuth('LOGIN');
    } else {
      onSelectPortal('AUTH');
    }
  };

  const handleExploreClick = () => {
    onSelectPortal('CONTESTS');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-blue-100 selection:text-blue-900">

      {/* 1. Header / Navbar */}
      <Navbar
        activeTab={activeTab}
        onNavigateTab={handleNavigateTab}
        onSelectPortal={onSelectPortal}
        onOpenContests={handleExploreClick}
        onLoginClick={handleLogin}
        onRegisterClick={handleRegister}
        onGoHome={() => handleNavigateTab('Trang chủ')}
      />

      {/* Main Home Content */}
      <main className="flex-1">
        {/* 2. Hero Section */}
        <HeroSection
          onRegisterClick={handleRegister}
          onExploreClick={handleExploreClick}
        />

        {/* 3. Stats / Metrics Row */}
        <StatsSection />

        {/* 4. Cuộc thi nổi bật (Featured Contests) */}
        <div id="featured-contests">
          <LiveContestsSection
            onSelectContest={(contest) => {
              if (onOpenContestDetail) {
                onOpenContestDetail(contest.id);
              } else {
                setSelectedContest(contest);
              }
            }}
            onViewAll={handleExploreClick}
          />
        </div>

        {/* 5. Bài viết nổi bật (Featured Articles) */}
        <div id="featured-articles">
          <FeaturedArticlesSection
            onSelectArticle={(article) => {
              if (onOpenArticleDetail) {
                onOpenArticleDetail(article.id);
              } else {
                onSelectPortal('ARTICLE_DETAIL');
              }
            }}
            onViewAll={() => {
              if (onViewAllArticles) {
                onViewAllArticles();
              } else {
                onSelectPortal('ARTICLES');
              }
            }}
          />
        </div>

        {/* 6. Kho ảnh đạt giải tiêu biểu (Exhibition Gallery) */}
        <div id="exhibition-gallery">
          <ExhibitionSection
            onSelectPhoto={onOpenPhotoDetail}
            onExploreMore={() => {
              onSelectPortal('WINNING_PHOTOS');
            }}
          />
        </div>

        {/* 6.5. Bảng xếp hạng 10 thí sinh đạt giải xuất sắc */}
        <div id="home-leaderboard">
          <LeaderboardSection
            onViewAll={() => onSelectPortal('LEADERBOARD')}
            onSelectAuthor={(authorName) => {
              if (onOpenAuthorProfile) {
                onOpenAuthorProfile(authorName);
              } else {
                // Fallback khi HomePage được render độc lập (không qua root):
                // giữ hành vi cũ để không gãy luồng điều hướng.
                try {
                  localStorage.setItem('film_contest_selected_author_name', authorName);
                } catch {}
                onSelectPortal('AUTHOR_PROFILE');
              }
            }}
          />
        </div>

        {/* 7. Công nghệ AI hỗ trợ cuộc thi ảnh phim */}
        <AiTechSection />

        {/* 8. Câu hỏi thường gặp & Hỗ trợ (FAQ) */}
        <FaqSection />

        {/* 9. Hướng dẫn các bước tham gia cuộc thi */}
        <ContestStepsGuideSection
          onSelectPortal={onSelectPortal}
          onOpenAuth={onOpenAuth}
        />
      </main>

      {/* 10. Footer */}
      <Footer onSelectPortal={onSelectPortal} onGoHome={() => handleNavigateTab('Trang chủ')} />

      {/* Interactive Contest Detail Modal */}
      {selectedContest && (
        <ContestDetailModal
          contest={selectedContest}
          onClose={() => setSelectedContest(null)}
          onRegisterSubmit={() => {
            handleRegister();
          }}
        />
      )}
    </div>
  );
}
