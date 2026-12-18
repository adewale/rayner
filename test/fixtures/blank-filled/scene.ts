import { Text } from '../../../src/index.ts';
import { explain } from '../../../explain/index.ts';
import { start } from './model.ts';

export default explain({
  narrative(say) {
    say('start', {
      title: 'Ten sorts before nine',
      line: 'Read each number as text: "1", "10", "9".',
      caption: 'With no compare function, sort() compares the elements as strings. As text, "10" begins with "1", so it comes before "9", whatever the numbers are worth.',
      example: start(),
      draw: (st, c) => new Text(`${st.input} sorts to ${st.sorted}`, { fontSize: 0.7, color: c.look.ink }),
    });
  },
});
