// Keep the operator stable across replays and the simulated reply. Character
// speed may change, but never compress the listener's chosen word spacing.
export function operator(index: number, hz: number, c: number, e: number) {
  const direction = hz > 900 ? -1 : 1;
  const step = [0, 1, -1][index % 3];
  const frequency = Math.min(1000, Math.max(300, hz + direction * step * 100));
  // At a pitch boundary, use a smaller offset on the same side instead.
  return {
    frequency: frequency === hz && step ? hz + direction * 50 : frequency,
    c: Math.min(60, Math.max(12, e, c + step * 2)),
  };
}
