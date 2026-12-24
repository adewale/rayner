import { explain } from '../../../explain/index.ts';
import { DOOR_EVENTS, doorNext, doorStart, type DoorState } from './model.ts';
import { drawDoor, pushComparison } from './picture.ts';

const outcomes = { open: 'Opens the door', closed: 'Leaves the door closed' };
const answer = (rule: DoorState | undefined) => {
  if (!rule || rule.door === 'locked') throw new Error('The key must unlock the door');
  return outcomes[rule.door];
};

export default explain({
  model: doorStart,
  events: DOOR_EVENTS, next: doorNext,
  draw: (state, ctx, { compare }) => ({
    ...drawDoor(state, ctx),
    ...(compare && state.door !== 'locked' && pushComparison(state, ctx)),
  }),
  shown: { compare: false },
  describe: ({ door }, { compare }) => compare && door === 'closed'
    ? 'Left, the bolt blocks the push. Centre, the key withdraws the bolt and the panel stays closed. Right, a push opens it.'
    : door === 'open' ? 'Open door, panel swung aside.'
    : door === 'locked' ? 'Locked door, panel shut and bolt in place.' : 'Closed door, panel shut and bolt withdrawn.',
  narrative(say) {
    say('door', {
      words: ({ rule }) => ({
        title: 'Will the key open the door?',
        line: 'Watch the bolt on the right and the wide panel.',
        caption: 'The first delivery of the morning has arrived. You’re inside the shop. The driver is outside with both hands full. Between you is a locked glass door.\n\nYou reach for the key. Once you’ve turned it, can the driver walk straight in?',
        predict: { options: Object.values(outcomes), answer: answer(rule), reveal: 'rule' },
      }),
    });
    say('locked', {
      live: true,
      title: 'The same push, twice',
      line: 'Picture one push before the key turns and one after.',
      caption: 'Suppose you push the door now. A bolt sticks out of the door into the frame. The bolt catches, and the door stays locked.\n\nNow suppose you turn the key first. The bolt slides back into the door. What would the same push do then?',
    });
    say('rule', {
      send: ['unlock'], shown: { compare: true },
      words: ({ rule }) => ({
        title: `Unlocking ${answer(rule).toLowerCase()}`,
        line: 'Compare the two pushes with the key turn in the middle.',
        caption: rule?.door === 'open'
          ? 'This door has an automatic opener. Turning the key withdraws the bolt and swings the panel aside. The driver can walk in. A second push would find the door already open.'
          : 'The key withdraws the bolt. Opening still takes a push. This time the panel swings aside and the driver steps inside.\n\nImagine writing the controls for this door. Is it enough to remember whether it’s open or shut? Both pushes began with a shut door. The first met the bolt. The second swung the panel open. To tell those situations apart, the controller needs three states. The door can be locked, closed and unlocked, or open.',
      }),
    });
  },
});
