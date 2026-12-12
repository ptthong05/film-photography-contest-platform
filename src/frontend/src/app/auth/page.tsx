import React, { useEffect, useState } from 'react';
import type { DashboardPortal, Portal } from '../../types/portal';
import { Navbar } from '../home/components/Navbar';
import { Footer } from '../home/components/Footer';
import { LoginForm } from './components/LoginForm';
import { RegisterForm } from './components/RegisterForm';
import { ForgotPasswordForm } from './components/ForgotPasswordForm';

export interface AuthPageProps {
  initialMode?: 'LOGIN' | 'REGISTER';
  onGoHome?: () => void;
  onSelectPortal?: (portal: Portal) => void;
  onLoginSuccess?: (portal: DashboardPortal) => void;
}

type AuthViewMode = 'LOGIN' | 'REGISTER' | 'FORGOT_PASSWORD';

function readAuthHashParams(): {
  mode?: AuthViewMode;
  email?: string;
  code?: string;
} {
  if (typeof window === 'undefined') return {};
  const rawHash = window.location.hash;
  const qIdx = rawHash.indexOf('?');
  const pathPart = rawHash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  const params = qIdx >= 0 ? new URLSearchParams(rawHash.slice(qIdx + 1)) : new URLSearchParams();
  const rawMode = (params.get('mode') || '').toLowerCase();
  const email = params.get('email') || '';
  const code = params.get('code') || '';

  if (
    rawMode === 'forgot-password' ||
    rawMode === 'reset-password' ||
    pathPart === 'forgot-password' ||
    pathPart === 'quen-mat-khau'
  ) {
    return { mode: 'FORGOT_PASSWORD', email, code };
  }
  if (rawMode === 'register' || pathPart === 'dang-ky') {
    return { mode: 'REGISTER', email, code };
  }
  return { email, code };
}

export default function AuthPage({
  initialMode = 'LOGIN',
  onGoHome,
  onSelectPortal,
  onLoginSuccess,
}: AuthPageProps) {
  const initialHashState = readAuthHashParams();
  const [mode, setMode] = useState<AuthViewMode>(() => initialHashState.mode || initialMode);
  const [prefillEmail, setPrefillEmail] = useState<string>(() => initialHashState.email || '');
  const [prefillCode, setPrefillCode] = useState<string>(() => initialHashState.code || '');

  useEffect(() => {
    const syncFromHash = () => {
      const next = readAuthHashParams();
      if (next.mode) {
        setMode(next.mode);
      }
      if (next.email) setPrefillEmail(next.email);
      if (next.code) setPrefillCode(next.code);
    };
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      {/* 1. Header / Navbar - Clean, no Role/Portal selector box */}
      <Navbar
        onGoHome={onGoHome}
        onSelectPortal={onSelectPortal}
        onLoginClick={() => setMode('LOGIN')}
        onRegisterClick={() => setMode('REGISTER')}
      />

      {/* 2. Main Authentication Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12 bg-slate-100/70">
        {mode === 'LOGIN' ? (
          <LoginForm
            initialIdentifier={prefillEmail}
            onSwitchToRegister={() => setMode('REGISTER')}
            onSwitchToForgotPassword={(email) => {
              if (email) setPrefillEmail(email);
              setPrefillCode('');
              setMode('FORGOT_PASSWORD');
            }}
            onSubmitSuccess={(user) => onLoginSuccess?.(user.role as DashboardPortal)}
          />
        ) : mode === 'FORGOT_PASSWORD' ? (
          <ForgotPasswordForm
            initialEmail={prefillEmail}
            initialCode={prefillCode}
            onSwitchToLogin={(email) => {
              if (email) setPrefillEmail(email);
              setPrefillCode('');
              setMode('LOGIN');
              if (typeof window !== 'undefined' && window.location.hash.includes('?')) {
                window.history.replaceState(null, '', '#/auth');
              }
            }}
          />
        ) : (
          <RegisterForm
            onSwitchToLogin={() => setMode('LOGIN')}
            onSubmitSuccess={() => setMode('LOGIN')}
          />
        )}
      </main>

      {/* 3. Footer */}
      <Footer onSelectPortal={onSelectPortal} onGoHome={onGoHome} />
    </div>
  );
}
