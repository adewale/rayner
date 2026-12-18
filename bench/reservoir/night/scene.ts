import { explain } from '../../../explain/index.ts';
import { studio, display, coin, anotherFlip, unfair, split, bothTosses, previousWinner, tickets, crowd, closing, anotherCall, equalShares } from './pictures.ts';

export default explain({
  meta: { title: 'The last song of the night' },
  heading: false,
  model: () => ({ calls: 0 }),
  draw: studio,

  narrative(say) {
    say('night', {
      title: 'The last song of the night',
      caption: 'You host a late-night radio show. At midnight you play one last song. Your listeners phone in their requests, one apiece. You’ve promised them that everyone has the same chance of choosing that song.',
    });

    say('one-space', {
      title: 'There’s just one problem',
      caption: 'Normally, you’d write down all the requests, put them into a hat and draw one at midnight. Tonight the studio has just a call counter and a little display with room for one song. Once you’ve discarded a request, it’s gone forever.\n\nSome nights you get ten calls. Other nights you get ten thousand. Can you still be fair?',
      draw: display,
    });

    say('alice', {
      title: 'Alice calls',
      caption: 'She’d like to hear Blue Moon. You put it on the display. If nobody else calls, Alice wins.',
      change: { calls: 1 },
    });

    say('bob', {
      title: 'Then Bob calls',
      caption: 'He asks for Stardust. Two requests. One space. Fortunately, you have a coin.\n\nHeads, you keep Alice’s song. Tails, you replace it with Bob’s. Either way, each listener has had an equal chance.',
      change: { calls: 2 }, draw: coin,
    });

    say('gone', {
      title: 'Heads.',
      caption: 'Blue Moon stays on the display.\n\nBob’s song is gone.',
      draw: display,
    });

    say('carol', {
      title: 'Carol calls',
      caption: 'You reach for the coin again.\n\nBut wait. If you flip it, Carol will have a fifty-fifty chance of winning. Alice and Bob each had a fifty-fifty chance of surviving the first toss, and whoever survived has to survive another.',
      change: { calls: 3 }, draw: anotherFlip,
    });

    say('unfair', {
      title: 'A fair coin. An unfair result.',
      draw: unfair,
      caption: 'Carol gets half the chance all to herself. Alice and Bob have to split the other half. That gives them a quarter each. Carol is twice as likely to win as either of the others.',
    });

    say('bob-again', {
      title: 'What became of Bob?',
      caption: 'You wish you’d kept Bob’s request. If you still had all three, you could simply draw one at random.\n\nBut think about what’s on your display. It’s Alice’s song. It could just as easily have been Bob’s.',
      draw: display,
    });

    say('winner', {
      title: 'One song speaks for two',
      caption: 'You’ve already conducted a fair lottery between Alice and Bob. You don’t need to conduct it again.\n\nAll you need to decide is whether Carol should win, or whether the winner of that earlier lottery should win.',
      draw: previousWinner,
    });

    say('three', {
      title: 'Give the earlier winner two tickets',
      caption: 'Carol deserves one chance in three. Between them, Alice and Bob deserve the other two. Imagine three tickets, all equally likely to be drawn.\n\nOn 1, choose Carol. On 2 or 3, keep the previous winner.',
      draw: tickets,
    });

    say('thirds', {
      title: 'Half of two thirds',
      caption: 'Alice had half a chance of winning the earlier lottery. Its winner now has two chances in three of surviving. Half of two thirds is one third.\n\nBob had exactly the same chance before the first toss. And Carol gets one third directly.',
      draw: split,
    });

    say('fair', {
      title: 'But Bob can’t win now.',
      caption: 'That’s true. He lost the toss. Fairness means that before you tossed the coin, Bob had as good a chance as anyone else.\n\nIf the coin had landed tails, those two tickets would be working for him instead of Alice.',
      draw: bothTosses,
    });

    say('david', {
      title: 'The phone rings again',
      caption: 'It’s David. This time you know what to do.\n\nThere are four listeners. David deserves one chance in four. The previous winner deserves the other three because that winner represents three listeners.',
      change: { calls: 4 }, draw: crowd,
    });

    say('five', {
      title: 'Then a fifth listener calls',
      caption: 'Eve gets one chance in five. What happens to David? He had one chance in four. His song has to survive this draw, too.\n\nOne quarter of four fifths is one fifth. David’s chance has changed to match Eve’s.',
      change: { calls: 5 },
    });

    say('six', {
      title: 'A sixth?',
      caption: 'Then Frank calls. One in six for Frank. One in six for David, Eve and everyone else, too.\n\nEach time the phone rings, draw a fresh number from one up to the call count, all numbers equally likely. Replace the song only if you draw one.',
      change: { calls: 6 },
    });

    say('thousand', {
      title: 'The thousandth caller',
      caption: 'The phone keeps ringing. When the counter reaches 1,000, you give that caller one chance in a thousand.\n\nThe other 999 chances go to the song on the display. That one song represents 999 people, equally. So each of them gets one chance in a thousand, too.',
      change: { calls: 1000 },
    });

    say('midnight', {
      title: 'Midnight',
      caption: 'The clock strikes twelve. You read the title on the display into the microphone. “Night Train.”\n\nAcross town, the seventeenth caller of the evening turns up the radio. That’s her song.\n\nNine hundred and eighty-three people have called since. She had exactly the same chance as the person who called seconds before midnight.',
      draw: display,
    });

    say('play', {
      title: 'You play the song.',
      caption: 'Imagine replaying the evening with fresh draws. When she called, her chance was 1 in 17. One call later it was 1 in 18. By midnight it was 1 in 1,000.\n\nAnd Alice, who called first? At those same moments, her chances were exactly the same.',
      draw: closing,
    });

    say('one-more', {
      title: 'Why it works at every call',
      caption: 'Take any call after Alice’s. Let N be the number on the counter. The new caller gets one of N tickets. The song already on the display gets the other N − 1.\n\nBefore this call, each of the N − 1 earlier callers had an equal chance of being on the display. So they share those N − 1 tickets equally. That works out to one ticket each.',
      draw: anotherCall,
    });

    say('reservoir', {
      title: 'A fair draw at every ring',
      caption: 'It began with Alice, certain to win when she was the only caller. Each new call preserves that equality. This is reservoir sampling, with room for just one song.\n\nAfter N calls, every caller has a 1/N chance of being picked, whatever N is.',
      draw: equalShares,
    });
  },
});
