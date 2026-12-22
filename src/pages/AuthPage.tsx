import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flame, ShieldCheck, ArrowRight, GraduationCap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCampus } from '../context/CampusContext';
import { useToast } from '../context/ToastContext';
import { DEMO_USERS } from '../scripts/seedDemoData';

export const AuthPage: React.FC = () => {
  const { signInEmail, signUpEmail, signInGoogle, switchDemoPersona, isDemoMode } = useAuth();
  const { campuses, selectedCampus, setSelectedCampusId } = useCampus();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState(isDemoMode ? 'ananya.r@snuchennai.edu.in' : '');
  const [password, setPassword] = useState(isDemoMode ? 'demo1234' : '');
  const [displayName, setDisplayName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [hostelBlock, setHostelBlock] = useState('Hostel Block B');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (tab === 'login') {
        await signInEmail(email, password);
        showToast('Signed in to Swiggy Bounty Hunt!');
      } else {
        const cleanName = displayName.trim();
        const cleanId = studentId.trim().toUpperCase();
        if (cleanName.length < 2 || cleanId.length < 2) {
          showToast('Please enter your real Full Name and Student ID / Roll Number.', 'error');
          setSubmitting(false);
          return;
        }
        await signUpEmail({
          email: email.trim(),
          password,
          displayName: cleanName,
          studentId: cleanId,
          hostelBlock,
          campusId: selectedCampus.id,
        });
        showToast(`Welcome, ${cleanName}! Your profile is saved.`);
      }
      navigate('/customer');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('auth/email-already-in-use')) {
        setTab('login');
        showToast('Account already exists — switched to Sign In. Enter your password or use Google.', 'info');
      } else {
        showToast(msg, 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-elevated md:grid-cols-2">
        {/* Left brand panel */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-[#FC8019] via-[#F97316] to-[#EA580C] p-8 text-white">
          <div>
            <div className="inline-flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                <Flame className="h-6 w-6 fill-white" />
              </div>
              <div>
                <p className="text-lg font-extrabold leading-none">Swiggy Bounty Hunt</p>
                <p className="text-xs text-orange-100">{selectedCampus.name}</p>
              </div>
            </div>

            <h1 className="mt-8 text-3xl font-extrabold leading-tight tracking-tight">
              Peer-to-peer campus food pickup, powered by students.
            </h1>
            <p className="mt-3 text-sm text-orange-50/90 leading-relaxed">
              Too busy to walk to Main Campus Gate? Post a ₹0 Swiggy-sponsored bounty. Walking past
              the gate? Pick up a friend’s order and earn Swiggy Wallet cashback.
            </p>
          </div>

          <div className="mt-8 space-y-2.5 rounded-2xl bg-white/15 p-4 text-xs backdrop-blur-sm">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4 text-emerald-200" />
              Verified student identities only
            </div>
            <div className="flex items-center gap-2 font-semibold">
              <GraduationCap className="h-4 w-4 text-amber-200" />
              One account — seamless Customer &amp; Collector switch
            </div>
          </div>
        </div>

        {/* Right auth panel */}
        <div className="p-8">
          <div className="flex rounded-xl bg-slate-100 p-1">
            {(['login', 'signup'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`flex-1 rounded-lg py-2 text-xs font-bold transition-colors ${
                  tab === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                {t === 'login' ? 'Sign In' : 'Student Sign Up'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Campus</label>
              <select
                value={selectedCampus.id}
                onChange={(e) => setSelectedCampusId(e.target.value)}
                className="input-field mt-1"
              >
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {tab === 'signup' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Full Name</label>
                  <input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Arjun Karthik"
                    className="input-field mt-1"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Student ID / Roll No.
                    </label>
                    <input
                      required
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="SNUC2024CS042"
                      className="input-field mt-1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Hostel Block</label>
                    <select
                      value={hostelBlock}
                      onChange={(e) => setHostelBlock(e.target.value)}
                      className="input-field mt-1"
                    >
                      {selectedCampus.handoverLocations.map((loc) => (
                        <option key={loc.id} value={loc.label}>
                          {loc.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">Campus Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@snuchennai.edu.in"
                className="input-field mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Password</label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input-field mt-1"
              />
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting
                ? 'Please wait...'
                : tab === 'login'
                  ? 'Enter Bounty Hunt'
                  : 'Create Account & Enter'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <button
            type="button"
            onClick={async () => {
              await signInGoogle();
              navigate('/customer');
            }}
            className="btn-secondary mt-3 w-full"
          >
            Continue with Google
          </button>

          {isDemoMode && (
            <div className="mt-5 rounded-2xl border border-[#FFD8B5] bg-[#FFF4EA]/70 p-3">
              <p className="text-[11px] font-bold text-[#9A3412]">Quick Demo Personas (No Firebase Keys Yet)</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {[
                  { uid: DEMO_USERS.student, label: 'Customer (Ananya)', path: '/customer' },
                  { uid: DEMO_USERS.collectorA, label: 'Collector (Arjun)', path: '/collector' },
                  { uid: DEMO_USERS.admin, label: 'Admin (Meera)', path: '/admin' },
                  { uid: DEMO_USERS.student, label: 'Wallet View', path: '/wallet' },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      switchDemoPersona(p.uid);
                      navigate(p.path);
                    }}
                    className="rounded-lg border border-[#FFD8B5] bg-white px-2 py-1.5 text-[11px] font-semibold text-[#C2410C] hover:bg-[#FFF4EA]"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
