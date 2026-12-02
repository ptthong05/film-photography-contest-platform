import React, { useState } from 'react';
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
  AlertCircle,
  Save,
  FileText,
} from 'lucide-react';
import type { JudgeProfile } from '../../../types/judge';
import { useFetch } from '../../../hooks/useFetch';
import { articleService, type ApiArticle, type ArticleStatus } from '../../../services/articleService';
import { syncPublishedArticles } from '../../home/components/articles/data';
import { AsyncState } from './AsyncState';

interface JudgeArticlesViewProps {
  profile: JudgeProfile | null;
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
  'Kỹ thuật & Thông số',
  'Film Stock & Đánh giá',
  'Cơ bản nhập môn',
  'Phòng tối & Scan',
  'Cảm hứng & Triết lý',
];

const DEFAULT_TAGS = 'Góc nhìn giám khảo, Nhiếp ảnh phim, Kinh nghiệm';
/** Giống giới hạn ảnh đại diện; backend cũng chặn ở mức này */
const MAX_COVER_BYTES = 700 * 1024;
const ACCEPTED_COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

interface Toast {
  type: 'success' | 'error';
  message: string;
}

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleDateString('vi-VN') : '';
}

export function JudgeArticlesView({ profile }: JudgeArticlesViewProps) {
  const { data, isLoading, error, refetch } = useFetch(articleService.getMine);
  const articles = data ?? [];
  const [isComposing, setIsComposing] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Form states
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState(SAMPLE_COVERS[0].url);
  const [readTime, setReadTime] = useState('5 phút đọc');
  const [tagsInput, setTagsInput] = useState(DEFAULT_TAGS);
  const [toast, setToast] = useState<Toast | null>(null);

  const showToast = (message: string, type: Toast['type'] = 'success') => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3500);
  };

  const handleStartNew = () => {
    setEditingId(null);
    setTitle('');
    setCategory(CATEGORIES[0]);
    setExcerpt('');
    setContent('');
    setImageUrl(SAMPLE_COVERS[0].url);
    setReadTime('5 phút đọc');
    setTagsInput(DEFAULT_TAGS);
    setIsComposing(true);
  };

  const handleStartEdit = (article: ApiArticle) => {
    setEditingId(article.id);
    setTitle(article.title);
    setCategory(article.category || CATEGORIES[0]);
    setExcerpt(article.summary || '');
    setContent(article.content);
    setImageUrl(article.coverImage || '');
    setReadTime(article.readTime || '5 phút đọc');
    setTagsInput(article.tags.join(', '));
    setIsComposing(true);
  };

  /** Bài đã xuất bản thay đổi thì nạp lại danh sách ở trang chủ */
  const reloadAll = async () => {
    await Promise.all([refetch(), syncPublishedArticles()]);
  };

  const handleDelete = async (article: ApiArticle) => {
    const where = article.status === 'PUBLISHED' ? ' khỏi hệ thống và mục Tin tức trang chủ' : '';
    if (!window.confirm(`Bạn có chắc chắn muốn xóa bài viết "${article.title}"${where}?`)) return;
    try {
      await articleService.remove(article.id);
      await reloadAll();
      showToast('Đã xóa bài viết thành công.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không xóa được bài viết', 'error');
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ACCEPTED_COVER_TYPES.includes(file.type)) {
      showToast('Ảnh bìa chỉ chấp nhận JPG, PNG hoặc WebP.', 'error');
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      showToast('Ảnh bìa phải nhỏ hơn hoặc bằng 700 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setImageUrl(event.target.result as string);
      }
    };
    reader.readAsDataURL(file);
  };

  const save = async (status: ArticleStatus) => {
    if (!title.trim() || !excerpt.trim() || !content.trim()) {
      showToast('Vui lòng nhập đủ tiêu đề, tóm tắt và nội dung bài viết.', 'error');
      return;
    }
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);
    const draft = {
      title: title.trim(),
      summary: excerpt.trim(),
      content: content.trim(),
      coverImage: imageUrl,
      category,
      tags,
      readTime: readTime.trim(),
      status,
    };

    setIsSaving(true);
    try {
      if (editingId) {
        await articleService.update(editingId, draft);
      } else {
        await articleService.create(draft);
      }
      await reloadAll();
      setIsComposing(false);
      showToast(
        status === 'PUBLISHED'
          ? 'Bài viết đã được xuất bản lên mục Tin tức & Bài viết nổi bật của Trang chủ!'
          : 'Đã lưu bản nháp. Bài chưa hiển thị trên trang chủ.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không lưu được bài viết', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void save('PUBLISHED');
  };

  const publishedCount = articles.filter((item) => item.status === 'PUBLISHED').length;

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed top-5 right-5 z-50 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center gap-3 border font-bold text-sm animate-fade-in ${
            toast.type === 'success' ? 'bg-emerald-600 border-emerald-500' : 'bg-rose-600 border-rose-500'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-white shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-white shrink-0" />
          )}
          <span>{toast.message}</span>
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
              {articles.length} bài viết của bạn · {publishedCount} đã xuất bản
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <PenSquare className="w-6 h-6 text-blue-600" />
            Viết bài & Nhận định chuyên môn
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
            Chia sẻ góc nhìn giám khảo, kinh nghiệm chụp phim và phân tích kỹ thuật. Bài viết đã xuất bản sẽ được hiển thị tại mục <strong>Tin tức</strong> và mục <strong>Bài viết nổi bật</strong> trên trang chủ cho toàn bộ thí sinh và cộng đồng đón đọc.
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

      {/* Mode: Compose or Edit */}
      {isComposing ? (
        <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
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
                  Lưu nháp để viết tiếp sau, hoặc xuất bản để đưa lên trang chủ
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsComposing(false)}
                disabled={isSaving}
                className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => void save('DRAFT')}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-xs rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" /> Lưu nháp
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" /> {isSaving ? 'Đang lưu...' : 'Xuất bản lên Trang chủ'}
              </button>
            </div>
          </div>

          {/* Form fields */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 cols: Main Content */}
            <div className="lg:col-span-2 space-y-5">
              {/* Tiêu đề */}
              <div className="space-y-1.5">
                <label htmlFor="article-title" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Tiêu đề bài viết <span className="text-rose-500">*</span>
                </label>
                <input
                  id="article-title"
                  type="text"
                  required
                  maxLength={255}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Bí quyết bắt trọn ánh sáng vàng (Golden Hour) bằng phim Portra 400..."
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 font-bold text-base text-slate-900 outline-none"
                />
              </div>

              {/* Tóm tắt ngắn (Excerpt) */}
              <div className="space-y-1.5">
                <label htmlFor="article-summary" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Tóm tắt ngắn (Sa-pô giới thiệu) <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="article-summary"
                  required
                  rows={3}
                  maxLength={1000}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="Tóm tắt nội dung chính trong 2-3 câu để thu hút người đọc trên thẻ bài viết..."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 text-sm text-slate-800 outline-none"
                />
              </div>

              {/* Nội dung chi tiết */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="article-content" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Nội dung bài viết chi tiết <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Cách đoạn bằng 1 dòng trống · '# ' đề mục lớn · '## ' đề mục nhỏ
                  </span>
                </div>
                <textarea
                  id="article-content"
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
                <label htmlFor="article-category" className="block text-xs font-bold text-slate-700">Chuyên mục</label>
                <select
                  id="article-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
                >
                  {[...new Set([...CATEGORIES, category])].map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Thời gian đọc */}
              <div className="space-y-1.5">
                <label htmlFor="article-read-time" className="block text-xs font-bold text-slate-700">Thời gian đọc ước tính</label>
                <input
                  id="article-read-time"
                  type="text"
                  maxLength={30}
                  value={readTime}
                  onChange={(e) => setReadTime(e.target.value)}
                  placeholder="5 phút đọc"
                  className="w-full px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs font-medium text-slate-800 outline-none"
                />
              </div>

              {/* Tags */}
              <div className="space-y-1.5">
                <label htmlFor="article-tags" className="block text-xs font-bold text-slate-700">Tags chủ đề (phân cách dấu phẩy, tối đa 10)</label>
                <input
                  id="article-tags"
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="Góc nhìn giám khảo, Phim 35mm, ISO 400"
                  className="w-full px-3 py-2 bg-white rounded-xl border border-slate-300 text-xs font-medium text-slate-800 outline-none"
                />
              </div>

              {/* Ảnh bìa */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-slate-700">Ảnh bìa bài viết</span>
                <div className="aspect-16/10 rounded-xl overflow-hidden border border-slate-300 bg-slate-200 relative group">
                  {imageUrl ? (
                    <img src={imageUrl} alt="Xem trước ảnh bìa" className="w-full h-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-slate-500">Chưa chọn ảnh bìa</div>
                  )}
                </div>

                <div className="space-y-1.5 pt-1">
                  <span className="text-[11px] font-semibold text-slate-500 block">Chọn nhanh ảnh mẫu:</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SAMPLE_COVERS.map((cov) => (
                      <button
                        key={cov.url}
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

                <div className="pt-2">
                  <label htmlFor="article-cover-upload" className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Hoặc tải ảnh từ máy tính (JPG, PNG, WebP ≤ 700 KB):
                  </label>
                  <input
                    id="article-cover-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageUpload}
                    className="block w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                  />
                </div>
              </div>

              {/* Tác giả */}
              <div className="pt-3 border-t border-slate-200">
                <span className="text-xs font-bold text-slate-700 block mb-2">Tác giả bài viết:</span>
                <div className="flex items-center gap-2.5 p-2.5 bg-white rounded-xl border border-slate-200">
                  <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs overflow-hidden shrink-0">
                    {profile?.avatarUrl ? (
                      <img src={profile.avatarUrl} alt="Ảnh đại diện" className="w-full h-full object-cover" />
                    ) : (
                      (profile?.fullName?.trim()[0] ?? 'G').toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{profile?.fullName || 'Giám khảo'}</p>
                    <p className="text-[10px] text-blue-600 font-semibold truncate">Hội đồng Giám khảo</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </form>
      ) : isLoading || error ? (
        <div className="rounded-2xl border border-slate-200 bg-white">
          <AsyncState isLoading={isLoading} error={error} onRetry={() => void refetch()} />
        </div>
      ) : (
        /* List Mode */
        <div className="space-y-4">
          {articles.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
                <Newspaper className="w-7 h-7" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="text-base font-bold text-slate-900">Bạn chưa có bài viết chuyên môn nào</h3>
                <p className="text-xs sm:text-sm text-slate-500">
                  Hãy viết bài chia sẻ kinh nghiệm, phân tích kỹ thuật và nhận định tác phẩm để xuất bản lên mục <strong>Tin tức</strong> của trang chủ!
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
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {articles.map((art) => {
                const isPublished = art.status === 'PUBLISHED';
                return (
                  <div
                    key={art.id}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs hover:shadow-md transition flex flex-col group"
                  >
                    <div className="relative aspect-16/10 bg-slate-100 overflow-hidden">
                      {art.coverImage ? (
                        <img
                          src={art.coverImage}
                          alt={art.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-slate-400">
                          <FileText className="w-8 h-8" />
                        </div>
                      )}
                      {art.category && (
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-600/90 text-white backdrop-blur-xs shadow-xs">
                          {art.category}
                        </span>
                      )}
                      <span
                        className={`absolute top-3 right-3 px-2 py-0.5 rounded-md text-[10px] font-bold text-white shadow-xs ${
                          isPublished ? 'bg-emerald-600' : 'bg-slate-500'
                        }`}
                      >
                        {isPublished ? '● Đã lên trang chủ' : 'Bản nháp'}
                      </span>
                    </div>

                    <div className="p-4.5 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>{formatDate(art.publishedAt ?? art.createdAt)}</span>
                          {art.readTime && (
                            <>
                              <span>•</span>
                              <Clock className="w-3.5 h-3.5" />
                              <span>{art.readTime}</span>
                            </>
                          )}
                        </div>
                        <h3 className="font-bold text-slate-900 text-base leading-snug line-clamp-2 min-w-0 break-words [overflow-wrap:anywhere] [word-break:break-word]">
                          {art.title}
                        </h3>
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed min-w-0 break-words [overflow-wrap:anywhere] [word-break:break-word]">
                          {art.summary}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(art)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(art)}
                            className="inline-flex items-center gap-1 p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold transition cursor-pointer"
                            title="Xóa bài viết"
                            aria-label={`Xóa bài viết ${art.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {isPublished ? (
                          <span className="text-[11px] font-bold text-blue-600 flex items-center gap-1">
                            Hiển thị tại Home & Tin tức <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-500">Chưa xuất bản</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
