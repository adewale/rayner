import { Scene } from '../../../src/index.ts';
import { setting, settingsOf, stage } from '../../../explain/index.ts';
import type { ExplainerMeta } from '../../../explain/index.ts';
import { BAR, boundaryClips, crossesBar, musicStory, NOTE_NAMES, onTheOne } from './model.ts';
import { scorePicture } from './picture.ts';
import { checkedBy } from '../lib/claims.ts';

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
      { says: 'Only the lower E starts', shown: true as const },
      { says: 'Only A holds across the 1', shown: true as const },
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
  } satisfies ExplainerMeta;
  static settings = [
    setting('timing', 'Version B', [
      ['syncopated', 'Start two notes half a beat later'],
      ['straight', 'Keep the same timing as A'],
    ]),
  ];
  override async construct() {
    const { timing } = settingsOf(this, MelodyRhythm);
    const { clips, flat, bpm, beatMs, movedStarts, movedDurations, crossing } = musicStory(timing, BPM);
    const score = { timing, bpm, beatMs, clips, movedStarts, movedDurations, crossing };
    const melody = { state: score, audio: { clips } };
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
    const s = stage(this, { style: 'nord', headingSize: 0.6 });
    const edit = boundaryClips(bpm);
    await s.steps([
      {
        id: 'listen',
        title: 'Same eight notes. Do they land on the same beats?',
        line: 'Tap eight steady beats with A. Keep tapping through B. Does a tap fall inside a note?',
        caption: `Each rectangle is a note. Its left edge marks when the note starts, its width tells you how long to hold it, and higher notes sit higher on the page. Both versions play C D E G E D C C on the same instrument at ${bpm} BPM. ${holds ? 'Play A, then B. Does one of them seem to pull against the beat somewhere? Where?' : 'Listen for the fifth tap. Now try the other timing for B. What changes under your finger?'}`,
        ...melody,
        draw: (st, s) => scorePicture(s, st.clips, { bare: true, footer: 'Left to right: time. Higher: a higher pitch.' }),
      },
      {
        id: 'pulse',
        title: 'Count 1 2 3 4: the 1 that opens each bar is the strong beat',
        line: 'Predict: in B, which note starts on the 1 of bar 2?',
        predict: { options: [...Object.values(NOTE_NAMES), 'No new note'], answer: start ? NOTE_NAMES[start.midi]! : 'No new note' },
        caption: `Count along with the clicks: 1 2 3 4, then again. Each large 1 opens a bar and gets a different click. In A a new note starts on every click. At the start of bar 2 it is E, outlined in the picture. Which note starts there in B?`,
        ...melody,
        draw: (st, s) => scorePicture(s, st.clips, { pulse: true, accent: true,
          lit: (note, clip) => clip.id === 'a' && (note.at === 0 || onTheOne(note)),
          footer: 'Large 1: the strong beat that opens each bar' }),
      },
      {
        id: 'bar',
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
          ? `Count “4 and 1”. The first E lasts an extra half beat, so G starts on “and”. ${answer} This is syncopation. The next E gives back that half beat, bringing D back onto beat 2.`
          : `Here B has A’s starts and lengths. G ends at the bar line and E starts on the 1, so this control has no shifted starts. ${answer} Only that version starts G late enough to hold it across the bar line.`,
        ...melody,
        describe,
        draw: (st, s) => scorePicture(s, st.clips, {
          accent: true,
          marked: (note, clip) => clip.id === 'b' && note.at < BAR && note.at + note.duration >= BAR,
          lit: onTheOne,
          footer: st.crossing.length ? 'G starts mid-beat 4 and holds over the 1' : 'G ends at the bar line; E starts on the 1',
        }),
      },
      {
        id: 'rhythm',
        predict: {
          prompt: 'Take the shifted tune. Keep G late but shorten it to half a beat and start E immediately. Where does E start?',
          options: ['Before the bar line', 'On the bar line', 'After the bar line'],
          answer: edit[1]!.notes[4]!.at === BAR ? 'On the bar line' : edit[1]!.notes[4]!.at < BAR ? 'Before the bar line' : 'After the bar line',
        },
        title: holds ? 'With every pitch C, B still skips the 1' : 'With every pitch C, A and B play one rhythm',
        line: 'Tap again, or trace the dots. Each version keeps its own starts and lengths.',
        caption: holds
          ? 'No. Find the gap between dots at the bar line. Your fifth tap falls inside a held C in B, while A starts a fresh C there. B still skips the 1 even without a change of pitch. Red dots mark starts between beats. Switch B back to A’s timing and try the fifth tap again.'
          : 'Yes. The fifth dot sits on the bar line in both rows. With all pitches C, A and B play one rhythm, every start on a beat. Switch B to “Start two notes half a beat later” and try the fifth tap again.',
        state: { ...score, clips: flat, crossing: flat[1]!.notes.filter(crossesBar) },
        audio: { clips: flat },
        describe,
        draw: (st, s) => scorePicture(s, st.clips, {
          accent: true,
          onsets: true,
          footer: st.crossing.length ? 'Every pitch C. Red dot: a start between beats' : 'Every pitch C. Blue dot: a start on a beat',
        }),
      },
      {
        id: 'edit',
        title: 'One edit brings E back onto the beat',
        line: 'New comparison. A holds G across the line. B cuts it short.',
        caption: 'Tap “4 and 1” against the vertical beat lines. The two G dots line up on “and”. Only the lower E starts on “1”. Play each version and follow D next. The lower E borrows half a beat from G, so both Ds still arrive together. A late start and a hold across a strong beat can happen separately.',
        state: { clips: edit, bpm },
        audio: { clips: edit },
        describe,
        draw: (st, s) => scorePicture(s, st.clips, {
          accent: true, onsets: true, marked: note => note.midi === 67, lit: onTheOne,
          footer: 'Both Gs start late. Only A holds across the 1.',
        }),
      },
    ]);
  }
}
