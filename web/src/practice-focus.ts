import type { Goal } from './curriculum';
import type { InputProfile } from './types';

// The existing random progress generation separates accounts and changes on reset.
// No learner identifier, schedule or session history is stored in this preference.
const memory = new Map<string, Goal>();
function key(epoch: string, input: InputProfile) {
  return `dojo-focus:${epoch}:${input}`;
}
export function loadFocus(epoch: string, input: InputProfile): Goal {
  const fallback = memory.get(key(epoch, input));
  if (fallback) return fallback;
  try {
    const value = localStorage.getItem(key(epoch, input));
    if (value === 'meaning' || value === 'radio') return value;
  } catch {
    /* Storage is optional. */
  }
  return 'fluency';
}
export function saveFocus(epoch: string, input: InputProfile, goal: Goal) {
  try {
    localStorage.setItem(key(epoch, input), goal);
    memory.delete(key(epoch, input));
  } catch {
    memory.set(key(epoch, input), goal);
  }
}
export function forgetFocus(epoch: string) {
  memory.delete(key(epoch, 'touch'));
  memory.delete(key(epoch, 'keyboard'));
  try {
    localStorage.removeItem(key(epoch, 'touch'));
    localStorage.removeItem(key(epoch, 'keyboard'));
  } catch {
    /* A new generation cannot read this preference. */
  }
}
