import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { adminApi } from '../../lib/api';

interface AdminLoginProps {
  configured: boolean;
  envHashInvalid?: boolean;
  onAuthenticated: (username: string) => void;
}

export function AdminLogin({
  configured,
  envHashInvalid = false,
  onAuthenticated,
}: AdminLoginProps) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!configured) {
      if (password.length < 10) {
        setError('Please choose a password of at least 10 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (!configured) {
        const res = await adminApi.setup(username.trim(), password);
        onAuthenticated(res.username);
      } else {
        const res = await adminApi.login(username.trim(), password);
        onAuthenticated(res.username);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0A0A0A] px-6 py-16 text-[#FAFAFA]">
      <div className="w-full max-w-md rounded-[2px] border border-[#2A2A2A] bg-[#141414] p-7 sm:p-9">
        <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-5">
          <div>
            <p className="font-mono-index text-[11px] tracking-widest uppercase text-[#8A8A8A]">
              {configured ? 'RESTRICTED ACCESS' : 'INITIAL SETUP'}
            </p>
            <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[#FAFAFA]">
              {configured ? 'Admin Sign In' : 'Claim Admin Account'}
            </h1>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border border-[#2A2A2A] bg-[#0A0A0A]">
            {configured ? (
              <Lock className="h-4 w-4 text-[#FFD400]" strokeWidth={1.75} />
            ) : (
              <ShieldCheck className="h-4 w-4 text-[#FFD400]" strokeWidth={1.75} />
            )}
          </div>
        </div>

        {!configured && (
          <p className="mt-5 rounded-[2px] border border-[#2A2A2A] bg-[#0A0A0A] px-4 py-3 text-xs leading-relaxed text-[#A3A3A3]">
            {envHashInvalid ? (
              <>
                <span className="font-mono-index text-[#FFD400]">ADMIN_PASSWORD_HASH</span> is not a valid bcrypt hash (must start with{' '}
                <span className="font-mono-index text-[#FAFAFA]">$2a$</span>/
                <span className="font-mono-index text-[#FAFAFA]">$2b$</span>, 60 chars) and was ignored. Create your owner credentials below — they will be hashed with bcrypt and saved in SQLite.
              </>
            ) : (
              <>
                No admin password is set yet. Create your owner credentials below (hashed with bcrypt in SQLite). This form locks immediately once claimed, and a valid{' '}
                <span className="font-mono-index text-[#FAFAFA]">ADMIN_PASSWORD_HASH</span> env variable always overrides it.
              </>
            )}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="admin-username"
              className="font-mono-index block text-[11px] tracking-widest uppercase text-[#8A8A8A]"
            >
              Username
            </label>
            <input
              id="admin-username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-2 block min-h-[44px] w-full rounded-[2px] border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FAFAFA] placeholder-[#8A8A8A] focus:border-[#FFD400] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="font-mono-index block text-[11px] tracking-widest uppercase text-[#8A8A8A]"
            >
              Password
            </label>
            <div className="relative mt-2">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={configured ? 1 : 10}
                autoComplete={configured ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={configured ? 'Enter password' : 'Minimum 10 characters'}
                className="block min-h-[44px] w-full rounded-[2px] border border-[#2A2A2A] bg-[#0A0A0A] py-2.5 pr-11 pl-3.5 text-sm text-[#FAFAFA] placeholder-[#8A8A8A] focus:border-[#FFD400] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2 -translate-y-1/2 p-2 text-[#8A8A8A] transition-colors hover:text-[#FAFAFA]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          {!configured && (
            <div>
              <label
                htmlFor="admin-confirm-password"
                className="font-mono-index block text-[11px] tracking-widest uppercase text-[#8A8A8A]"
              >
                Confirm password
              </label>
              <input
                id="admin-confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={10}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                className="mt-2 block min-h-[44px] w-full rounded-[2px] border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-sm text-[#FAFAFA] placeholder-[#8A8A8A] focus:border-[#FFD400] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[2px] border border-[#8A8A8A] bg-[#0A0A0A] px-3.5 py-3 text-xs leading-relaxed text-[#FAFAFA]"
            >
              <span className="mt-0.5 shrink-0 bg-[#FFD400] px-1.5 py-0.5 font-mono-index text-[10px] font-medium uppercase text-[#0A0A0A]">
                ERR
              </span>
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[44px] w-full items-center justify-center rounded-[2px] bg-[#FFD400] px-5 py-2.5 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? configured
                ? 'Signing in...'
                : 'Creating account...'
              : configured
              ? 'Sign in'
              : 'Create admin account'}
          </button>
        </form>

        <p className="mt-6 border-t border-[#2A2A2A] pt-4 font-mono-index text-[11px] text-[#8A8A8A]">
          SESSION TTL / 2 HOURS · NOINDEX ACTIVE
        </p>
      </div>
    </div>
  );
}
