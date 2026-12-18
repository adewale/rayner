import { Scene, Text, Transform } from 'rayner';
import {stage} from 'rayner/testing';
export default class Example extends Scene {
  static meta = {id: 'lettering-matching', title: 'Clusters', lettering: {scripts: ['Deva', 'Arab']}};
  override async construct() {
    const s = stage(this, {heading: false});
    await this.step('grow', {title: 'Grow', caption: 'नम gains स्ते: the clusters it had stay put.'});
    const a = new Text('नम', {color: s.look.ink, fontSize: 0.9});
    await s.present({ add: a });
    await this.play(new Transform(a, new Text('नमस्ते', {color: s.look.ink, fontSize: 0.9}), { match: 'text' }));
    await this.step('conjunct', {title: 'Conjunct', caption: 'क becomes the conjunct क्ष, so it fades.'});
    await s.clear();
    const b = new Text('क', {color: s.look.ink, fontSize: 0.9});
    await s.present({ add: b });
    await this.play(new Transform(b, new Text('क्ष', {color: s.look.ink, fontSize: 0.9}), { match: 'text' }));
    await this.step('joining', {title: 'Joining', caption: 'سلم gains an alef: its letters change shape and keep their places.'});
    await s.clear();
    const c = new Text('سلم', {color: s.look.ink, fontSize: 0.9});
    await s.present({ add: c });
    await this.play(new Transform(c, new Text('سلام', {color: s.look.ink, fontSize: 0.9}), { match: 'text' }));
  }
}
