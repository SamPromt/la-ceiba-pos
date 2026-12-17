import fs from 'node:fs';
import { Tunnel, bin, install } from 'cloudflared';

export interface RemoteTunnelState {
  status: 'stopped' | 'starting' | 'active' | 'error';
  url: string | null;
  error: string | null;
  startedAt: string | null;
}

class RemoteTunnelManager {
  private tunnel: Tunnel | null = null;
  private state: RemoteTunnelState = {
    status: 'stopped',
    url: null,
    error: null,
    startedAt: null,
  };

  getState(): RemoteTunnelState {
    return { ...this.state };
  }

  async start(port: number): Promise<RemoteTunnelState> {
    if (this.state.status === 'active' && this.state.url) {
      return this.getState();
    }
    if (this.state.status === 'starting') {
      return this.getState();
    }

    this.state = { status: 'starting', url: null, error: null, startedAt: null };

    try {
      // Download cloudflared binary automatically if not present yet
      if (!fs.existsSync(bin)) {
        console.log('⬇️  Descargando binario seguro de Cloudflare Tunnel (solo la primera vez)...');
        await install(bin);
      }

      const t = Tunnel.quick(`http://127.0.0.1:${port}`);
      this.tunnel = t;

      t.on('exit', () => {
        if (this.tunnel === t) {
          this.tunnel = null;
          this.state = { status: 'stopped', url: null, error: null, startedAt: null };
        }
      });

      const url = await new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Tiempo agotado iniciando túnel remoto. Verifica conexión a internet en el PC.'));
        }, 25000);

        t.once('url', (u: string) => {
          clearTimeout(timeout);
          resolve(u);
        });

        t.once('error', (err: Error) => {
          clearTimeout(timeout);
          reject(err);
        });
      });

      this.state = {
        status: 'active',
        url,
        error: null,
        startedAt: new Date().toISOString(),
      };
      console.log(`🌐 Acceso Remoto (Fuera del Negocio) activo: ${url}`);
      return this.getState();
    } catch (err: unknown) {
      this.stop();
      const message = err instanceof Error ? err.message : 'No se pudo iniciar el túnel remoto';
      this.state = { status: 'error', url: null, error: message, startedAt: null };
      return this.getState();
    }
  }

  stop(): RemoteTunnelState {
    if (this.tunnel) {
      try {
        this.tunnel.stop();
      } catch {
        // ignore
      }
      this.tunnel = null;
    }
    this.state = { status: 'stopped', url: null, error: null, startedAt: null };
    return this.getState();
  }
}

export const remoteTunnel = new RemoteTunnelManager();
