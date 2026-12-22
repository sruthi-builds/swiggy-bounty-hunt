import React, { useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { Modal } from '../common/Modal';

export const OtpVerifyModal: React.FC<{
  open: boolean;
  onClose: () => void;
  orderId: string;
  pickupLabel: string;
  demoOtpHint?: string | null;
  onSubmitOtp: (otp: string) => Promise<boolean>;
}> = ({ open, onClose, orderId, pickupLabel, demoOtpHint, onSubmitOtp }) => {
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (otp.trim().length !== 4) {
      setError('Enter the 4-digit Pickup OTP shown on the Customer order screen.');
      return;
    }
    setSubmitting(true);
    try {
      const ok = await onSubmitOtp(otp.trim());
      if (!ok) {
        setError('Incorrect OTP. Please double-check with the Customer / pickup desk.');
      } else {
        setOtp('');
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Enter Pickup OTP"
      subtitle={`Verify handover for ${orderId} at ${pickupLabel}`}
      maxWidth="max-w-sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 border border-slate-200/70">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FFF4EA] text-[#FC8019]">
            <KeyRound className="h-4 w-4" />
          </div>
          <p className="text-xs text-slate-600">
            Ask the Swiggy delivery partner or check the Customer’s 4-digit code to unlock{' '}
            <span className="font-semibold text-slate-800">Order Collected</span>.
          </p>
        </div>

        {demoOtpHint && (
          <div className="rounded-xl border border-[#FFD8B5] bg-[#FFF4EA] px-3 py-2 text-xs text-[#9A3412]">
            <span className="font-semibold">Demo Testing Hint:</span> Customer OTP is{' '}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold tracking-widest">
              {demoOtpHint}
            </code>
          </div>
        )}

        <div>
          <label htmlFor="pickup-otp-input" className="block text-xs font-semibold text-slate-700">
            4-Digit Pickup OTP
          </label>
          <input
            id="pickup-otp-input"
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="• • • •"
            className="input-field mt-1.5 text-center font-mono text-xl font-bold tracking-[0.5em]"
            autoFocus
          />
          {error && <p className="mt-1.5 text-xs font-medium text-rose-600">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={submitting} className="btn-primary">
            <ShieldCheck className="h-4 w-4" />
            {submitting ? 'Verifying...' : 'Verify OTP & Mark Collected'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
