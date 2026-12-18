import { setting, explain } from '../../../explain/index.ts';
import { BAR, boundaryClips, crossesBar, musicStory, NOTE_NAMES, onTheOne } from './model.ts';
import { scorePicture } from './picture.ts';
import { checkedBy } from '../lib/claims.ts';

/**
 * The one tempo. A second tempo used to be a setting, but it changed no conclusion: G starts halfway
 * through beat 4 at any tempo, and only the milliseconds moved.
 */
const BPM = 96;

export default explain({
  meta: {
    sources: [
      'https://learningmusic.ableton.com/make-beats/make-beats.html',
      'https://learningmusic.ableton.com/melodies/melodies.html',
      'https://openmusictheory.github.io/syncopation.html',
      'https://www.w3.org/TR/2021/REC-webaudio-20210617/#OscillatorNode',
    ],
    // Sentences about every note or every beat, held in both versions of B (and by the tests at two tempos).
    claims: [
      { says: 'Only the upper E starts', shown: true as const },
      { says: 'Only B holds across the 1', shown: true as const },
      {
        says: 'a new note starts on every click',
        test: 'model.test.ts: A starts a note on every beat',
      },
      {
        says: 'B still skips the 1',
        test: 'model.test.ts: the shifted B starts none on the 1 of bar 2',
      },
      {
        says: 'keeps its own starts and lengths',
        test: 'scene.test.ts: the music comparison preserves pitches and total beats',
      },
      ...checkedBy(
        'model.test.ts: the control B starts every note on a beat',
        'A and B play one rhythm',
        'every start on a beat',
      ),
      {
        says: 'Only that version starts G late enough',
        test: 'model.test.ts: the shifted B starts none on the 1 of bar 2',
      },
    ],
  },
  settings: [
    setting('timing', 'Version B', [
      ['syncopated', 'Start two notes half a beat later'],
      ['straight', 'Keep the same timing as A'],
    ]),
  ],
  style: 'nord', headingSize: 0.6,
  narrative(say, options) {
    const { timing } = options;
    const { clips, flat, bpm, beatMs, movedStarts, movedDurations, crossing } = musicStory(timing, BPM);
    const score = { timing, bpm, beatMs, clips, movedStarts, movedDurations, crossing };
    const melody = { example: score, audio: { clips } };
    const start = clips[1]!.notes.find(onTheOne);
    const holds = !start;
    // This lesson compares a held G with an unchanged control, not arbitrary shifts.
    if (holds ? crossing.length !== 1 || NOTE_NAMES[crossing[0]!.midi] !== 'G' || crossing[0]!.at !== BAR - 0.5
              : movedStarts !== 0 || movedDurations !== 0 || NOTE_NAMES[start.midi] !== 'E') {
      throw new Error('Melody Rhythm needs G held across the bar or A’s unchanged timing. Check B’s durations.');
    }
    const describe = (st: Pick<typeof score, 'clips'>) => st.clips.map(clip => {
      const beats = clip.notes.map(n => `${NOTE_NAMES[n.midi]} on ${n.at + 1}`);
      return `${clip.id.toUpperCase()}, counting eight beats: ${beats.join(', ')}.`;
    }).join(' ');
    const answer = 'The shifted B sounds off the beat because its G starts halfway through beat 4 and holds across the bar line, so the 1 of bar 2 brings no new note.';

    const edit = boundaryClips(bpm);
    say('listen', {
      title: 'Can you tap the tune with both hands?',
      line: 'Tap eight steady beats with A. Keep tapping through B. Does a tap fall inside a note?',
      caption: `Try two versions, A and B, of C D E G E D C C at ${bpm} beats per minute. Keep a steady pulse with your left hand. Tap with your right only when a note begins. You can do this in silence too, tracing each note from its left edge and holding it for the width of the rectangle.\n\nPay special attention to the fifth tap of your left hand.`,
      ...melody,
      draw: (st, s) => scorePicture(s, st.clips, { bare: true, footer: 'Left to right: time. Higher: a higher pitch.' }),
    });
    say('pulse', {
      title: 'The fifth tap is another ONE',
      line: 'Predict: in B, which note starts on the 1 of bar 2?',
      predict: { options: [...Object.values(NOTE_NAMES), 'No new note'], answer: start ? NOTE_NAMES[start.midi]! : 'No new note' },
      caption: `Count “ONE two three four, ONE two three four”. Each group of four is a bar. The stronger click on ONE tells you where a new bar begins. In A a new note starts on every click. You play G on four and E on the next ONE. Your hands come down together.`,
      ...melody,
      draw: (st, s) => scorePicture(s, st.clips, { pulse: true, accent: true,
        lit: (note, clip) => clip.id === 'a' && (note.at === 0 || onTheOne(note)),
        footer: 'Large 1: the strong beat that opens each bar' }),
    });
    say('bar', {
      title: holds ? 'In B, no new note starts on the 1 of bar 2' : 'E starts on the 1 in both versions; nothing crosses the bar line',
      line: holds
        ? 'Red outline: G, the note still sounding when bar 2 begins.'
        : 'Red outline: G, which ends exactly as bar 2 begins.',
      predict: {
        prompt: 'If every pitch becomes C, will B start a note on the 1 of bar 2?',
        options: ['Yes', 'No'],
        answer: flat[1]!.notes.some(onTheOne) ? 'Yes' : 'No',
      },
      caption: holds
        ? `In B, let the first E last an extra half beat. Count “four and ONE”. ${answer} Your left hand taps alone on ONE while G is still sounding. Giving that weaker “and” the emphasis you expected on ONE is one kind of syncopation.`
        : `In this version B copies A exactly. G ends as the new bar begins and both hands tap for E. Try imagining a change. ${answer} Only that version starts G late enough to carry a full beat of G into the next bar.`,
      ...melody,
      describe,
      draw: (st, s) => scorePicture(s, st.clips, {
        accent: true,
        marked: (note, clip) => clip.id === 'b' && note.at < BAR && note.at + note.duration >= BAR,
        lit: onTheOne,
        footer: st.crossing.length ? 'G starts mid-beat 4 and holds over the 1' : 'G ends at the bar line; E starts on the 1',
      }),
    });
    say('rhythm', {
      predict: {
        prompt: 'Take the shifted tune. Keep G late but shorten it to half a beat and start E immediately. Where does E start?',
        options: ['Before the bar line', 'On the bar line', 'After the bar line'],
        answer: edit[0]!.notes[4]!.at === BAR ? 'On the bar line' : edit[0]!.notes[4]!.at < BAR ? 'Before the bar line' : 'After the bar line',
      },
      title: holds ? 'With every pitch C, B still skips the 1' : 'With every pitch C, A and B play one rhythm',
      line: 'Tap again, or trace the dots. Each version keeps its own starts and lengths.',
      caption: holds
        ? 'Play the whole tune on one piano key. You can no longer hear the jump from E up to G, but your hands still part company. In B your right hand taps on “and”, your left on ONE. A C is already sounding when the bar begins. The timing alone carries the syncopation.'
        : 'Play the whole tune on one piano key. A and B still agree, every start on a beat. Now put the pitches back and try delaying G in both versions. Does a late start force the next note to be late too?',
      example: { ...score, clips: flat, crossing: flat[1]!.notes.filter(crossesBar) },
      audio: { clips: flat },
      describe,
      draw: (st, s) => scorePicture(s, st.clips, {
        accent: true,
        onsets: true,
        footer: st.crossing.length ? 'Every pitch C. Red dot: a start between beats' : 'Every pitch C. Blue dot: a start on a beat',
      }),
    });
    say('edit', {
      title: 'One edit brings E back onto the beat',
      line: 'A cuts G short. B holds G across the line.',
      caption: `Start both Gs on the “and” after four. In A cut G to half a beat and give the spare half to E. Only the upper E starts on ONE. Only B holds across the 1. Both Ds arrive together.\n\nEnd G on ONE but delay E. Your left hand still taps alone, this time in silence. Listen separately for the pulse, the start of a note and how long it lasts.`,
      example: { clips: edit, bpm },
      audio: { clips: edit },
      describe,
      draw: (st, s) => scorePicture(s, st.clips, {
        accent: true, onsets: true, marked: note => note.midi === 67, lit: onTheOne,
        footer: 'Both Gs start late. Only B holds across the 1.',
      }),
    });
  },
});
