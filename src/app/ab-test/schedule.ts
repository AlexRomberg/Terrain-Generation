import Srand, { SrandInstance } from 'seeded-rand';

export interface ScheduledTrial {
  left: string;
  right: string;
  repeatOf?: number;
}

export interface ScheduleOptions {
  seed: number;
  trialsPerSession: number;
  repeats: number;
}

type Pair = readonly [string, string];

export function sessionTrials(
  ids: readonly string[],
  session: number,
  { seed, trialsPerSession, repeats }: ScheduleOptions,
): ScheduledTrial[] {
  const pairs = shuffledPairs(ids, seed);
  if (!pairs.length) {
    return [];
  }
  const trials = Array.from({ length: trialsPerSession }, (_, offset) => {
    const slot = session * trialsPerSession + offset;
    const [first, second] = pairs[slot % pairs.length];
    const flipped = Math.floor(slot / pairs.length) % 2 === 1;
    return flipped ? { left: second, right: first } : { left: first, right: second };
  });
  const random = new Srand(seed + session + 1);
  return withRepeats(shuffle(trials, random), repeats, random);
}

function shuffledPairs(ids: readonly string[], seed: number) {
  const random = new Srand(seed);
  const pairs = ids.flatMap((first, index) =>
    ids
      .slice(index + 1)
      .map((second): Pair => (random.random() < 0.5 ? [first, second] : [second, first])),
  );
  return shuffle(pairs, random);
}

function withRepeats(trials: ScheduledTrial[], count: number, random: SrandInstance) {
  const firstHalf = Array.from({ length: Math.floor(trials.length / 2) }, (_, index) => index);
  const originals = shuffle(firstHalf, random).slice(0, count);
  const earliest = Math.ceil((trials.length * 2) / 3);
  const result = [...trials];
  for (const original of originals) {
    const { left, right } = trials[original];
    result.splice(random.intInRange(earliest, result.length), 0, {
      left: right,
      right: left,
      repeatOf: original,
    });
  }
  return result;
}

function shuffle<T>(items: T[], random: SrandInstance) {
  for (let index = items.length - 1; index > 0; index--) {
    const other = random.intInRange(0, index);
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}
