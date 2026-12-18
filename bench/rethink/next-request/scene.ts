import { explain } from '../../../explain/index.ts';
import { contents } from './model.ts';

export default explain({
  model: () => ({ requests: 'ABC' }),
  draw: contents,
  narrative(say) {
    say('full', {
      title: 'Three seats for four letters',
      caption: 'We have space for three letters. Read each row from most recent to oldest. C just arrived and A has waited longest. To keep D we have to give up one of them.',
    });
    say('evict', {
      title: 'Which letter will we miss?',
      change: { requests: 'ABCD' },
      caption: 'LRU drops the least recently used letter, A. MRU drops the most recent, C. Both have made room for D. Look for A in each row before it comes back.',
    });
    say('again', {
      title: 'A comes back',
      change: { requests: 'ABCDA' },
      caption: 'MRU already has A, so it just moves to the front. LRU has to fetch A and loses B. Look back one step. If C had come back instead, the advantage would have gone the other way.',
    });
    say('instead', {
      title: 'Change only the last request',
      change: { requests: 'ABCDC' },
      caption: 'Replay the same first four requests, then ask for C. LRU still has it. MRU must fetch it and loses D. Which letter returns next determines which eviction was costly.',
    });
  },
});
