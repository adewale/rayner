import Story from './scene.ts';
import { Scene, toSvgString } from '../../../src/index.ts';
import { gzipSync } from 'node:zlib';
import { explain } from '../../../explain/index.ts';
import { unfair, split } from './pictures.ts';

// Compare just the third call, with the earlier lottery held fixed.
const Comparison = explain({
  heading: false, model: () => ({ coins: true }), draw: ({ coins }) => coins ? unfair() : split(),
  narrative(say) {
    say('coin', { title:'A second coin toss', caption:'Carol gets half. Alice and Bob split the other half.' });
    say('tickets', { title:'Three tickets', caption:'Give Carol a third. The earlier winner’s two thirds split into equal thirds for Alice and Bob.', change:{coins:false} });
  }
});

// Preserve Rayner's transitions. Hold each resting picture until the reader moves on.
async function capture(SceneType) {
  const steps = [];
  let frames = [];
  const wpm = Scene.captionWpm;
  Scene.captionWpm = Infinity;
  try {
    await new SceneType({
      async frame(s) { frames.push(toSvgString(s)); },
      async stepEnd(s,{name,meta}) {
        const end = toSvgString(s);
        if(frames.at(-1) !== end) frames.push(end);
        steps.push({id:name,title:meta.title,copy:meta.caption,frames});
        frames = [];
      }
    }).run();
    return steps;
  } finally {
    Scene.captionWpm = wpm;
  }
}

export const story = await capture(Story);
export const comparison = await capture(Comparison);

export function pack(stops) {
  const dictionary = [], indexes = new Map();
  function intern(tag) {
    if(!indexes.has(tag)) {
      indexes.set(tag,dictionary.length);
      dictionary.push(tag);
    }
    return indexes.get(tag);
  }
  const data = stops.map(({id,frames}) => [id, frames.map(svg => svg.split(/(<[^>]+>)/).filter(Boolean).map(intern))]);
  const json = JSON.stringify({dictionary,data});
  return gzipSync(json,{level:9}).toString('base64');
}
