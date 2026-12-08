// In-browser mock backend. Every record is synthetic.
import { MIN } from '../../domain/constants.js';
import { dispatch } from './actions.js';
import { seedState } from './seed.js';

const KEY = 'diladrive-design-corrections-v2';
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v?.version === 4 ? v : null; } catch { return null; } };

export function createMockService() {
  let data = read() || seedState();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage unavailable */ } };
  return {
    kind: 'mock',
    snapshot: () => data,
    async execute(operation, payload, actor) {
      const r = dispatch(data, operation, payload, actor);
      if (r.ok) { data = r.state; save(); }
      return r;
    },
    // Demonstration controls. A production service has no equivalent.
    advanceClock(minutes) { data = { ...data, now: data.now + minutes * MIN }; save(); },
    reset() { data = seedState(); save(); },
  };
}
