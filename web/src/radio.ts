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

// Practice sequence, not a measured ordering of perceptual difficulty.
export const channelSteps = ['clean', 'noise', 'fading', 'pileup'] as const;
export function nextChannel(position: { level: number; run: number }, correct: boolean | null) {
  if (correct === null) return position;
  if (!correct) return { level: Math.max(0, position.level - 1), run: 0 };
  if (position.run === 0) return { ...position, run: 1 };
  return { level: Math.min(channelSteps.length - 1, position.level + 1), run: 0 };
}
