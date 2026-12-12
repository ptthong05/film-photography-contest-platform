import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { authService, validateStrongPassword } from '../../../services/authService';
import { Toast, type ToastNotice } from '../../../components/Toast';

interface ForgotPasswordFormProps {
  initialEmail?: string;
  initialCode?: string;
  onSwitchToLogin: (prefillEmail?: string) => void;
}

export function ForgotPasswordForm({
  initialEmail = '',
  initialCode = '',
  onSwitchToLogin,
}: ForgotPasswordFormProps) {
  const [step, setStep] = useState<'EMAIL' | 'RESET'>(() => (initialCode ? 'RESET' : 'EMAIL'));
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState(initialCode);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [emailStatusMessage, setEmailStatusMessage] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<ToastNotice | null>(null);

  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
    if (initialCode) {
      setCode(initialCode);
      setStep('RESET');
    }
  }, [initialEmail, initialCode]);

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }

    setErrorMessage(null);
    setIsSendingEmail(true);
    try {
      const result = await authService.forgotPassword(cleanEmail);
      setEmailStatusMessage(
        result.statusMessage ||
          `Đã gửi mã xác nhận khôi phục mật khẩu tới ${cleanEmail}. Vui lòng kiểm tra hộp thư.`,
      );
      setStep('RESET');
      setToastNotice({
        type: 'success',
        message: 'Đã gửi email chứa mã xác nhận khôi phục mật khẩu!',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể gửi email khôi phục mật khẩu.';
      setErrorMessage(msg);
      setToastNotice({ type: 'error', message: msg });
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!code.trim()) {
      setErrorMessage('Vui lòng nhập mã xác nhận 6 chữ số đã gửi về email của bạn.');
      return;
    }

    const strength = validateStrongPassword(newPassword);
    if (!strength.isValid) {
      setErrorMessage(strength.error || 'Mật khẩu mới chưa đủ mạnh.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Mật khẩu mới và nhập lại mật khẩu mới không khớp.');
      return;
    }

    setIsResetting(true);
    try {
      const res = await authService.resetPassword({
        email: email.trim().toLowerCase(),
        code: code.trim(),
        newPassword,
        confirmPassword,
      });
      setToastNotice({ type: 'success', message: res.message });
      setTimeout(() => {
        onSwitchToLogin(email.trim().toLowerCase());
      }, 900);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể cập nhật mật khẩu mới.';
      setErrorMessage(msg);
      setToastNotice({ type: 'error', message: msg });
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <>
      <Toast toast={toastNotice} onClose={() => setToastNotice(null)} />

      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12 transition-all">
        {/* Left Column */}
        <div className="lg:col-span-5 bg-[#12161E] text-white p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 border border-blue-400/30 px-3 py-1 text-xs font-semibold text-blue-300">
              <ShieldCheck className="w-3.5 h-3.5" /> Bảo mật tài khoản
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-snug text-white">
              Khôi phục mật khẩu qua Email
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-light">
              Nhập email tài khoản đã đăng ký để nhận mã xác nhận từ hệ thống, sau đó đặt lại mật khẩu mới an toàn và cập nhật trực tiếp vào cơ sở dữ liệu.
            </p>
          </div>

          <div className="relative z-10 my-6 rounded-2xl border border-white/10 bg-white/5 p-5 space-y-3 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                1
              </span>
              <p>Nhập email tài khoản và bấm gửi mã khôi phục về hộp thư.</p>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                2
              </span>
              <p>Nhập mã xác nhận từ email, mật khẩu mới và nhập lại mật khẩu mới.</p>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">
                3
              </span>
              <p>Bấm xác nhận để cập nhật mật khẩu mới ngay trong CSDL và đăng nhập lại.</p>
            </div>
          </div>

          <div className="relative z-10 text-[11px] text-slate-400 italic border-t border-slate-800/80 pt-4">
            Mật khẩu mới cần tối thiểu 8 ký tự, chữ cái đầu viết hoa, gồm chữ thường, chữ số và ký tự đặc biệt.
          </div>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-center bg-white">
          <div className="max-w-md w-full mx-auto space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {step === 'EMAIL' ? 'Quên mật khẩu' : 'Đặt lại mật khẩu mới'}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  {step === 'EMAIL'
                    ? 'Nhập email để nhận thông tin khôi phục mật khẩu'
                    : 'Nhập mã xác nhận từ email và mật khẩu mới của bạn'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSwitchToLogin(email.trim() || undefined)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Đăng nhập
              </button>
            </div>

            {errorMessage && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {emailStatusMessage && step === 'RESET' && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{emailStatusMessage}</span>
              </div>
            )}

            {step === 'EMAIL' ? (
              <form onSubmit={handleSendResetEmail} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-blue-600" />
                    <span>Email tài khoản *</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Ví dụ: tenban@gmail.com"
                    required
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSendingEmail}
                  className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-md shadow-blue-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  {isSendingEmail ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang gửi email khôi phục...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Gửi email khôi phục mật khẩu</span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Email tài khoản</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                      <span>Mã xác nhận từ email *</span>
                    </label>
                    <button
                      type="button"
                      disabled={isSendingEmail}
                      onClick={() => void handleSendResetEmail({ preventDefault: () => {} } as React.FormEvent)}
                      className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {isSendingEmail ? 'Đang gửi lại...' : 'Gửi lại mã'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Nhập mã 6 chữ số trong email"
                    required
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm tracking-widest font-bold placeholder:tracking-normal placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Mật khẩu mới *</label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="VD: Matkhau@123"
                      required
                      className="w-full px-4 py-2.5 pr-11 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Nhập lại mật khẩu mới *</label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại giống mật khẩu mới"
                      required
                      className="w-full px-4 py-2.5 pr-11 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isResetting}
                  className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  {isResetting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang cập nhật mật khẩu...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Xác nhận đổi mật khẩu</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
