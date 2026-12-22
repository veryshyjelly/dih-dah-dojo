import { fromBase64, toBase64 } from './api';
import type { InputProfile } from './types';
import type { EngineClient } from './engine-client';

// No packets or account identifiers. Keep the latest checkpoint in memory if storage fails.
export class LocalPath {
  private temporary = new Map<InputProfile, Uint8Array>();
  private key(input: InputProfile) {
    return `dojo.guest-path.v1.${input}`;
  }
  async restore(engine: EngineClient, input: InputProfile) {
    let bytes = this.temporary.get(input);
    if (!bytes) {
      let saved: string | null;
      try {
        saved = localStorage.getItem(this.key(input));
      } catch {
        return false;
      }
      if (!saved) return false;
      bytes = fromBase64(saved);
    }
    await engine.call('restore_checkpoint', bytes);
    return true;
  }
  async save(engine: EngineClient, input: InputProfile) {
    const bytes = await engine.call<Uint8Array>('checkpoint');
    try {
      localStorage.setItem(this.key(input), toBase64(bytes));
      this.temporary.delete(input);
      return 'Saved on this device';
    } catch {
      this.temporary.set(input, bytes);
      return 'This tab only · storage unavailable';
    }
  }
}
