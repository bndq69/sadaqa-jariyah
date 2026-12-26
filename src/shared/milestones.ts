const FIXED_MILESTONES = [10, 25, 50, 100];

/**
 * Prevents spamming families/admin on every single dua tap.
 * Fires on 10, 25, 50, 100, then every +100 (200, 300, ...).
 */
export function shouldNotifyDuaMilestone(newTotal: number, lastNotified: number): number | null {
  if (newTotal <= lastNotified) return null;

  for (const m of FIXED_MILESTONES) {
    if (newTotal >= m && lastNotified < m) {
      return m;
    }
  }
  if (newTotal >= 200) {
    const bucket = Math.floor(newTotal / 100) * 100;
    if (bucket > lastNotified) {
      return bucket;
    }
  }
  return null;
}
