import { useState } from 'react';
import { X } from 'lucide-react';
import { apiFetch, setInMemorySessionToken } from '../lib/api.ts';
import { signInWithGoogle } from '../lib/firebase.ts';
import type { UserProfile } from '../types.ts';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: UserProfile) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthModal({ open, onClose, onAuthenticated, onToast }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      setInMemorySessionToken(null);
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/me', { requireToken: true });
      onAuthenticated(res.user);
      onToast(`Signed in as ${res.user.name || res.user.email}.`, 'success');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiFetch<{ user: UserProfile; token: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setInMemorySessionToken(res.token);
        onAuthenticated(res.user);
        onToast(`Welcome back, ${res.user.name}.`, 'success');
        onClose();
      } else if (mode === 'register') {
        const res = await apiFetch<{ user: UserProfile; token: string }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, phone, password }),
        });
        setInMemorySessionToken(res.token);
        onAuthenticated(res.user);
        onToast('Account created. Welcome to KOVA.', 'success');
        onClose();
      } else if (mode === 'forgot') {
        const res = await apiFetch<{ message: string; previewResetToken?: string }>(
          '/api/auth/forgot-password',
          { method: 'POST', body: JSON.stringify({ email }) },
        );
        onToast(res.message, 'success');
        if (res.previewResetToken) {
          setResetToken(res.previewResetToken);
          setMode('reset');
        }
      } else if (mode === 'reset') {
        const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken, newPassword: password }),
        });
        onToast(res.message, 'success');
        setPassword('');
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication error.');
    } finally {
      setLoading(false);
    }
  };

  const titles: Record<AuthMode, string> = {
    login: 'Sign in to KOVA',
    register: 'Create your account',
    forgot: 'Reset password',
    reset: 'Choose new password',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 rounded-xl p-7 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-5 right-5 p-1 text-zinc-500 hover:text-[#111111] dark:hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="font-display font-semibold text-2xl text-[#111111] dark:text-white">
          {titles[mode]}
        </h2>
        <p className="text-sm text-zinc-500 mt-1">
          {mode === 'login' && 'Access saved addresses, wishlists, and order tracking.'}
          {mode === 'register' && 'Join for faster checkout and member releases.'}
          {mode === 'forgot' && 'Enter your email to generate a secure reset code.'}
          {mode === 'reset' && 'Enter your reset code and choose a new password.'}
        </p>

        {(mode === 'login' || mode === 'register') && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogle}
              className="mt-6 w-full py-2.5 px-4 border border-zinc-300 dark:border-zinc-700 rounded-lg text-sm font-medium text-[#111111] dark:text-white hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.94-2.91l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.11A12 12 0 0 0 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.11z" />
                <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.11C6.23 6.87 8.88 4.76 12 4.76z" />
              </svg>
              Continue with Google
            </button>

            <div className="my-5 flex items-center gap-3 text-xs text-zinc-400">
              <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
              <span>or email</span>
              <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium mb-1">Full name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none focus:border-[#111111] dark:focus:border-white"
              />
            </div>
          )}

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-medium mb-1">Email address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none focus:border-[#111111] dark:focus:border-white"
              />
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium mb-1">Phone (optional)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none focus:border-[#111111] dark:focus:border-white"
              />
            </div>
          )}

          {mode === 'reset' && (
            <div>
              <label className="block text-xs font-medium mb-1">Reset code</label>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none focus:border-[#111111] dark:focus:border-white"
              />
            </div>
          )}

          {mode !== 'forgot' && (
            <div>
              <label className="block text-xs font-medium mb-1">
                {mode === 'reset' ? 'New password' : 'Password'}
              </label>
              <input
                type="password"
                required
                minLength={mode === 'login' ? 1 : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent outline-none focus:border-[#111111] dark:focus:border-white"
              />
            </div>
          )}

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-[#111111] dark:bg-white text-white dark:text-[#111111] text-sm font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign in'
                : mode === 'register'
                  ? 'Create account'
                  : mode === 'forgot'
                    ? 'Send reset code'
                    : 'Update password'}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between text-xs text-zinc-500">
          {mode === 'login' ? (
            <>
              <button type="button" onClick={() => setMode('register')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">
                Create account
              </button>
              <button type="button" onClick={() => setMode('forgot')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">
                Forgot password?
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setMode('login')} className="hover:text-[#111111] dark:hover:text-white cursor-pointer">
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
