import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import type { CurrencyCode, VaultIdentityProfile } from '../types.ts';
import { formatReadableDate, maskSensitiveValue } from '../lib/format.ts';
import {
  getVaultUpdatedAt,
  hasEncryptedVault,
  saveEncryptedVault,
  unlockEncryptedVault,
  wipeEncryptedVault
} from '../lib/vaultCrypto.ts';

interface VaultViewProps {
  currency: CurrencyCode;
}

export function VaultView({ currency }: VaultViewProps) {
  const [vaultExists, setVaultExists] = useState<boolean>(() => hasEncryptedVault());
  const [updatedAt, setUpdatedAt] = useState<string | null>(() => getVaultUpdatedAt());
  const [unlocked, setUnlocked] = useState<boolean>(false);
  const [activePin, setActivePin] = useState<string>('');
  const [pinInput, setPinInput] = useState<string>('');
  const [confirmPin, setConfirmPin] = useState<string>('');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+260971234567');
  const [docType, setDocType] = useState<'ZAMBIAN_NRC' | 'PASSPORT'>('ZAMBIAN_NRC');
  const [docNumber, setDocNumber] = useState('');
  const [revealDoc, setRevealDoc] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (pinInput.trim().length < 4) {
      setFeedback({ type: 'error', text: 'Enter at least 4 digits to unlock your vault.' });
      return;
    }
    try {
      const profile = await unlockEncryptedVault(pinInput.trim());
      setFullName(profile.fullName);
      setEmail(profile.email);
      setPhone(profile.phone);
      setDocType(profile.documentType);
      setDocNumber(profile.documentNumber);
      setActivePin(pinInput.trim());
      setPinInput('');
      setUnlocked(true);
      setRevealDoc(false);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to unlock vault.'
      });
    }
  };

  const handleCreateOrSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const pinToUse = vaultExists && unlocked ? activePin : pinInput.trim();

    if (pinToUse.length < 4) {
      setFeedback({ type: 'error', text: 'Choose a Vault PIN of at least 4 digits.' });
      return;
    }
    if (!vaultExists && pinToUse !== confirmPin.trim()) {
      setFeedback({ type: 'error', text: 'Your PIN entries do not match.' });
      return;
    }
    if (fullName.trim().length < 3 || !email.includes('@') || docNumber.trim().length < 6) {
      setFeedback({
        type: 'error',
        text: 'Enter a valid full name, email address, and NRC or Passport number.'
      });
      return;
    }

    const profile: VaultIdentityProfile = {
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      documentType: docType,
      documentNumber: docNumber.trim(),
      preferredCurrency: currency
    };

    try {
      await saveEncryptedVault(profile, pinToUse);
      setVaultExists(true);
      setUpdatedAt(getVaultUpdatedAt());
      setActivePin(pinToUse);
      setPinInput('');
      setConfirmPin('');
      setUnlocked(true);
      setRevealDoc(false);
      setFeedback({
        type: 'ok',
        text: 'Identity encrypted on this device with AES-GCM-256 and PBKDF2 key derivation.'
      });
    } catch {
      setFeedback({ type: 'error', text: 'Could not save encrypted vault on this device.' });
    }
  };

  const handleLock = () => {
    setUnlocked(false);
    setActivePin('');
    setRevealDoc(false);
    setFeedback(null);
  };

  const handleWipe = () => {
    wipeEncryptedVault();
    setVaultExists(false);
    setUpdatedAt(null);
    setUnlocked(false);
    setActivePin('');
    setPinInput('');
    setConfirmPin('');
    setFullName('');
    setEmail('');
    setPhone('+260971234567');
    setDocNumber('');
    setFeedback({ type: 'ok', text: 'All encrypted identity records were wiped from this browser.' });
  };

  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="border-b border-[#E6E4DD] pb-6 dark:border-slate-800">
        <p className="text-xs font-medium text-[#007A4D] dark:text-[#34D399]">Encrypted Storage</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-100">
          Identity Vault
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
          Store your Zambian NRC or Passport once for one-tap checkout autofill. Records are encrypted locally with AES-GCM-256 using your Vault PIN. Neither your PIN nor raw document number is ever stored in plaintext.
        </p>
      </div>

      <div className="mt-6 flex items-start gap-3 rounded-xl bg-[#EAF6F0] p-4 dark:bg-emerald-950/50">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#007A4D] dark:text-[#34D399]" />
        <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          <p className="font-semibold text-[#007A4D] dark:text-[#34D399]">Zero-exposure privacy safeguards</p>
          <p className="mt-0.5">
            Stored document numbers stay masked by default, are scrubbed from AI search prompts, and are encrypted with AES-256-GCM before server storage during booking.
          </p>
        </div>
      </div>

      {feedback ? (
        <div
          className={`mt-5 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-[#CFE6D9] bg-[#EAF6F0] text-[#007A4D] dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-[#34D399]'
              : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {vaultExists && !unlocked ? (
        <form
          onSubmit={handleUnlock}
          className="mt-6 space-y-4 rounded-2xl border border-[#E6E4DD] bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <KeyRound className="h-5 w-5 text-[#007A4D] dark:text-[#34D399]" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Unlock your encrypted vault</h2>
              {updatedAt ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Last updated {formatReadableDate(updatedAt.slice(0, 10))}
                </p>
              ) : null}
            </div>
          </div>

          <input
            type="password"
            inputMode="numeric"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Enter Vault PIN"
            className="w-full rounded-lg border border-[#E6E4DD] bg-white px-4 py-3 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleWipe}
              className="inline-flex min-h-[44px] items-center gap-2 text-xs font-medium text-red-700 hover:underline dark:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Forget vault & reset</span>
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-[#0F172A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#007A4D] dark:bg-[#00AA6C] dark:text-slate-950 dark:hover:bg-[#34D399]"
            >
              Unlock Vault
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleCreateOrSave}
          className="mt-6 space-y-4 rounded-2xl border border-[#E6E4DD] bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {vaultExists ? 'Saved Identity Details' : 'Create Your Encrypted Vault'}
            </h2>
            {vaultExists ? (
              <button
                type="button"
                onClick={handleLock}
                className="min-h-[38px] rounded-lg border border-[#E6E4DD] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Lock Vault
              </button>
            ) : null}
          </div>

          <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Full Legal Name</span>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Chanda Mulenga"
              className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="chanda@example.zm"
                className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </label>
            <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Mobile Number</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+260971234567"
                className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Document Type</span>
            <div className="grid grid-cols-2 gap-2">
              {(['ZAMBIAN_NRC', 'PASSPORT'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDocType(t)}
                  className={`min-h-[44px] rounded-lg border text-xs font-semibold ${
                    docType === t
                      ? 'border-[#00AA6C] bg-[#EAF6F0] text-[#007A4D] dark:bg-emerald-950/50 dark:text-[#34D399]'
                      : 'border-[#E6E4DD] bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {t === 'ZAMBIAN_NRC' ? 'Zambian NRC' : 'International Passport'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>{docType === 'ZAMBIAN_NRC' ? 'NRC Number' : 'Passport Number'}</span>
              <button
                type="button"
                onClick={() => setRevealDoc((prev) => !prev)}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                {revealDoc ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{revealDoc ? 'Hide' : 'Edit / Reveal'}</span>
              </button>
            </div>
            {revealDoc || !docNumber ? (
              <input
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                placeholder={docType === 'ZAMBIAN_NRC' ? '245678/10/1' : 'ZM123456'}
                className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-[#E6E4DD] bg-[#FAF9F6] px-3.5 py-2.5 font-mono text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                <Lock className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                <span>{maskSensitiveValue(docNumber)}</span>
              </div>
            )}
          </div>

          {!vaultExists ? (
            <div className="grid grid-cols-1 gap-4 border-t border-[#E6E4DD] pt-4 sm:grid-cols-2 dark:border-slate-800">
              <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>Create Vault PIN (4+ digits)</span>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="••••"
                  className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </label>
              <label className="block space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>Confirm Vault PIN</span>
                <input
                  type="password"
                  inputMode="numeric"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="••••"
                  className="w-full rounded-lg border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#00AA6C] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </label>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {vaultExists ? (
              <button
                type="button"
                onClick={handleWipe}
                className="inline-flex min-h-[44px] items-center gap-2 text-xs font-medium text-red-700 hover:underline dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Wipe Local Vault</span>
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-[#007A4D] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#006640]"
            >
              {vaultExists ? 'Update Encrypted Vault' : 'Encrypt & Save Vault'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
