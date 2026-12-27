import { BLOCKS } from '../../shared/blocks.js';
// The number of the block with this name, for those without a constant.
export const block = (name) => { const b = BLOCKS.find((o) => o && o.name === name); if (!b) throw new Error(`no block ${name}`); return b.id; };
