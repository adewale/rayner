import { explain, setting } from '../../../explain/index.ts';
import { isRefusal } from '../../../explain/model.ts';
import { type DrawContext, table } from '../../../explain/drawing.ts';
import { ringStart, ringNext, ringBound } from './model.ts';
import type { RingState, RingEvent } from './model.ts';
import { shiftExample, SLOTS, drawOverview, sayOverview } from './picture.ts';

export default explain({
  meta: {
    sources: [
      'https://github.com/ivarvong/lantern/blob/2c7bad5/scenes/ring-buffer.doc.json',
      'https://tc39.es/ecma262/2025/#sec-array.prototype.shift',
    ],
  },
  settings: [
    setting('operations', 'Operations', [['wrap', 'Push 5, pop 2, push 2'], ['full', 'Push 7 into five slots']]),
  ],
  headingSize: 0.6, style: 'dusk',
  model: (): RingState => ringStart(SLOTS),
  narrative(say, options) {
    const which = options.operations;

    // The queue the ring replaces: an array whose pop moves every value left.
    say('shift', shiftExample());
    // The reading path keeps the ring and its order together.
    const wrap = which === 'wrap';
    const fill = Array<RingEvent>(SLOTS).fill('push');
    const change = wrap ? ['pop', 'pop'] as const : ['push'] as const;
    const finish = wrap ? ['push', 'push'] as const : ['push'] as const;
    const rules = { events: ['push', 'pop'] as const, next: ringNext, bound: ringBound };
    // Use the same event lists to answer the prediction and to play the drawing.
    const preview = (from: RingState, events: readonly RingEvent[]) => events.reduce((state, event) => {
      const after = ringNext(state, event);
      if (isRefusal(after)) throw new Error(after.reason);
      return after;
    }, from);
    const slots = this.state, full = preview(slots, fill);
    if (full.length !== 5 || full.head !== 0 || full.tail !== 0 || full.next !== 6)
      throw new Error('The wrap and refusal examples need five pushes into an empty five-slot ring before push 6');
    const written = full.marks[0]!.slot;
    const sameMarkers = slots.head === full.head && slots.tail === full.tail;
    const overview = {
      ...rules, describe: sayOverview, runTime: 0.4,
      draw: (st: RingState, drawing: DrawContext) => drawOverview(st, drawing, full),
    };
    say('slots', {
      ...overview, start: slots, live: false,
      title: 'One ring is full. The other is empty.',
      line: 'H marks the next read. T marks the next write.',
      caption: `Give the queue five fixed slots, numbered 0 through 4. Head marks the next read. Tail marks the next write. Whenever a marker leaves slot 4, it returns to slot 0. That’s the ring.\n\nOne queue is new. The other has taken five pushes. Head and tail point to slot 0 in both queues. How can we tell which one has work for the printer?`,
      predict: {
        prompt: 'Using head and tail alone, which ring can pop?',
        options: ['Ring 1', 'Ring 2', 'Cannot tell from the markers'],
        answer: sameMarkers ? 'Cannot tell from the markers' : 'Ring 2',
      },
    });
    say('fill', {
      ...overview, send: fill, live: false,
      title: `Both at slot ${full.head}. Only ring 2 can pop.`,
      line: 'This ring uses length to distinguish full from empty.',
      caption: `On this ring, push adds a job and pop removes the oldest one. That’s the job shift() took from the array. Ring 1 has length ${slots.length}, so it has nothing to give you. Ring 2 has taken jobs 1 through 5. Writing the fifth in slot ${written} sent tail back to slot ${full.tail}. Its length is ${full.length}.`,
    });
    say('next', {
      ...overview, send: change, live: false,
      title: wrap ? 'Pop 1 and 2; the other values stay put' : 'Push 6 is refused: every slot is occupied',
      line: 'The slot numbers stay fixed.',
      caption: wrap
        ? `Pop twice. First you get job 1 from slot 0, then job 2 from slot 1. Head now points at slot 2. Job 3 has become first in line without moving an inch.\n\nTail still points at slot 0. That’s just where the first job left a hole.`
        : `Job 6 arrives. Tail points to slot 0, but job 1 is still there. Writing into that slot would destroy the oldest unread job. This queue checks length before writing. It refuses the push and leaves both markers at 0.`,
    });
    say('result', {
      ...overview, send: finish, live: true,
      title: wrap ? 'Job 6 goes into slot 0. Who comes first?' : 'Push 7 is refused too',
      line: wrap ? 'Follow 3 from head. Which value comes after 5?' : 'Follow 1 from head. Did either push replace it?',
      caption: wrap
        ? `Job 7 takes slot 1. In slot order the jobs are now 6, 7, 3, 4, 5. Start at head instead. You get 3, 4, 5 and then, around the bend, 6 and 7.\n\nRemove those five jobs and head would meet tail again at slot 2. This time length would be zero.\n\n${this.answer}.`
        : `Job 7 finds the same full queue. What would free a slot? Removing job 1 would advance head to slot 1 and reduce length to four.\n\nThen tail could safely write a new job in slot 0. It would wait behind 2, 3, 4 and 5, even though it occupies the lowest slot.\n\n${this.answer}.`,
    });

    const four = preview(slots, fill.slice(0, -1));
    const comparison = { read: four.head, write: four.tail, cells: SLOTS, length: four.length };
    say('capacity', {
      title: 'Four pushes into five cells. Is there room for one more?',
      line: 'One design counts items. The other always leaves one cell unused.',
      example: comparison,
      draw: (st: typeof comparison, s: DrawContext) => table(s, ['Rule', 'Next read', 'Next write', 'Capacity'], [
        { key: 'count', cells: ['Track length', st.read, st.write, st.cells] },
        { key: 'spare', cells: ['Leave one free', st.read, st.write, st.cells - 1] },
      ], { key: 'capacities', columns: { left: -7, right: 7 }, at: [0, 1.7], gap: 1.25, size: 0.6 }),
      caption: `It depends on what you keep track of. With a length count you can use all five slots. Another design always leaves one slot free. After four pushes, one more write would bring the write marker round to the read marker. That design already counts as full.\n\nGiving up a slot buys an unambiguous signal. Whenever the markers meet, the queue is empty.`,
    });
  },
});
