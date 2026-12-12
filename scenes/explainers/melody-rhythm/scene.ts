import { Scene } from '../../../src/index.ts';
import type { AudioClip } from '../../../explain/index.ts';
import { setting, settingsOf, stage } from '../../../explain/index.ts';
import type { DrawContext, ExplainerMeta } from '../../../explain/index.ts';
import { musicStory, NOTE_NAMES } from './model.ts';
import { scorePicture } from './picture.ts';
import type { Look } from './picture.ts';

/** What a step's score is drawn from: its clips, and how many of B's starts moved. */
interface Music { clips: AudioClip[]; movedStarts: number }
/**
 * The one tempo. A second tempo used to be a setting, but it changed no conclusion: G starts halfway
 * through beat 4 at any tempo, and only the milliseconds moved.
 */
const BPM = 96;

export default class MelodyRhythm extends Scene {
  static meta = {
    sources: [
      'https://learningmusic.ableton.com/make-beats/make-beats.html',
      'https://learningmusic.ableton.com/melodies/melodies.html',
      'https://openmusictheory.github.io/syncopation.html',
      'https://www.w3.org/TR/2021/REC-webaudio-20210617/#OscillatorNode',
    ],
    // Sentences about every note or every beat, held in both versions of B (and by the tests at two tempos).
    claims: [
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
      {
        says: 'A and B play one rhythm',
        test: 'model.test.ts: the control B starts every note on a beat',
      },
      {
        says: 'every start on a beat',
        test: 'model.test.ts: the control B starts every note on a beat',
      },
      {
        says: 'Only that version starts G late enough',
        test: 'model.test.ts: the shifted B starts none on the 1 of bar 2',
      },
    ],
  } satisfies ExplainerMeta;
  static settings = [
    setting('timing', 'Version B', [
      ['syncopated', 'Start two notes half a beat later'],
      ['straight', 'Keep the same timing as A'],
    ]),
  ];
  override async construct() {
    const v = settingsOf(this, MelodyRhythm),
      m = musicStory(v.timing, BPM),
      different = m.movedStarts > 0;
    // B's notes that start on bar 2's 1, by index: none when G holds across the bar line.
    const onTheOne = (clip: AudioClip) => clip.notes.flatMap((n, i) => (n.at === 4 ? [`${clip.id}-${i}`] : []));
    const answer = 'The shifted B sounds off the beat because its G starts halfway through beat 4 and holds across the bar line, so the 1 of bar 2 brings no new note.';
    const steps = [
      {
        id: 'listen',
        title: 'Same eight notes. Do they land on the same beats?',
        line: 'Tap eight steady beats with A. Keep tapping through B. Does a tap fall inside a note?',
        caption: `Each rectangle is a note: left to right is time, height is pitch and width is how long it sounds. Both versions play C D E G E D C C on the same instrument at ${m.bpm} BPM. ${different ? 'Play A, then B. Does one of them seem to pull against the beat somewhere? Where?' : 'Here B’s starts and lengths match A’s exactly; the shifted version of B starts two notes half a beat later.'}`,
        clips: m.clips,
        look: (): Look => ({ bare: true, footer: 'Left to right: time. Higher: a higher pitch.' }),
      },
      {
        id: 'pulse',
        title: 'Count 1 2 3 4: the 1 that opens each bar is the strong beat',
        line: 'Predict: in B, which note starts on the 1 of bar 2?',
        // B's note that starts on beat 4, the 1 of bar 2, from the model's score; none when G holds across it.
        predict: { options: ['C', 'D', 'E', 'G', 'No new note'], answer: ((n) => (n ? NOTE_NAMES[n.midi]! : 'No new note'))(m.clips[1]!.notes.find((n) => n.at === 4)) },
        caption: `Count along with the clicks: 1 2 3 4, then again. Each large 1 opens a bar and gets a different click. In A a new note starts on every click. At the start of bar 2 it is E, outlined in the picture. Which note starts there in B?`,
        clips: m.clips,
        look: (st: Music): Look => ({ pulse: true, accent: true, lit: ['a-0', ...onTheOne(st.clips[0]!)], footer: 'Large 1: the strong beat that opens each bar' }),
      },
      {
        id: 'bar',
        title: different ? 'In B, no new note starts on the 1 of bar 2' : 'E starts on the 1 in both versions; nothing crosses the bar line',
        line: different
          ? 'Red outline: G, the note still sounding when bar 2 begins.'
          : 'Red outline: G, which ends exactly as bar 2 begins.',
        predict: {
          prompt: 'If every pitch becomes C, will B start a note on the 1 of bar 2?',
          options: ['Yes', 'No'],
          answer: onTheOne(m.flat[1]!).length ? 'Yes' : 'No',
        },
        caption: different
          ? `B lengthens the first E, delaying G; shortening the E after G puts D back on beat 2. ${answer} This shift from strong beats to weaker parts is syncopation.`
          : `Here B has A’s starts and lengths. G ends at the bar line and E starts on the 1, so this control has no shifted starts. ${answer} Only that version starts G late enough to hold it across the bar line.`,
        clips: m.clips,
        look: (st: Music): Look => ({
          accent: true,
          marked: ['b-3'],
          lit: [...onTheOne(st.clips[0]!), ...onTheOne(st.clips[1]!)],
          footer: st.movedStarts > 0 ? 'G starts mid-beat 4 and holds over the 1' : 'G ends at the bar line; E starts on the 1',
        }),
      },
      {
        id: 'rhythm',
        title: different ? 'With every pitch C, B still skips the 1' : 'With every pitch C, A and B play one rhythm',
        line: 'Tap again, or trace the dots. Each version keeps its own starts and lengths.',
        caption: different
          ? 'No. Find the gap between dots at the bar line. Your fifth tap falls inside a held C in B, while A starts a fresh C there. B still skips the 1 even without a change of pitch. Red dots mark starts between beats.'
          : 'Yes. The fifth dot sits on the bar line in both rows. With all pitches C, A and B play one rhythm, every start on a beat. Switch B to “Start two notes half a beat later” and try the fifth tap again.',
        clips: m.flat,
        look: (st: Music): Look => ({
          accent: true,
          onsets: true,
          footer: st.movedStarts > 0 ? 'Every pitch C. Red dot: a start between beats' : 'Every pitch C. Blue dot: a start on a beat',
        }),
      },
    ];
    await stage(this, { style: 'nord', headingSize: 0.6 }).steps(
      steps.map(({ clips, look, ...step }) => ({
        ...step,
        state: {
          timing: m.timing,
          bpm: m.bpm,
          beatMs: m.beatMs,
          clips,
          movedStarts: m.movedStarts,
          movedDurations: m.movedDurations,
          crossing: clips[1]!.notes.filter((n) => n.at < 4 && n.at + n.duration > 4),
        },
        audio: { clips },
        // The score from the step's own clips; what it outlines and says, from them and whether B moved any start.
        draw: (st: Music, s: DrawContext) => scorePicture(s, st.clips, look(st)),
      })),
    );
  }
}
