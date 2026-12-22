export type Lever = 'dit' | 'dah';
export type KeyMode = 'A' | 'B';
const opposite = (side: Lever): Lever => (side === 'dit' ? 'dah' : 'dit');

// Called at element boundaries, never by the audio renderer. A quick press during
// a mark or space must survive until the next boundary, even after release.
export class Paddles {
  private sources = new Map<string, Lever>();
  private pending: Lever | null = null;
  private last: Lever | null = null;
  private squeezed = false;
  constructor(private readonly mode: KeyMode) {}
  held(side: Lever) {
    for (const value of this.sources.values()) if (value === side) return true;
    return false;
  }
  press(source: string, side: Lever) {
    if (this.sources.has(source)) return;
    const already = this.held(side);
    this.sources.set(source, side);
    if (!already) this.pending = side;
    if (this.held(opposite(side))) this.squeezed = true;
  }
  release(source: string) {
    if (!this.sources.delete(source)) return;
    if (this.squeezed && !this.sources.size && this.last) {
      this.pending = this.mode === 'B' ? opposite(this.last) : null;
      this.squeezed = false;
    }
  }
  next(): Lever | null {
    const both = this.held('dit') && this.held('dah');
    let side = this.pending;
    if (both && this.last) side = opposite(this.last);
    else if (!side) side = this.held('dit') ? 'dit' : this.held('dah') ? 'dah' : null;
    this.pending = null;
    this.squeezed = both;
    this.last = side;
    return side;
  }
}
