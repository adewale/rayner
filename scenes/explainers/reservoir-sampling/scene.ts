import { explain, setting } from '../../../explain/index.ts';
import { broadcast, saved, sameRoll } from './model.ts';
import { radio, rollGrid, odds, survival, recorder, possibilities, chances, pairs } from './picture.ts';

const nights = { first: broadcast('first'), second: broadcast('second') };

export default explain({
  meta: { sources: ['https://www.gnu.org/software/coreutils/manual/html_node/shuf-invocation.html', 'https://en.wikipedia.org/wiki/Reservoir_sampling', 'https://www.cs.umd.edu/~samir/498/vitter.pdf'] },
  settings: [setting('tape', 'Night', ['first', 'second'])],
  model: ({ tape }) => nights[tape].first,
  shown: { tickets: false },
  draw: radio,
  headingSize: 0.56,

  narrative(say, { tape }) {
    const { second, anotherCoin, third, fourth, twoSongs } = nights[tape];

    const names: Record<string, string> = { A: 'Alice', B: 'Bob', C: 'Carol', D: 'David' };
    const held = saved(second), lost = held === 'A' ? 'B' : 'A';

    say('phone', {
      title: 'One song at midnight',
      caption: 'You host a late-night radio show. At midnight you’ll play one last song. Each listener gets one request and you’ve promised them equal chances.\n\nAlice calls first. You save her request as A. Your display holds one song and a count. Once a song goes, it’s gone for good. Four people might call tonight, or four thousand. How will you keep your promise?',
    });

    say('two', {
      title: 'Bob calls. You toss a coin.',
      caption: `Heads swaps in Bob’s song, B. Tails keeps Alice’s. The strip on the right shows their chances before the toss. Each gets half.\n\nTonight it’s ${held === 'A' ? 'tails' : 'heads'}. ${names[held]} stays on the display. ${names[lost]}’s song is gone.`,
      state: second, draw: odds,
    });

    say('coin', {
      title: 'Carol calls. Another fair coin?',
      caption: 'Suppose you try it. Carol gets half the chance all to herself. Alice and Bob had to win the first toss and then survive the second. Each gets half of the strip marked Keep, just a quarter.\n\nThe first toss was fair. The second was fair. Yet Carol is twice as likely to win as either of them.',
      state: anotherCoin,
    });

    say('third', {
      title: 'One song speaks for two',
      caption: `Back at the moment Carol calls, you wish you still had all three songs. But you’ve already held a fair draw between Alice and Bob. The song on the display could just as easily have been ${names[lost]}’s.\n\nImagine three equally likely tickets, one for Carol and two for the earlier winner. Half of two thirds is one third, exactly what each earlier caller deserves.`,
      state: third,
    });

    say('draw', {
      title: 'The earlier winner gets two tickets',
      caption: `You draw one of three tickets at random. A 1 replaces the song with Carol’s. A 2 or 3 keeps the earlier winner.\n\nTonight you draw ${third.ticket}. ${names[saved(third)]}’s song is on the display.`,
      shown: { tickets: true },
    });

    say('tickets', {
      title: `But ${names[lost]} can’t win now.`,
      caption: `That’s true. ${names[lost]} lost the toss. Look just at the row marked ${held}. That’s what was still possible after ${names[held]} won. The outline marks tonight’s draw.\n\nNow look at both rows. Before the toss there were six equally likely endings. In the other row, tickets 2 and 3 work for ${names[lost]} instead. Count both rows and each caller wins twice.`,
      draw: [recorder, possibilities],
    });

    say('replay', {
      title: 'Where did Carol’s extra chance go?',
      caption: 'Suppose one fair die decides Carol’s draw under both rules, after the same first toss. Each row shows rolls 1 to 6. For a coin, Carol gets rolls 1 to 3. For three tickets, each ticket gets two rolls, so Carol gets just 1 and 2.\n\nOnly roll 3 changes hands. Bob gains one way to win and Alice gains one. Carol drops from six wins to four out of twelve.',
      draw: {
        draw: (s, drawing) => rollGrid(sameRoll(anotherCoin, s), drawing),
        describe(s) {
          const { prior, coin, tickets } = sameRoll(anotherCoin, s);
          return prior.map((name, i) => `First pick ${name}. For rolls 1 through 6, the coin gives ${coin[i]!.join(', ')}. The tickets give ${tickets[i]!.join(', ')}.`).join(' ');
        },
      },
    });

    say('fourth', {
      title: 'David calls',
      caption: 'This time you know what to do. David gets one ticket in four. Drawing 1 swaps in his song. The earlier winner gets the other three tickets because that one song represents three people.\n\nFollow Bob from the start. He had one chance in three to be on the display and keeps it three times in four. A third of three quarters is a quarter. The same goes for Alice and Carol.',
      state: fourth, draw: odds, shown: { tickets: false },
    });

    say('midnight', {
      title: 'Midnight. Play what’s on screen.',
      caption: `You play song ${saved(fourth)}. Across town, ${names[saved(fourth)]} hears the first few bars and turns up the radio.\n\nThe clock stopped the draw at four calls. Suppose the phone had rung once more. The fifth caller would get one chance in five. Bob would keep four fifths of his quarter. That’s one fifth too.`,
      draw: radio,
    });

    say('rule', {
      title: 'A fair draw at every ring',
      caption: `The space for one song is your reservoir. After Alice, call N draws a fresh number from 1 to N, all equally likely. Only a 1 replaces the song.\n\nAlice began with certainty. Each earlier caller had a 1/(N − 1) chance before this call and keeps the song with chance (N − 1)/N. Multiplied, that leaves 1/N, just what the newcomer gets.\n\n${this.answer}.`,
      draw: {
        draw: survival,
        describe: () => 'For an earlier caller, one third times three quarters gives one quarter. In general, 1/(N − 1) times (N − 1)/N gives 1/N.',
      },
    });

    // Optional evidence. Each detail can be opened directly.
    say('compare', {
      kind: 'detail', title: 'Can the same winner hide different odds?',
      caption: 'On the second night both rules pick C. But C wins two of four equally likely outcomes with the coin and two of six with the three-way draw. A winner alone cannot tell us whether the draw was fair.',
      state: third, draw: s => ({ Coin: chances(anotherCoin), Tickets: chances(s) }),
    });

    say('flips', {
      kind: 'detail', title: 'Count the coin outcomes',
      caption: 'Each row is a possible earlier pick. Each column is one side of the coin. The outline marks tonight’s outcome. C wins both cells in column 1. A and B win just one cell each.',
      state: anotherCoin, draw: [recorder, possibilities],
    });

    say('pairs', {
      kind: 'detail', title: 'What if there’s time for two songs?',
      caption: 'Two slots start with A and B. From C onwards, each call draws from 1 to the current count. A 1 or 2 replaces that slot. Anything else keeps both. After C we have three equally likely rows. D gives four columns. Counting AB and BA as the same pair, each pair occurs twice.',
      state: twoSongs, draw: [recorder, possibilities],
    });

    const coinPairs = Array.from({ length: 12 }, (_, i) => i < 6 ? 'AB' : 'CD');
    say('together', {
      kind: 'detail', title: 'Fair to callers, unfair to pairs',
      caption: 'Imagine a coin choosing AB or CD. Every caller gets half the chances, yet A and C can never play together. Out of twelve equally likely outcomes, both rules give A six. Only the reservoir divides those six equally among B, C and D.',
      draw: s => ({ 'AB or CD': pairs(coinPairs), Reservoir: pairs(s.outcomes.flat()) }),
    });
  },
});
