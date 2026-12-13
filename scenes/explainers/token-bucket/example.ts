import { setting } from '../../../explain/index.ts';
import { bucketRequest, bucketStart } from './model.ts';

// Both the bucket and the explanation of Rayner's fork run this same experiment.
export const RATE_SETTING = setting('rate', 'Refill per second', [['1', '1 token'], ['2', '2 tokens'], ['4', '4 tokens']], '2');
export const RATES = RATE_SETTING.options.map(({ value }) => Number(value));
// Six at once, three within the next second, then one after a four-second quiet spell:
// long enough at 2 and 4 tokens a second for min(5, …) to throw refill away, not at 1.
export const TIMES = [0, 0, 0, 0, 0, 0, 0.5, 1, 1, 5];
export const replay = (rate: number) => TIMES.reduce(bucketRequest, bucketStart(rate));
export const runAt = (rate: number) => replay(rate).calls;
