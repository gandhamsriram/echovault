import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { Logo } from '../components/common/Logo';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { isValidEmail } from '../utils/helpers';

export function RegisterPage() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const { signUp, configError } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (configError) {
      setError(configError);
      return;
    }
    if (fullName.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const result = await signUp(fullName, email, password);
    setLoading(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    if (result.requiresEmailConfirmation) {
      setNeedsConfirmation(true);
      toast({
        title: 'Verification email sent',
        description: 'Check your inbox to confirm your account.',
        variant: 'success',
      });
      return;
    }

    toast({
      title: 'Account created',
      description: `Signed in as ${fullName.trim()}.`,
      variant: 'success',
    });
    navigate('/dashboard', { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 py-12">
      <Link to="/" className="mb-8">
        <Logo />
      </Link>

      <Card className="w-full max-w-md p-8">
        {needsConfirmation ? (
          <div className="text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F0FDF4] text-[#15803D]">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-[#111827]">Confirm your email</h1>
            <p className="mt-2 text-sm text-[#5B6472]">
              We sent a verification link to{' '}
              <span className="font-medium text-[#111827]">{email}</span>. Open it to finish
              creating your account, then sign in.
            </p>
            <Link to="/login" className="mt-6 block">
              <Button variant="secondary" className="w-full">
                Back to sign in
              </Button>
            </Link>
          </div>
        ) : (
          <>
            <div className="text-center">
              <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Create an account</h1>
              <p className="mt-1.5 text-sm text-[#5B6472]">
                Set up your EchoVault account.
              </p>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-7 space-y-4" noValidate>
              {(error || configError) && (
                <div className="rounded-md border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                  {error ?? configError}
                </div>
              )}

              <div>
                <label htmlFor="reg-name" className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Full name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B95A5]" />
                  <input
                    id="reg-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your name"
                    className="h-10 w-full rounded-md border border-[#D0D5DD] bg-white pl-9.5 pr-3 text-sm text-[#111827] placeholder-[#8B95A5] transition focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/15"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B95A5]" />
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-10 w-full rounded-md border border-[#D0D5DD] bg-white pl-9.5 pr-3 text-sm text-[#111827] placeholder-[#8B95A5] transition focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/15"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-password" className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B95A5]" />
                  <input
                    id="reg-password"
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
                <label htmlFor="reg-confirm" className="mb-1.5 block text-xs font-medium text-[#111827]">
                  Confirm password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B95A5]" />
                  <input
                    id="reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="h-10 w-full rounded-md border border-[#D0D5DD] bg-white pl-9.5 pr-3 text-sm text-[#111827] placeholder-[#8B95A5] transition focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/15"
                  />
                </div>
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading ? 'Creating account…' : 'Create account'}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>

            <p className="mt-6 text-center text-xs text-[#5B6472]">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-[#4F46E5] hover:underline">
                Sign in
              </Link>
            </p>
          </>
        )}
      </Card>
    </div>
  );
}
