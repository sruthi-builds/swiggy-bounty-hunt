import React, { useState } from 'react';
import { Flame, UserCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCampus } from '../context/CampusContext';
import { useToast } from '../context/ToastContext';

export function suggestStudentIdFromEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  const digits = local.match(/\d{6,12}/);
  if (digits) return `SNUC${digits[0]}`;
  return '';
}

export function suggestNameFromEmail(email: string): string {
  const local = (email.split('@')[0] ?? '').replace(/\d+/g, ' ').replace(/[._-]+/g, ' ').trim();
  if (!local) return '';
  return local
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export const CompleteProfilePage: React.FC = () => {
  const { user, completeStudentProfile, signOut } = useAuth();
  const { selectedCampus } = useCampus();
  const { showToast } = useToast();

  const initialName =
    user && user.displayName !== 'SNUC Student'
      ? user.displayName
      : suggestNameFromEmail(user?.email ?? '');
  const initialId =
    user && user.studentId !== 'PENDING-ID'
      ? user.studentId
      : suggestStudentIdFromEmail(user?.email ?? '');

  const [displayName, setDisplayName] = useState(initialName);
  const [studentId, setStudentId] = useState(initialId);
  const [hostelBlock, setHostelBlock] = useState(
    user?.hostelBlock ?? selectedCampus.handoverLocations[0]?.label ?? 'Hostel Block B',
  );
  const [saving, setSaving] = useState(false);

  const isIdLocked = Boolean(user && user.studentId !== 'PENDING-ID');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim();
    const cleanId = studentId.trim().toUpperCase();
    if (cleanName.length < 2) {
      showToast('Please enter your real full name.', 'error');
      return;
    }
    if (!isIdLocked && (cleanId.length < 2 || cleanId === 'PENDING-ID')) {
      showToast('Please enter your valid Student ID / Roll Number.', 'error');
      return;
    }
    setSaving(true);
    try {
      await completeStudentProfile({
        displayName: cleanName,
        studentId: isIdLocked ? user!.studentId : cleanId,
        hostelBlock,
      });
      showToast(`Profile saved — welcome, ${cleanName}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-4">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-elevated">
        <div className="bg-gradient-to-r from-[#FC8019] to-[#EA580C] p-6 text-white">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            <Flame className="h-3.5 w-3.5 fill-white" />
            One-Time Setup
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight">
            Complete Your Student Profile
          </h1>
          <p className="mt-1 text-xs text-orange-50/90 leading-relaxed">
            So friends ordering food can recognize your real name and roll number instead of{' '}
            <span className="font-mono font-semibold">PENDING-ID</span> or{' '}
            <span className="font-semibold">SNUC Student</span>.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Campus Email</label>
            <input
              disabled
              value={user?.email ?? ''}
              className="input-field mt-1 bg-slate-50 text-slate-500"
            />
          </div>

          <div>
            <label htmlFor="cp-name" className="block text-xs font-semibold text-slate-700">
              Your Full Name
            </label>
            <input
              id="cp-name"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Hareeni S."
              className="input-field mt-1"
            />
          </div>

          <div>
            <label htmlFor="cp-id" className="block text-xs font-semibold text-slate-700">
              Student ID / Roll Number
            </label>
            <input
              id="cp-id"
              required
              disabled={isIdLocked}
              value={studentId}
              onChange={(e) => setStudentId(e.target.value.toUpperCase())}
              placeholder="e.g., SNUC25110227"
              className={`input-field mt-1 font-mono ${isIdLocked ? 'bg-slate-50 text-slate-500' : ''}`}
            />
            <p className="mt-1 text-[11px] text-slate-400">
              {isIdLocked
                ? 'Student ID is locked after initial setup.'
                : 'Auto-saved once to your profile — admin does not need to edit it.'}
            </p>
          </div>

          <div>
            <label htmlFor="cp-hostel" className="block text-xs font-semibold text-slate-700">
              Hostel Block
            </label>
            <select
              id="cp-hostel"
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

          <button type="submit" disabled={saving} className="btn-primary w-full">
            <UserCheck className="h-4 w-4" />
            {saving ? 'Saving Profile...' : 'Save & Enter Bounty Hunt'}
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            Sign out and use a different account
          </button>
        </form>
      </div>
    </div>
  );
};
