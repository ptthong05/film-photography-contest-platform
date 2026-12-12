import React, { useState, useEffect } from 'react';
import {
  PenSquare,
  Sparkles,
  Newspaper,
  Calendar,
  Trash2,
  Edit3,
  CheckCircle2,
  Plus,
  ArrowLeft,
  Image as ImageIcon,
  Send,
  Clock,
  Flame,
  Upload,
  FileText,
  AlertCircle,
} from 'lucide-react';
import type { JudgeProfile } from '../../../types/judge';
import {
  getCustomArticles,
  saveCustomArticle,
  deleteCustomArticle,
  type ArticleItem
} from '../../home/components/articles/data';
import {
  articleService,
  mapApiArticleToUi,
  resolveArticleAssetUrl,
  stableNumericAuthorId,
} from '../../../services/articleService';
import { authService } from '../../../services/authService';
import { DEFAULT_PAGE_SIZE, Pagination, paginateItems } from '../../../components/Pagination';

interface JudgeArticlesViewProps {
  profile: JudgeProfile | null;
  onViewArticleDetail?: (articleId: string) => void;
}

const SAMPLE_COVERS = [
  {
    label: 'Ảnh phố analog (35mm)',
    url: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1200&q=80',
  },
  {
    label: 'Cuộn phim & Máy cơ',
    url: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=80',
  },
  {
    label: 'Phòng tối Darkroom',
    url: 'https://images.unsplash.com/photo-1452780212940-6f5c0d14d848?auto=format&fit=crop&w=1200&q=80',
  },
  {
    label: 'Hạt grain & Chân dung',
    url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
  },
];

const CATEGORIES = [
  'Góc nhìn giám khảo',
  'Cơ bản',
  'Kỹ thuật',
  'Film Stock',
  'Hậu kỳ & Scan',
  'Phòng tối',
  'Thiết bị',
  'Cảm hứng',
];

export function JudgeArticlesView({ profile }: JudgeArticlesViewProps) {
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [spotlightArticle, setSpotlightArticle] = useState<ArticleItem | null>(null);
  const [page, setPage] = useState(1);
  const [isComposing, setIsComposing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState(SAMPLE_COVERS[0].url);
  const [readTime, setReadTime] = useState('5 phút đọc');
  const [tagsInput, setTagsInput] = useState('Góc nhìn giám khảo, Nhiếp ảnh phim, Kinh nghiệm');
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadArticles = React.useCallback(async () => {
    const authUser = authService.getCurrentUser();
    const numericAuthorId = stableNumericAuthorId(authUser?.id);
    const judgeName = profile?.fullName || authUser?.fullName || 'Giám khảo';
    const judgeAvatar = profile?.avatarUrl || authUser?.avatarUrl || undefined;

    try {
      const [mine, published] = await Promise.all([
        articleService.getMyArticles().catch(() => articleService.getArticlesByAuthor(numericAuthorId).catch(() => [])),
        articleService.getPublishedArticles().catch(() => []),
      ]);
      const mappedPublished = published.map((item) => mapApiArticleToUi(item));
      setSpotlightArticle(mappedPublished[0] ?? null);
      setArticles(
        mine.map((item) => mapApiArticleToUi(item, judgeName, judgeAvatar)),
      );
      return;
    } catch {
      // Fallback sang dữ liệu cục bộ nếu chưa có backend
    }
    const local = getCustomArticles();
    setSpotlightArticle(local[0] ?? null);
    setArticles(local);
  }, [profile?.avatarUrl, profile?.fullName]);

  useEffect(() => {
    void loadArticles();
    const onRefresh = () => {
      void loadArticles();
    };
    window.addEventListener('filmcontest:articles-updated', onRefresh);
    window.addEventListener('storage', onRefresh);
    return () => {
      window.removeEventListener('filmcontest:articles-updated', onRefresh);
      window.removeEventListener('storage', onRefresh);
    };
  }, [loadArticles]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleStartNew = () => {
    setEditingId(null);
    setTitle('');
    setCategory(CATEGORIES[0]);
    setExcerpt('');
    setContent('');
    setImageUrl(SAMPLE_COVERS[0].url);
    setReadTime('5 phút đọc');
    setTagsInput('Góc nhìn giám khảo, Nhiếp ảnh phim, Kinh nghiệm');
    setFormError(null);
    setIsComposing(true);
  };

  const handleStartEdit = (article: ArticleItem) => {
    setEditingId(article.id);
    setTitle(article.title);
    setCategory(CATEGORIES.includes(article.category) ? article.category : CATEGORIES[0]);
    setExcerpt(article.excerpt);
    setContent(
      article.contentHtml
        ? article.contentHtml
            .replace(/<div[^>]*>/gi, '')
            .replace(/<\/div>/gi, '')
            .replace(/<h2[^>]*>(.*?)<\/h2>/gi, '# $1\n\n')
            .replace(/<h3[^>]*>(.*?)<\/h3>/gi, '## $1\n\n')
            .replace(/<p[^>]*>/gi, '')
            .replace(/<\/p>/gi, '\n\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim()
        : article.excerpt
    );
    setImageUrl(article.image);
    setReadTime(article.readTime || '5 phút đọc');
    setTagsInput((article.tags || []).join(', '));
    setFormError(null);
    setIsComposing(true);
  };

  const handleDelete = async (id: string) => {
    const numericId = Number(id);
    if (!Number.isNaN(numericId) && Number.isInteger(numericId) && numericId > 0) {
      try {
        await articleService.deleteArticle(numericId);
        setConfirmDeleteId(null);
        window.dispatchEvent(new Event('filmcontest:articles-updated'));
        window.dispatchEvent(new Event('storage'));
        await loadArticles();
        showToast('Đã xóa bài viết khỏi CSDL thành công.');
        return;
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Không thể xóa bài viết trên máy chủ.');
        return;
      }
    }
    deleteCustomArticle(id);
    setConfirmDeleteId(null);
    await loadArticles();
    showToast('Đã xóa bài viết thành công.');
  };

  const handlePublishDraft = async (id: string) => {
    const numericId = Number(id);
    if (Number.isNaN(numericId) || !Number.isInteger(numericId)) return;
    try {
      await articleService.publishArticle(numericId);
      window.dispatchEvent(new Event('filmcontest:articles-updated'));
      window.dispatchEvent(new Event('storage'));
      await loadArticles();
      showToast('Bài viết đã xuất bản và đưa lên vị trí Tâm điểm mục Tin tức Trang chủ!');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể xuất bản bài viết.');
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Ảnh bìa bài viết tối đa 5 MB.');
      return;
    }
    setFormError(null);
    setIsUploadingCover(true);
    try {
      const uploaded = await articleService.uploadCover(file);
      setImageUrl(uploaded.url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không tải được ảnh bìa lên máy chủ.';
      setFormError(msg);
    } finally {
      setIsUploadingCover(false);
    }
  };

  const submitArticle = async (targetStatus: 'PUBLISHED' | 'DRAFT') => {
    if (!title.trim()) {
      setFormError('Vui lòng nhập tiêu đề bài viết!');
      return;
    }
    if (!excerpt.trim()) {
      setFormError('Vui lòng nhập tóm tắt ngắn cho bài viết!');
      return;
    }
    if (!content.trim()) {
      setFormError('Vui lòng nhập nội dung bài viết!');
      return;
    }
    setFormError(null);

    const authUser = authService.getCurrentUser();
    const numericAuthorId = stableNumericAuthorId(authUser?.id);
    const judgeName = profile?.fullName || authUser?.fullName || 'Giám khảo';
    const judgeAvatar = profile?.avatarUrl || authUser?.avatarUrl || undefined;

    const safeCoverImage =
      imageUrl && imageUrl.length <= 500 && !imageUrl.startsWith('data:')
        ? imageUrl
        : SAMPLE_COVERS[0].url;

    const existingNumericId = editingId ? Number(editingId) : NaN;
    setIsSaving(true);
    try {
      const payload = {
        title: title.trim(),
        summary: excerpt.trim(),
        content: content.trim(),
        coverImage: safeCoverImage,
        category,
        readTime: readTime.trim() || '5 phút đọc',
        tags: tagsInput.trim(),
        authorId: numericAuthorId,
        authorName: judgeName,
        authorAvatar: judgeAvatar && judgeAvatar.length <= 500 ? judgeAvatar : undefined,
        status: targetStatus,
      };
      if (editingId && !Number.isNaN(existingNumericId) && Number.isInteger(existingNumericId)) {
        await articleService.updateArticle(existingNumericId, payload);
      } else {
        await articleService.createArticle(payload);
      }
      window.dispatchEvent(new Event('filmcontest:articles-updated'));
      window.dispatchEvent(new Event('storage'));
      await loadArticles();
      setIsComposing(false);
      showToast(
        targetStatus === 'DRAFT'
          ? 'Đã lưu bản nháp bài viết.'
          : editingId
          ? 'Đã cập nhật bài viết trên Trang chủ thành công!'
          : 'Bài viết mới đã được xuất bản và đưa lên vị trí Tâm điểm mục Tin tức Trang chủ!',
      );
      return;
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      const isNetworkDown = /Failed to fetch|NetworkError|Load failed/i.test(message);
      if (!isNetworkDown) {
        setFormError(message || 'Không lưu được bài viết. Vui lòng thử lại.');
        return;
      }
    } finally {
      setIsSaving(false);
    }

    // Tạo HTML từ content (fallback cục bộ)
    const paragraphs = content
      .split('\n\n')
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        if (p.startsWith('# ')) {
          return `<h2 class="text-xl sm:text-2xl font-bold text-slate-900 mt-6 mb-3 min-w-0 break-words [overflow-wrap:anywhere] [word-break:break-word]">${p.replace(/^#\s*/, '')}</h2>`;
        }
        if (p.startsWith('## ')) {
          return `<h3 class="text-lg font-bold text-slate-800 mt-4 mb-2 min-w-0 break-words [overflow-wrap:anywhere] [word-break:break-word]">${p.replace(/^##\s*/, '')}</h3>`;
        }
        return `<p class="mb-4 text-slate-700 leading-relaxed text-base min-w-0 break-words [overflow-wrap:anywhere] [word-break:break-word] text-justify whitespace-pre-wrap">${p}</p>`;
      })
      .join('\n');

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    const dateStr = new Date().toLocaleDateString('vi-VN');
    const articleId = editingId || `art-judge-${Date.now()}`;

    const judgeAvatarForFallback =
      judgeAvatar ||
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80';

    const newArticle: ArticleItem = {
      id: articleId,
      title: title.trim(),
      date: dateStr,
      image: imageUrl,
      category,
      readTime: readTime || '5 phút đọc',
      views: editingId ? (articles.find((a) => a.id === editingId)?.views ?? 125) : 1,
      likes: editingId ? (articles.find((a) => a.id === editingId)?.likes ?? 18) : 1,
      excerpt: excerpt.trim(),
      author: {
        name: judgeName,
        avatar: judgeAvatarForFallback,
        role: 'Hội đồng Giám khảo FilmContest',
      },
      tags: tags.length > 0 ? tags : ['Góc nhìn giám khảo', 'Nhiếp ảnh phim'],
      toc: [
        { id: 'tong-quan', title: '1. Góc nhìn chuyên môn & Tổng quan', level: 2 },
        { id: 'phan-tich-chi-tiet', title: '2. Phân tích chi tiết & Kinh nghiệm thực chiến', level: 2 },
        { id: 'loi-khuyen-giam-khao', title: '3. Lời khuyên dành cho các thí sinh', level: 2 },
      ],
      contentHtml: paragraphs,
      status: targetStatus,
    };

    saveCustomArticle(newArticle);
    setIsComposing(false);
    showToast(
      editingId
        ? 'Đã cập nhật bài viết thành công!'
        : 'Bài viết đã được xuất bản trực tiếp lên mục Tin tức & Bài viết nổi bật của Trang chủ!'
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitArticle('PUBLISHED');
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center gap-3 border border-emerald-500 font-bold text-sm animate-fade-in">
          <CheckCircle2 className="w-5 h-5 text-white shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header View */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" /> Xuất bản ra Trang chủ
            </span>
            <span className="text-xs font-semibold text-slate-500">
              {articles.length} bài viết của bạn
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <PenSquare className="w-6 h-6 text-blue-600" />
            Viết bài & Nhận định chuyên môn
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
            Chia sẻ góc nhìn giám khảo, kinh nghiệm chụp phim và phân tích kỹ thuật. Bài viết của bạn sẽ được hiển thị trực tiếp tại mục <strong>Tin tức</strong> và mục <strong>Bài viết nổi bật</strong> trên trang chủ cho toàn bộ thí sinh và cộng đồng đón đọc.
          </p>
        </div>

        {!isComposing && (
          <button
            type="button"
            onClick={handleStartNew}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm transition active:scale-95 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" /> Viết bài mới
          </button>
        )}
      </div>

      {/* Spotlight Status Banner on Home News */}
      {spotlightArticle && !isComposing && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50 via-amber-50/70 to-white px-5 py-4 shadow-xs">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white shadow-xs">
              <Flame className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
                Bài viết tâm điểm hiện tại trên Trang chủ (Tin tức)
              </p>
              <p className="text-sm font-bold text-slate-900 truncate">
                {spotlightArticle.title}
              </p>
              <p className="text-xs text-slate-500">
                Tác giả: <span className="font-semibold text-slate-700">{spotlightArticle.author.name}</span> • {spotlightArticle.date} — Bài mới xuất bản sẽ tự động lên làm Tâm điểm.
              </p>
            </div>
          </div>
        </div>
      )}

      {formError && !isComposing && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {/* Mode: Compose or Edit */}
      {isComposing ? (
        <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsComposing(false)}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                title="Quay lại"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingId ? 'Chỉnh sửa bài viết' : 'Soạn thảo bài viết mới'}
                </h2>
                <p className="text-xs text-slate-500">
                  Điền nội dung chuyên môn và nhấn xuất bản — bài mới nhất sẽ tự động lên làm Bài viết tâm điểm tại mục Tin tức
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsComposing(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isSaving || isUploadingCover}
                onClick={() => void submitArticle('DRAFT')}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-4 h-4" /> Lưu bản nháp
              </button>
              <button
                type="submit"
                disabled={isSaving || isUploadingCover}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" /> {isSaving ? 'Đang xuất bản...' : 'Xuất bản lên Trang chủ'}
              </button>
            </div>
          </div>

          {formError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Form fields */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 cols: Main Content */}
            <div className="lg:col-span-2 space-y-5">
              {/* Tiêu đề */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Tiêu đề bài viết <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Bí quyết bắt trọn ánh sáng vàng (Golden Hour) bằng phim Portra 400..."
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 font-bold text-base text-slate-900 outline-none"
                />
              </div>

              {/* Tóm tắt ngắn (Excerpt) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Tóm tắt ngắn (Sa-pô giới thiệu) <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="Tóm tắt nội dung chính trong 2-3 câu để thu hút người đọc trên thẻ bài viết..."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 text-sm text-slate-800 outline-none"
                />
              </div>

              {/* Nội dung chi tiết */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Nội dung bài viết chi tiết <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Dùng '# Tiêu đề mục' để tạo đề mục lớn
                  </span>
                </div>
                <textarea
                  required
                  rows={12}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Nhập nội dung bài viết chuyên sâu của bạn ở đây. Chia sẻ kinh nghiệm, nhận định kỹ thuật hoặc câu chuyện tác nghiệp..."
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 text-sm text-slate-800 leading-relaxed outline-none font-mono"
                />
              </div>
            </div>

            {/* Right 1 col: Settings & Cover Image */}
            <div className="space-y-5 bg-slate-50 p-5 rounded-2xl border border-slate-200">
              <h3 className="font-bold text-sm text-slate-900 border-b border-slate-200 pb-2 flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-blue-600" /> Cấu hình xuất bản
              </h3>

              {/* Chuyên mục */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">Chuyên mục</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Thời gian đọc */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">Thời gian đọc ước tính</label>
                <input
                  type="text"
                  value={readTime}
                  onChange={(e) => setReadTime(e.target.value)}
                  placeholder="5 phút đọc"
                  className="w-full px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs font-medium text-slate-800 outline-none"
                />
              </div>

              {/* Tags */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">Tags chủ đề (phân cách dấu phẩy)</label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="Góc nhìn giám khảo, Phim 35mm, ISO 400"
                  className="w-full px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs font-medium text-slate-800 outline-none"
                />
              </div>

              {/* Ảnh bìa */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">Ảnh bìa bài viết</label>
                <div className="aspect-16/10 rounded-xl overflow-hidden border border-slate-300 bg-slate-200 relative group">
                  <img
                    src={resolveArticleAssetUrl(imageUrl) || imageUrl}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                  {isUploadingCover && (
                    <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center text-white text-xs font-bold">
                      Đang tải ảnh lên máy chủ...
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 pt-1">
                  <span className="text-[11px] font-semibold text-slate-500 block">Chọn nhanh ảnh mẫu:</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SAMPLE_COVERS.map((cov, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setImageUrl(cov.url)}
                        className={`text-left p-1.5 text-[11px] font-medium rounded-lg border transition truncate cursor-pointer ${
                          imageUrl === cov.url
                            ? 'bg-blue-100 text-blue-800 border-blue-400 font-bold'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                        title={cov.label}
                      >
                        {cov.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Hoặc tải ảnh từ máy tính (PNG/JPG/WebP, tối đa 5MB):
                  </label>
                  <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{isUploadingCover ? 'Đang tải ảnh...' : 'Chọn tệp ảnh bìa'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={isUploadingCover}
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Tác giả */}
              <div className="pt-3 border-t border-slate-200">
                <span className="text-xs font-bold text-slate-700 block mb-2">Tác giả bài viết:</span>
                <div className="flex items-center gap-2.5 p-2.5 bg-white rounded-xl border border-slate-200">
                  <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs overflow-hidden shrink-0">
                    {profile?.avatarUrl ? (
                      <img src={profile.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                    ) : (
                      'GK'
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {profile?.fullName || 'Trần Thị Bình'}
                    </p>
                    <p className="text-[10px] text-blue-600 font-semibold truncate">Hội đồng Giám khảo</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </form>
      ) : (
        /* List Mode */
        <div className="space-y-4">
          {articles.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                <Newspaper className="w-7 h-7" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="text-base font-bold text-slate-900">
                  Bạn chưa xuất bản bài viết chuyên môn nào
                </h3>
                <p className="text-xs sm:text-sm text-slate-500">
                  Hãy viết bài chia sẻ kinh nghiệm, phân tích kỹ thuật và nhận định tác phẩm để xuất bản trực tiếp lên mục <strong>Tin tức</strong> của trang chủ!
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartNew}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-sm transition active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Bắt đầu viết bài đầu tiên
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {(() => {
                const {
                  currentPage,
                  pageCount,
                  pageItems: pagedArticles,
                } = paginateItems(articles, page, DEFAULT_PAGE_SIZE);
                return (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {pagedArticles.map((art) => {
                        const isDraft = art.status === 'DRAFT';
                        const isSpotlight = !isDraft && spotlightArticle?.id === art.id;
                        return (
                          <div
                            key={art.id}
                            className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs hover:shadow-md transition flex flex-col group"
                          >
                            <div className="relative aspect-16/10 bg-slate-100 overflow-hidden">
                              <img
                                src={art.image}
                                alt={art.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              />
                              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-600/90 text-white backdrop-blur-xs shadow-xs">
                                {art.category}
                              </span>
                              {isDraft ? (
                                <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500 text-white shadow-xs">
                                  Bản nháp
                                </span>
                              ) : isSpotlight ? (
                                <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-600 text-white shadow-xs">
                                  <Flame className="w-3 h-3" /> Đang là Tâm điểm
                                </span>
                              ) : (
                                <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-600 text-white shadow-xs">
                                  ● Đã lên Tin tức
                                </span>
                              )}
                            </div>

                            <div className="p-4.5 flex-1 flex flex-col justify-between space-y-3">
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                                  <Calendar className="w-3.5 h-3.5" />
                                  <span>{art.date}</span>
                                  <span>•</span>
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>{art.readTime}</span>
                                </div>
                                <h3 className="font-bold text-slate-900 text-base leading-snug line-clamp-2 min-w-0 break-words [overflow-wrap:anywhere] [word-break:break-word]">
                                  {art.title}
                                </h3>
                                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed min-w-0 break-words [overflow-wrap:anywhere] [word-break:break-word]">
                                  {art.excerpt}
                                </p>
                              </div>

                              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleStartEdit(art)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" /> Sửa
                                  </button>
                                  {isDraft && (
                                    <button
                                      type="button"
                                      onClick={() => void handlePublishDraft(art.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer"
                                    >
                                      <Send className="w-3.5 h-3.5" /> Xuất bản
                                    </button>
                                  )}
                                  {confirmDeleteId === art.id ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => void handleDelete(art.id)}
                                        className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 cursor-pointer"
                                      >
                                        Xác nhận xoá
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-semibold hover:bg-slate-200 cursor-pointer"
                                      >
                                        Huỷ
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(art.id)}
                                      className="inline-flex items-center gap-1 p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold transition cursor-pointer"
                                      title="Xóa bài viết"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>

                                <span className="text-[11px] font-bold text-blue-600 flex items-center gap-1">
                                  {isDraft ? 'Chưa công khai' : isSpotlight ? 'Vị trí #1 Tâm điểm' : 'Hiển thị tại Tin tức'}
                                  {!isDraft && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <Pagination
                      page={currentPage}
                      totalPages={pageCount}
                      totalItems={articles.length}
                      pageSize={DEFAULT_PAGE_SIZE}
                      itemLabel="bài viết"
                      onChange={setPage}
                    />
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
