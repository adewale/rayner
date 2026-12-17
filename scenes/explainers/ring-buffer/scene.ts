import { AnimationGroup, Succession, Text, Group, keyed, Transform, linear } from '../../../src/index.ts';
import type { Choreography } from '../../../explain/index.ts';
import type { ScheduledAnimation, Vec, Mobject, Arrow } from '../../../src/index.ts';
import { explain, setting, isRefusal, type DrawContext } from '../../../explain/index.ts';
import { TYPE, code } from '../../../explain/drawing.ts';
import { queueOrder, ringStart, ringNext, ringBound } from './model.ts';
import type { RingState, RingEvent } from './model.ts';
import { shiftExample, arrayQueue, outcome, SLOTS, C, R, SLOT, angle, polar, pushArg, pointerRadius, pointer, pointerAt, drawRing, drawOverview, sayOverview, sayRing } from './picture.ts';

// Show the body of the operation in progress, with this ring's capacity in place of this.capacity.
const PUSH = [
  `if (length === ${SLOTS})`,
  '  throw new Full();',
  'data[tail] = v;',
  `tail = (tail + 1) % ${SLOTS};`,
  'length++;',
];
const POP = [
  'if (!length)',
  "  throw Error('Empty')",
  'const v = data[head];',
  'data[head] = null;',
  `head = (head + 1) % ${SLOTS};`,
  'length--; return v;',
];
/** The turn from one slot to another, the short way round. */
const turnBetween = (from: number, to: number) => {
  const d = angle(to) - angle(from);
  return d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
};
/** Animations side by side in group time that does not ease, so each member's own easing is not compounded. */
const together = (anims: ScheduledAnimation[]) => new AnimationGroup(anims, { rateFunc: linear });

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
    // The reading path keeps the ring and its order together. The implementation below is optional.
    const wrap = which === 'wrap';
    const fill = Array<RingEvent>(SLOTS).fill('push');
    const change = wrap ? ['pop', 'pop'] as const : ['push'] as const;
    const finish = wrap ? ['push', 'push'] as const : ['push'] as const;
    const rules = { events: ['push', 'pop'] as const, next: ringNext, bound: ringBound };
    // Use the same event lists to answer the questions and to play both drawings.
    const preview = (from: RingState, events: readonly RingEvent[]) => events.reduce((state, event) => {
      const after = ringNext(state, event);
      if (isRefusal(after)) throw new Error(after.reason);
      return after;
    }, from);
    const slots = this.state, full = preview(slots, fill), next = preview(full, change), result = preview(next, finish);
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
      caption: 'One ring is brand new. The other has taken five pushes. With the slots covered we can see just the two markers. Head points to the next value to read. Tail points to the next place to write. Their positions tell only part of the story.',
      predict: {
        prompt: 'Using head and tail alone, which ring can pop?',
        options: ['Ring 1', 'Ring 2', 'Cannot tell from the markers'],
        answer: sameMarkers ? 'Cannot tell from the markers' : 'Ring 2',
      },
    });
    say('fill', {
      ...overview, send: fill, live: false,
      title: `Both at slot ${full.head}. Only ring 2 can pop.`,
      line: 'Length distinguishes a full ring from an empty one.',
      caption: `Ring 1 has length ${slots.length}. In ring 2, writing slot ${written} wraps tail to ${full.tail}. That brings both markers back to their starting positions. Length ${full.length} distinguishes a full lap from an empty ring. ${this.answer}.`,
    });
    say('next', {
      ...overview, send: change, live: false,
      title: wrap ? 'Pop 1 and 2; the other values stay put' : 'Push 6 is refused: every slot is occupied',
      line: 'The slot numbers stay fixed.',
      caption: wrap
        ? 'Pop reads 1 at head, then 2, and advances head to slot 2. Values 3, 4 and 5 stay in their original slots. Tail still points at slot 0, the first place a push can reuse.'
        : 'Push 6 finds all five slots occupied. The queue still holds 1, 2, 3, 4, 5, and head and tail stay at slot 0.',
    });
    say('result', {
      ...overview, send: finish, live: true,
      title: wrap ? 'Answer: reuse slots 0 and 1, with no stored value moved' : 'Push 7 is refused too; the queue is unchanged',
      line: wrap ? 'Follow 3 from head. Which value comes after 5?' : 'Follow 1 from head. Did either push replace it?',
      caption: wrap
        ? 'The slots emptied by the pops now hold 6 and 7. Head stays on 3 in slot 2 as tail catches up. Use the pop button three times. Head wraps from slot 4 to slot 0, so 6 follows 5 in the queue. Pop twice more. Both markers are back at slot 2, but length has fallen from five to zero.'
        : 'Compare the Refused list with Queue order. The list grows from 6 to 6 and 7, but slot 0 still holds 1 and length stays at 5. Use the pop button to make room, then try push. Open Details to inspect the code.',
    });

    // Checked on every frame by rayner check: a pointer moving between slots goes round the ring,
    // never across it, so its arrow always starts on the pointers' circle.
    const arrowBase = (ptr: Mobject, name: 'head' | 'tail') => (ptr.find(`ring:pointer:${name}:arrow`) as Arrow).line.start();
    this.addInvariant('pointers stay on their circle', (scene) => {
      let checked = false;
      for (const name of ['head', 'tail'] as const) {
        const ptr = scene.find(`ring:pointer:${name}`);
        if (!ptr) continue;
        const [x, y] = arrowBase(ptr, name), r = Math.hypot(x - C[0], y - C[1]);
        if (Math.abs(r - pointerRadius) > 1e-3) return `the ${name} arrow starts ${r.toFixed(3)} from the centre, not ${pointerRadius.toFixed(3)}`;
        checked = true;
      }
      return checked;
    });
    const counters = ['head', 'tail', 'length'] as const;
    const summary = (st: RingState) => st.operation ? `${st.operation}: ${outcome(st)}` : 'Push into an empty ring';
    /** One angle drives a pointer round the ring, the short way, drawn afresh at each sampled angle. */
    const turn = (c: Choreography, { look }: DrawContext, name: 'head' | 'tail', from: number, to: number) => {
      const a0 = angle(from), a1 = a0 + turnBetween(from, to);
      return c.follow({ from: a0, to: a1, draw: (a) => (a === a1 ? pointer(look, name, to) : pointerAt(look, name, a)) }, { targets: [`ring:pointer:${name}`], runTime: 0.45 });
    };
    /** The last operation's outlines go, and push(v) shows this operation's argument. */
    const arrive = (c: Choreography, before: RingState, after: RingState, keepMarks: boolean) => {
      const out: ScheduledAnimation[] = [];
      // Outlines the new state does not keep go; one that stays on the same slot stays put.
      if (!keepMarks) for (const m of before.marks) if (!after.marks.some((n) => n.slot === m.slot && n.kind === m.kind)) out.push(c.leave(`ring:mark:${m.slot}`, { runTime: 0.3 }));
      const was = `ring:incoming:${pushArg(before.operation) ?? 'none'}`, now = `ring:incoming:${pushArg(after.operation) ?? 'none'}`;
      if (was !== now) out.push(c.leave(was, { runTime: 0.4 }), c.enter(now, {}, { runTime: 0.4 }));
      if (!c.has('ring:arg', 'from') && c.has('ring:arg', 'to')) out.push(c.enter('ring:arg', {}, { runTime: 0.3 }));
      if (c.has('ring:arg', 'from') && !c.has('ring:arg', 'to')) out.push(c.leave('ring:arg', { runTime: 0.3 }));
      out.push(c.morph('code', { match: 'key', staged: true, runTime: 0.4 }));
      return together(out);
    };
    /** The outline on `slot`, drawn unless it was already there (then it lands with the rest). */
    const outline = (c: Choreography, slot: number, runTime: number): ScheduledAnimation[] =>
      c.has(`ring:mark:${slot}`, 'from') ? [] : [c.enter(`ring:mark:${slot}`, { create: true }, { runTime })];
    /** A new tray run: the old tray leaves and the new label comes in. */
    const newTray = (c: Choreography, before: RingState, after: RingState) => {
      if (before.tray?.label === after.tray!.label && after.tray!.values.length > 1) return [];
      const out: ScheduledAnimation[] = c.keys('from').filter((k) => k.startsWith('ring:tray:')).map((k) => c.leave(k, { runTime: 0.3 }));
      out.push(c.enter(`ring:tray:${after.tray!.label}`, {}, { runTime: 0.3 }));
      return [together(out)];
    };
    const fields = (c: Choreography) => together([
      c.morph('ring:readout', { match: 'index', runTime: 0.45 }),
      c.morph('ring:results', { match: 'text', staged: false, runTime: 0.45 }),
    ]);

    const implementation = {
      ...rules, kind: 'detail' as const,
      draw(st: RingState, drawing: DrawContext) {
        const { look } = drawing;
        const readout = new Group(...counters.flatMap((name, i) => {
          const label = new Text(name, { fontSize: TYPE.small, color: look.soft }).moveTo([-0.25 + i * 2.6, 2.68], [-1, 0]);
          const value = new Text(String(st[name]), { fontSize: TYPE.label, color: look.ink }).moveTo([label.box()![2] + 0.2, 2.68], [-1, 0]);
          return [label, value];
        }));
        const results = new Text(summary(st), {
          fontSize: TYPE.label, color: st.error ? look.bad : look.ink, weight: 'bold',
        }).moveTo([3.5, 1.84]);
        const lines = st.operation === 'pop' ? POP : PUSH;
        const panel = code(drawing, lines, {
          at: [-0.55, -4.25, 7.55, 1.28], align: 'top', width: 8.1, size: TYPE.small, key: 'code',
          lit: st.operation ? { lines: st.error ? [0, 1] : [2, lines.length - 1] } : null,
        });
        return keyed(new Group(drawRing(st, look), keyed(readout, 'ring:readout'), keyed(results, 'ring:results'), panel), 'ring:implementation');
      },
      describe: (st: RingState) => `${sayRing(st)} Head ${st.head}, tail ${st.tail}, length ${st.length}. ${summary(st)}`,
      // A push takes 1.8 s, a pop 2.1 s and a refused push, which travels, is crossed and is trayed, 3 s.
      runTime: ({ event, after }: { event: RingEvent; after: RingState }) => (event === 'pop' ? 2.1 : after.error ? 3 : 1.8),
      transition(c: Choreography, { event, before, after }: { event: RingEvent; before: RingState; after: RingState }, drawing: DrawContext) {
        if (event === 'push') {
          const slot = before.tail;
          if (after.error) {
            // Refused: the value travels toward the slot it would have taken and goes no further,
            // is crossed out there, and goes to the tray. Built in the order it plays.
            const k = after.tray!.values.length - 1, near = polar(angle(slot), R + SLOT + 0.38);
            const first = arrive(c, before, after, false), tray = newTray(c, before, after), drawn = outline(c, slot, 0.35);
            const to = c.to(`ring:tray:${k}`), cross = c.to(`ring:tray:${k}:cross`);
            const by: Vec = [near[0] - to.center()[0], near[1] - to.center()[1]];
            const bad = c.insert(`ring:tray:${k}`, c.from(`ring:incoming:${pushArg(after.operation)}`));
            const crossed = c.insert(`ring:tray:${k}:cross`, cross.copy().shift(by));
            crossed.setOpacity(0);
            return new Succession([
              first,
              ...tray,
              ...drawn,
              new Transform(bad, to.copy().shift(by), { runTime: 0.6 }),
              new Transform(crossed, cross.copy().shift(by), { runTime: 0.4 }),
              together([new Transform(bad, to, { runTime: 0.5 }), new Transform(crossed, cross, { runTime: 0.5 })]),
              together([fields(c), c.rest({ runTime: 0.45 })]),
            ]);
          }
          // The slot at tail is outlined first, then the value is copied into it, then tail moves on.
          return new Succession([
            arrive(c, before, after, false),
            ...outline(c, slot, 0.35),
            together([
              c.enter(`ring:value:${slot}`, { from: `ring:incoming:${pushArg(after.operation)}` }, { runTime: 0.6 }),
              c.morph(`ring:slot:${slot}`, { runTime: 0.6 }),
            ]),
            together([turn(c, drawing, 'tail', before.tail, after.tail), fields(c), c.rest({ runTime: 0.45 })]),
          ]);
        }
        const slot = before.head, k = after.tray!.values.length - 1;
        const first = arrive(c, before, after, before.operation === 'pop'), tray = newTray(c, before, after);
        // Build the proxy before claiming its source, then retire that source exactly
        // as the identical proxy takes its place. Pop transfers ownership of this value.
        const delivered = c.enter(`ring:tray:${k}`, { from: `ring:value:${slot}` }, { runTime: 0.6 });
        const retired = c.leave(`ring:value:${slot}`, {runTime: 0});
        // The value at head is copied out to the tray, its slot empties, and head moves on.
        return new Succession([
          first,
          ...tray,
          together([
            ...outline(c, slot, 0.4),
            together([retired, delivered]),
          ]),
          c.morph(`ring:slot:${slot}`, { runTime: 0.35 }),
          together([turn(c, drawing, 'head', before.head, after.head), fields(c), c.rest({ runTime: 0.45 })]),
        ]);
      },
    };
    const first = arrayQueue(queueOrder(full)), second = arrayQueue(first.after);
    say('implementation-slots', {
      ...implementation, start: slots, live: false,
      title: 'Answer: keep the values still, and move two markers instead',
      line: 'Which field tells a full ring from an empty one?',
      predict: { options: [...counters], answer: counters.findIndex(field => slots[field] !== full[field]) },
      caption:
        'Keep five fixed slots and remember two positions: head, the slot pop reads next, and tail, the slot push writes next. Push writes at tail and moves tail on; pop reads at head and moves head on. Values stay in their slots while head and tail move, and both wrap back to slot 0 to reuse freed slots. Queue order starts at head, not at the leftmost or lowest-numbered slot. The three fields start at 0.',
    });
    say('implementation-fill', {
      ...implementation, send: fill, live: false,
      title: 'Answer: both back at slot 0, so only length says full',
      line: wrap ? 'Predict: pop twice. Which values leave, and does anything move?' : 'Predict: the ring is full. What does push 6 do?',
      predict: wrap
        ? { options: ['1 and 2 leave; nothing else moves', '1 and 2 leave; 3, 4 and 5 shift left'], answer: next.data.every((v, i) => v === null || v === full.data[i]) ? 0 : 1 }
        : { options: ['Throws Full', 'Overwrites 1', 'Writes past slot 4'], answer: next.error === 'Full' ? 'Throws Full' : 'Overwrites 1' },
      caption: 'Each push writes v at tail and adds one to length. The fifth push writes slot 4. Adding one gives 5, outside the ring. The % operator takes the remainder after division by five, so 5 % 5 sends tail back to slot 0. Both markers match their starting positions, but length now reads 5. The ring is full.',
    });
    say('implementation-next', {
      ...implementation, send: change, live: false,
      title: wrap ? 'Answer: 1 and 2 leave, and no other value moves' : 'Answer: push 6 throws Full before changing anything',
      line: wrap ? 'Predict: tail is at 0. Where do push 6 and push 7 go?' : 'The first line of push finds length === 5.',
      ...(wrap && { predict: {
        options: ['Slots 0 and 1', 'Slots 2 and 3', 'Neither: the ring is full'],
        answer: result.error ? 'Neither: the ring is full' : `Slots ${result.data.indexOf(6)} and ${result.data.indexOf(7)}`,
      } }),
      caption: wrap
        ? `Each pop copies the value at head out to the tray, clears its slot and moves head on: 1 from slot 0, then 2 from slot 1, and head is at 2. The array queue would have moved ${first.moved} values and then ${second.moved}; the ring moved none. Tail is still at 0, the first of the two outlined slots the pops freed.`
        : 'Push checks length === 5 on its first line, so with length 5 it throws Full before writing a slot or moving either marker. The 6 is crossed out short of slot 0 and goes to the refused tray, and head, tail and length do not change.',
    });
    say('implementation-result', {
      ...implementation, send: finish, live: true,
      title: wrap ? 'Answer: into slots 0 and 1, the slots the pops freed' : 'push 7 is refused too, and the ring is unchanged',
      line: wrap ? `Read from head, slot ${result.head}: ${queueOrder(result).join(', ')}.` : 'Head, tail and length still read 0, 0 and 5.',
      caption: wrap
        ? 'Tail wrapped to 0 after the fifth push, so 6 and 7 are copied into slots 0 and 1, the storage two pops gave back, and no stored value moves. Length is back to 5, with head and tail both at 2. Left to right the slots hold 6, 7, 3, 4, 5, but the queue starts at head and wraps past slot 4, so the markers decide the order, not the slot numbers.'
        : 'push 7 is refused the same way and joins 6 in the refused tray; the ring still holds 1 to 5. Some ring buffers overwrite the oldest value instead. This one refuses, so no stored value is lost and the caller must handle Full.',
    });
  },
});
