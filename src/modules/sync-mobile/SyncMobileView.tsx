import React, { useEffect, useState } from 'react';
import {
  Smartphone,
  QrCode,
  Download,
  Wifi,
  CheckCircle2,
  RefreshCw,
  Server,
  Globe,
  Shield,
  MessageCircle,
  Copy,
  Check,
  Power,
  Loader2,
  AppWindow,
} from 'lucide-react';
import type { SyncInfo } from '../../core/types/index.ts';
import {
  api,
  getApiBase,
  getRemotePinStored,
  setApiBase,
  setRemotePinStored,
} from '../../core/api/apiClient.ts';

interface SyncMobileViewProps {
  connected: boolean;
  clientsCount: number;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export const SyncMobileView: React.FC<SyncMobileViewProps> = ({
  connected,
  clientsCount,
  canInstallPwa,
  onInstallPwa,
}) => {
  const [info, setInfo] = useState<SyncInfo | null>(null);
  const [customUrl, setCustomUrl] = useState(getApiBase());
  const [customPin, setCustomPin] = useState(getRemotePinStored());
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [apkNotice, setApkNotice] = useState<string | null>(null);
  const [togglingRemote, setTogglingRemote] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadInfo = async () => {
    try {
      const data = await api.getSyncInfo();
      setInfo(data);
      if (!newPin) setNewPin(data.remotePin);
    } catch {
      // ignore if disconnected
    }
  };

  useEffect(() => {
    loadInfo();
  }, []);

  const handleToggleRemote = async () => {
    setTogglingRemote(true);
    try {
      if (info?.remote.status === 'active') {
        await api.stopRemoteTunnel();
      } else {
        await api.startRemoteTunnel();
      }
      await loadInfo();
    } finally {
      setTogglingRemote(false);
    }
  };

  const handleUpdatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    try {
      const res = await api.updateRemotePin(newPin);
      setPinMsg(`PIN actualizado a ${res.remotePin}. Los nuevos enlaces usarán este código.`);
      await loadInfo();
    } catch (err: unknown) {
      setPinMsg(err instanceof Error ? err.message : 'Error actualizando PIN');
    }
  };

  const handleCopyRemoteLink = async () => {
    if (!info?.remote.magicUrl) return;
    await navigator.clipboard.writeText(info.remote.magicUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleSendWhatsAppToMom = () => {
    if (!info?.remote.magicUrl) return;
    const msg =
      `🌳 *La Ceiba POS — Acceso en Tiempo Real*\n\n` +
      `Hola mamá, toca este enlace seguro desde tu celular para ver las ventas, el inventario, los gastos y la caja en vivo (aunque estés fuera del negocio):\n\n` +
      `${info.remote.magicUrl}\n\n` +
      `🔐 PIN de respaldo: *${info.remotePin}*\n` +
      `💡 Al abrirlo, toca *"Instalar App en este Celular"* para que te quede como aplicación en tu pantalla.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const handleSaveServerUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setApiBase(customUrl);
    setRemotePinStored(customPin);
    setSavedMsg('Configuración guardada. Reconectando...');
    setTimeout(() => window.location.reload(), 800);
  };

  const handleDownloadApk = () => {
    if (!info) return;
    if (info.apkAvailable) {
      window.open(info.apkDownloadUrl, '_blank');
    } else {
      setApkNotice(
        'Aún no has compilado el archivo public/downloads/la-ceiba-pos.apk. Ejecuta ".\\scripts\\build-apk.ps1" en PowerShell para generarlo automáticamente, o usa el botón "Instalar App en este Celular" (PWA) que funciona igual que un APK con 1 clic.'
      );
    }
  };

  const remoteActive = info?.remote.status === 'active';

  return (
    <div className="space-y-4">
      {/* Banner: 1-Tap PWA Install on Mobile */}
      {canInstallPwa && (
        <div className="glass-emerald text-white rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AppWindow className="w-7 h-7 shrink-0" />
            <div>
              <p className="text-sm font-extrabold">¡Instala La Ceiba POS en este celular!</p>
              <p className="text-xs text-emerald-50/90">
                Quedará como icono en tu pantalla de inicio en pantalla completa y con cámara escáner.
              </p>
            </div>
          </div>
          <button
            onClick={onInstallPwa}
            className="px-4 py-2.5 rounded-2xl bg-white text-emerald-900 font-extrabold text-xs hover:bg-emerald-50 cursor-pointer shrink-0"
          >
            Instalar App Ahora
          </button>
        </div>
      )}

      {/* SECTION 1: Remote Access Outside the Store (Cloudflare Secure HTTPS Tunnel) */}
      <div className="glass-panel rounded-3xl p-5 border-emerald-400/50 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                remoteActive ? 'glass-emerald text-white' : 'bg-emerald-950/90 text-emerald-300'
              }`}
            >
              <Globe className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-emerald-950">
                Acceso Remoto en Tiempo Real (Fuera del Negocio)
              </h2>
              <p className="text-xs text-emerald-800/80">
                Permite que tu mamá vea y use La Ceiba desde cualquier lugar con datos móviles o Wi-Fi de casa, cifrado con HTTPS + PIN.
              </p>
            </div>
          </div>

          <button
            disabled={togglingRemote}
            onClick={handleToggleRemote}
            className={`px-4 py-2.5 rounded-2xl font-extrabold text-xs flex items-center gap-2 cursor-pointer transition-all ${
              remoteActive
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'glass-emerald text-white hover:brightness-105'
            }`}
          >
            {togglingRemote ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Conectando túnel seguro...
              </>
            ) : remoteActive ? (
              <>
                <Power className="w-4 h-4" />
                Desactivar Acceso Remoto
              </>
            ) : (
              <>
                <Globe className="w-4 h-4" />
                Activar Acceso Remoto
              </>
            )}
          </button>
        </div>

        {info?.remote.error && (
          <p className="text-xs font-bold text-rose-700 bg-rose-500/10 border border-rose-300 rounded-2xl p-3">
            {info.remote.error}
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* PIN Security Control */}
          <div className="lg:col-span-5 bg-white/65 rounded-2xl p-4 border border-white/80 space-y-3">
            <div className="flex items-center gap-2 text-emerald-950">
              <Shield className="w-4 h-4 text-emerald-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider">PIN de Seguridad Remota</h3>
            </div>
            <p className="text-xs text-emerald-800/80">
              Solo quien tenga este PIN (o tu enlace mágico de WhatsApp) podrá conectarse desde afuera. En el PC local nunca te pedirá PIN.
            </p>
            <form onSubmit={handleUpdatePin} className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="2026"
                className="w-32 glass-input rounded-xl px-3 py-2 text-center font-mono text-base font-black tracking-widest"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-950 text-emerald-50 text-xs font-bold cursor-pointer"
              >
                Cambiar PIN
              </button>
            </form>
            {pinMsg && <p className="text-[11px] font-bold text-emerald-700">{pinMsg}</p>}
          </div>

          {/* Active Remote URL + QR + WhatsApp One-Tap */}
          <div className="lg:col-span-7">
            {remoteActive && info?.remote.magicUrl && info?.remote.qrDataUrl ? (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 flex flex-col sm:flex-row items-center gap-4">
                <div className="p-2 bg-white rounded-2xl shadow shrink-0">
                  <img src={info.remote.qrDataUrl} alt="QR Acceso Remoto" className="w-36 h-36 rounded-xl" />
                </div>
                <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                    <span className="w-2 h-2 rounded-full bg-emerald-200 animate-pulse" />
                    EN VIVO · HTTPS + Escáner de Cámara Activo
                  </span>
                  <p className="text-xs font-mono font-bold text-emerald-950 break-all bg-white/80 px-2.5 py-1.5 rounded-xl">
                    {info.remote.url}
                  </p>
                  <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
                    <button
                      onClick={handleSendWhatsAppToMom}
                      className="px-3.5 py-2 rounded-xl glass-emerald text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Enviar acceso a Mamá por WhatsApp
                    </button>
                    <button
                      onClick={handleCopyRemoteLink}
                      className="px-3 py-2 rounded-xl bg-white/85 hover:bg-white text-emerald-900 text-xs font-bold flex items-center gap-1.5 border border-emerald-900/10 cursor-pointer"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedLink ? 'Copiado' : 'Copiar Enlace'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white/50 border border-dashed border-emerald-700/25 rounded-2xl p-5 text-center space-y-2">
                <p className="text-xs font-bold text-emerald-900">
                  El acceso remoto está apagado (modo 100% local en la tienda).
                </p>
                <p className="text-xs text-emerald-800/75">
                  Toca <strong>“Activar Acceso Remoto”</strong> para generar un enlace seguro HTTPS que funciona desde cualquier celular fuera del negocio, sin configurar routers ni pagar servidores.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 2: Local Wi-Fi QR & Android APK Download */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Local Wi-Fi QR */}
        <div className="lg:col-span-6 glass-panel rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl glass-emerald text-white flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-emerald-950">Wi-Fi Local (Dentro del Negocio)</h2>
                <p className="text-xs text-emerald-800/75">100% sin internet · Vinculación directa con QR</p>
              </div>
            </div>
            <button
              onClick={loadInfo}
              className="p-2 rounded-xl bg-white/70 hover:bg-white text-emerald-900 cursor-pointer"
              title="Actualizar IP"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {info && (
            <div className="flex flex-col items-center text-center space-y-3 py-1">
              <div className="p-3 bg-white rounded-3xl shadow-md border border-emerald-200">
                <img src={info.qrDataUrl} alt="Código QR Wi-Fi Local" className="w-48 h-48 rounded-2xl" />
              </div>
              <p className="text-sm font-mono font-extrabold text-emerald-950 bg-white/75 px-4 py-1.5 rounded-xl border border-emerald-200">
                {info.webUrl}
              </p>
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <Wifi className={`w-4 h-4 ${connected ? 'text-emerald-600' : 'text-amber-600'}`} />
                <span>{clientsCount} dispositivo(s) conectados en tiempo real</span>
              </div>
            </div>
          )}
        </div>

        {/* Android APK Download & Manual Link */}
        <div className="lg:col-span-6 space-y-4">
          <div className="glass-panel rounded-3xl p-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-950 text-emerald-300 flex items-center justify-center">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-emerald-950">App Móvil Android (.APK / PWA)</h3>
                <p className="text-xs text-emerald-800/75">
                  Usa la cámara para escanear códigos y ver ventas en vivo
                </p>
              </div>
            </div>

            <ul className="space-y-1.5 text-xs text-emerald-900/90">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Opción 1 (Más fácil — sin instalar Android Studio):</strong> Abre el enlace remoto en Chrome del celular y toca <em>“Instalar App Ahora”</em>. Queda como icono en pantalla completa con escáner de cámara.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Opción 2 (Descargar .APK compilado gratis en la nube):</strong> Sube el proyecto a GitHub → pestaña <em>Actions</em> → descarga <code>La-Ceiba-POS-APK</code> (ya incluye el workflow automático <code>.github/workflows/build-apk.yml</code>).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Servidor Gratis 24/7 (sin PC en casa):</strong> Ya incluye <code>render.yaml</code> y <code>Dockerfile</code> listos para subir gratis a <strong>Render.com</strong> y conectar tu celular o APK desde cualquier lugar.
                </span>
              </li>
            </ul>

            <button
              onClick={handleDownloadApk}
              className="w-full py-3 rounded-2xl glass-emerald text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {info?.apkAvailable
                ? 'Descargar La-Ceiba-POS.apk (Listo en el PC)'
                : 'Descargar / Ver Guía de App Android (.APK)'}
            </button>

            {apkNotice && (
              <p className="text-xs font-medium text-amber-950 bg-amber-500/15 border border-amber-400/35 rounded-2xl p-3 leading-relaxed">
                {apkNotice}
              </p>
            )}
          </div>

          {/* Custom Server + PIN (for installed APK) */}
          <form onSubmit={handleSaveServerUrl} className="glass-panel rounded-3xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-extrabold text-emerald-950">Conectar desde APK Instalado</h3>
            </div>
            <p className="text-xs text-emerald-800/75">
              Pega aquí el enlace remoto (<code>https://...trycloudflare.com</code>) o la IP local (<code>http://192.168.x.x:3001</code>) y el PIN.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://...trycloudflare.com"
                className="sm:col-span-7 glass-input rounded-xl px-3 py-2 text-xs font-mono"
              />
              <input
                value={customPin}
                onChange={(e) => setCustomPin(e.target.value.replace(/\D/g, ''))}
                placeholder="PIN"
                maxLength={6}
                className="sm:col-span-2 glass-input rounded-xl px-2.5 py-2 text-xs font-mono text-center font-bold"
              />
              <button
                type="submit"
                className="sm:col-span-3 px-3 py-2 rounded-xl bg-emerald-950 text-emerald-50 text-xs font-bold cursor-pointer"
              >
                Conectar
              </button>
            </div>
            {savedMsg && <p className="text-xs font-bold text-emerald-700">{savedMsg}</p>}
          </form>
        </div>
      </div>
    </div>
  );
};
