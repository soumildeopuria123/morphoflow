import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  UserRound,
  Users,
} from 'lucide-react';
import { createAccount, listAccounts, signInAccount } from './lib/auth.js';
import { claimLocalWorkspace, hasLocalWorkspace } from './lib/persistence.js';

export default function AuthScreen({ onAuthed }) {
  const startWithSignup = listAccounts().length === 0;
  const [mode, setMode] = useState(startWithSignup ? 'signup' : 'signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [localWorkspace] = useState(() => hasLocalWorkspace());
  const [bringExisting, setBringExisting] = useState(false);
  const emailRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => emailRef.current?.focus(), 80);
    return () => clearTimeout(timer);
  }, []);

  const switchMode = (next) => {
    setMode(next);
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      if (mode === 'signup') {
        const result = await createAccount({ name, email, password });
        if (result.error) {
          setError(result.error);
          return;
        }
        /* Only copy a diagram the person explicitly asked to bring along. */
        if (bringExisting) await claimLocalWorkspace(result.account.id);
        onAuthed(result.account);
        return;
      }
      const result = await signInAccount({ email, password });
      if (result.error) {
        setError(result.error);
        return;
      }
      onAuthed(result.account);
    } catch {
      setError('Something went wrong saving your account. Check that storage is allowed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <section className="auth-hero">
        <div className="auth-brand">
          <div className="brand-mark">
            <span />
            <span />
            <span />
          </div>
          <div className="brand-text">
            <strong>PrismFlow</strong>
            <span>3D diagram studio</span>
          </div>
        </div>

        <div className="auth-copy">
          <h1>Draw flows. Keep them yours.</h1>
          <p>
            Sign in to your own workspace on this device. Everyone gets their own diagrams, so
            nobody’s flowchart gets overwritten.
          </p>
          <ul className="auth-points">
            <li>
              <Check size={14} /> Your own dashboard, separate from everyone else
            </li>
            <li>
              <Check size={14} /> Works offline — no cloud, no tracking
            </li>
            <li>
              <Check size={14} /> Passwords are hashed before they’re stored
            </li>
          </ul>
        </div>

        <p className="auth-hero-foot">
          <Lock size={12} /> Accounts and diagrams live in this browser only.
        </p>
      </section>

      <section className="auth-panel">
        <form className="auth-card" onSubmit={submit}>
          <div className="auth-tabs" role="tablist" aria-label="Sign in or sign up">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={mode === 'signin' ? 'active' : ''}
              onClick={() => switchMode('signin')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={mode === 'signup' ? 'active' : ''}
              onClick={() => switchMode('signup')}
            >
              Sign up
            </button>
          </div>

          <h2>{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h2>
          <p className="auth-sub">
            {mode === 'signup'
              ? 'One account, one workspace. It takes a second.'
              : 'Sign in to pick up your own diagrams.'}
          </p>

          {mode === 'signup' && (
            <label className="auth-field">
              <span>Name</span>
              <div className="auth-input">
                <UserRound size={15} />
                <input
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setError('');
                  }}
                  placeholder="Maya"
                  autoComplete="name"
                  maxLength={40}
                />
              </div>
            </label>
          )}

          <label className="auth-field">
            <span>Email</span>
            <div className="auth-input">
              <Mail size={15} />
              <input
                ref={emailRef}
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError('');
                }}
                placeholder="you@school.org"
                autoComplete={mode === 'signup' ? 'email' : 'username'}
                required
              />
            </div>
          </label>

          <label className="auth-field">
            <span>Password</span>
            <div className="auth-input">
              <Lock size={15} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError('');
                }}
                placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
              />
              <button
                type="button"
                className="auth-reveal"
                onClick={() => setShowPassword((shown) => !shown)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </label>

          {mode === 'signup' && localWorkspace && (
            <label className="auth-check">
              <input
                type="checkbox"
                checked={bringExisting}
                onChange={(event) => setBringExisting(event.target.checked)}
              />
              <span>
                Bring the diagram already on this device into this account (your new account starts
                empty otherwise)
              </span>
            </label>
          )}

          {error && (
            <p className="auth-error" role="alert">
              <AlertTriangle size={13} /> {error}
            </p>
          )}

          <button type="submit" className="btn primary full auth-submit" disabled={busy}>
            {busy ? (
              <Loader2 size={15} className="spin" />
            ) : mode === 'signup' ? (
              <Users size={15} />
            ) : (
              <ArrowRight size={15} />
            )}
            {busy ? 'Just a moment…' : mode === 'signup' ? 'Create account' : 'Sign in'}
          </button>

          <p className="auth-switch">
            {mode === 'signup' ? (
              <>
                Already have an account?{' '}
                <button type="button" onClick={() => switchMode('signin')}>
                  Sign in
                </button>
              </>
            ) : (
              <>
                New here?{' '}
                <button type="button" onClick={() => switchMode('signup')}>
                  Create an account
                </button>
              </>
            )}
          </p>
        </form>
      </section>
    </div>
  );
}
