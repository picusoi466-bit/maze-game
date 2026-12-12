// The five descents of Lanterndeep. Each level is bigger, loopier and hungrier:
// more braided shortcuts (some behind locked gates), more lanterns to widen your
// light, more braziers to refill your oil, and a warden who patrols faster.
// Par times feed the star rating on the level-complete screen.

export const LEVELS = [
  {
    name: 'The Sunken Steps',
    tagline: 'Learn the dark. It is patient.',
    cols: 15, rows: 11, braid: 0.06,
    lanterns: 1, keys: 0, gates: 0, gems: 4, braziers: 1, compass: false,
    wardens: 0, wardenSpeed: 0, parSeconds: 45,
  },
  {
    name: 'Brasskey Halls',
    tagline: 'A locked gate guards the short way home.',
    cols: 19, rows: 13, braid: 0.10,
    lanterns: 2, keys: 1, gates: 1, gems: 6, braziers: 2, compass: true,
    wardens: 0, wardenSpeed: 0, parSeconds: 75,
  },
  {
    name: 'The Warden\u2019s Gallery',
    tagline: 'Something else walks these corridors.',
    cols: 25, rows: 17, braid: 0.13,
    lanterns: 2, keys: 1, gates: 1, gems: 8, braziers: 2, compass: true,
    wardens: 1, wardenSpeed: 2.1, parSeconds: 110,
  },
  {
    name: 'Oil and Echoes',
    tagline: 'Your lantern drinks faster down here.',
    cols: 33, rows: 23, braid: 0.16,
    lanterns: 3, keys: 2, gates: 2, gems: 10, braziers: 3, compass: true,
    wardens: 1, wardenSpeed: 2.5, parSeconds: 170,
  },
  {
    name: 'The Heart of the Deep',
    tagline: 'Every wrong turn you ever took, at once.',
    cols: 41, rows: 29, braid: 0.19,
    lanterns: 3, keys: 2, gates: 2, gems: 12, braziers: 4, compass: true,
    wardens: 2, wardenSpeed: 2.8, parSeconds: 260,
  },
];

/** Oil drains per second; deeper levels drink a little faster. */
export function oilDrainPerSecond(levelIndex) {
  return 0.55 + levelIndex * 0.16;
}

/** Star rating: one for escaping, one for beating par, one for a rich haul. */
export function starRating(level, seconds, gemsFound) {
  let stars = 1;
  if (seconds <= level.parSeconds) stars++;
  if (gemsFound >= Math.ceil(level.gems * 0.6)) stars++;
  return stars;
}

/** mm:ss.t — the HUD clock and every results screen share this format. */
export function formatClock(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}
