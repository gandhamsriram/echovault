import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, Lock } from 'lucide-react';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { Logo } from '../components/common/Logo';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';

export function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const { isAuthenticated, isLoading, isRecoveryMode, updatePassword, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const hasValidSession = isAuthenticated || isRecoveryMode;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const result = await updatePassword(password);
    setLoading(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    setDone(true);
    toast({ title: 'Password updated', variant: 'success' });
    await signOut();
    window.setTimeout(() => {
      navigate('/login', { replace: true });
    }, 1200);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 py-12">
      <Link to="/" className="mb-8">
        <Logo />
      </Link>

      <Card className="w-full max-w-md p-8">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-[#5B6472]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#4F46E5]" />
            Checking recovery link…
          </div>
        ) : done ? (
          <div className="text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F0FDF4] text-[#15803D]">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-[#111827]">Password updated</h1>
            <p className="mt-2 text-sm text-[#5B6472]">
              Redirecting to sign in…
            </p>
          </div>
        ) : !hasValidSession ? (
          <div className="text-center">
            <h1 className="text-xl font-bold text-[#111827]">Invalid or expired link</h1>
            <p className="mt-2 text-sm text-[#5B6472]">
              Request a new password reset link to update your password.
            </p>
            <Link to="/forgot-password" className="mt-6 block">
              <Button className="w-full">Request new link</Button>
            </Link>
          </div>
        ) : (
          <>
            <div className="text-center">
              <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Set new password</h1>
              <p className="mt-1.5 text-sm text-[#5B6472]">
                Choose a new password for your account.
              </p>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-7 space-y-4" noValidate>
              {error && (
                <div className="rounded-md border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="new-password" className="mb-1.5 block text-xs font-medium text-[#111827]">
                  New password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B95A5]" />
                  <input
                    id="new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="h-10 w-full rounded-md border border-[#D0D5DD] bg-white pl-9.5 pr-10 text-sm text-[#111827] placeholder-[#8B95A5] transition focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#8B95A5] hover:text-[#111827]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirm-new-password" className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Confirm new password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B95A5]" />
                  <input
                    id="confirm-new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="h-10 w-full rounded-md border border-[#D0D5DD] bg-white pl-9.5 pr-3 text-sm text-[#111827] placeholder-[#8B95A5] transition focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/15"
                  />
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading ? 'Updating…' : 'Update password'}
              </Button>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}
