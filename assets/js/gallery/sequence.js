// Independent sequences keep the ridges and boat in place when the sky changes.
export function sequence(seed) {
  return (low = 0, high = 1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return low + seed / 4294967296 * (high - low);
  };
}
