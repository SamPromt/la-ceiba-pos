import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { CeibaLogo } from './CeibaLogo.tsx';
import { api, setRemotePinStored } from '../core/api/apiClient.ts';

interface RemotePinModalProps {
  open: boolean;
  onUnlocked: () => void;
}

export const RemotePinModal: React.FC<RemotePinModalProps> = ({ open, onUnlocked }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) return;
    setChecking(true);
    setError(null);
    try {
      await api.verifyRemotePin(pin.trim());
      setRemotePinStored(pin.trim());
      setPin('');
      onUnlocked();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'PIN incorrecto');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-emerald-950/70 backdrop-blur-md flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="glass-panel bg-white/95 rounded-3xl p-6 w-full max-w-sm text-center space-y-4 shadow-2xl"
      >
        <div className="flex justify-center">
          <CeibaLogo size={56} />
        </div>
        <div>
          <h2 className="text-lg font-extrabold text-emerald-950 flex items-center justify-center gap-1.5">
            <Lock className="w-4 h-4 text-emerald-600" />
            Acceso Remoto Protegido
          </h2>
          <p className="text-xs text-emerald-800/75 mt-1">
            Ingresa el PIN de seguridad de <strong>La Ceiba POS</strong> para conectarte a la tienda en tiempo real.
          </p>
        </div>

        {error && (
          <p className="text-xs font-bold text-rose-700 bg-rose-500/10 rounded-xl p-2.5">{error}</p>
        )}

        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          placeholder="••••"
          className="w-full glass-input rounded-2xl px-4 py-3 text-center text-2xl tracking-[0.5em] font-black text-emerald-950"
        />

        <button
          disabled={checking || pin.length < 4}
          type="submit"
          className="w-full py-3 rounded-2xl glass-emerald text-white font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4" />
          {checking ? 'Verificando...' : 'Entrar a La Ceiba'}
        </button>
      </form>
    </div>
  );
};
