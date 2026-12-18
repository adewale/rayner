// Evidence: model.test.ts checks fixtures/segments.json against Unicode 17 Intl.Segmenter and TextEncoder. Cut examples use cutStory.
import { page } from '../page.ts';
import { word, WORDS, apart, lengths, cutStory } from '../../../scenes/explainers/string-length/model.ts';
const source = word('namaste').text, data = apart(source);
const rows = data.read.map((g,i)=>{
  const points=data.parts.filter(p=>p.cluster===i);
  return `<tr><th lang="hi" style="font-size:1.6em">${g}</th><td>${points.map(p=>p.hex).join(' ')}</td><td>${lengths(g).bytes}</td></tr>`;
});
const safe=cutStory(source,2,'characters').text;
export default page("Why does one word have three lengths?", `
<p>In Hindi, <span lang="hi">${source}</span> (namaste) takes <b>${data.bytes} UTF-8 bytes</b>. A program can count ${data.points} Unicode code points in it, and a reader can see ${data.characters} groups. Here’s how those counts fit together.</p>
<figure><table><tr><th>Group</th><th>Code points</th><th>Bytes</th></tr>${rows.join('')}</table><figcaption>Read down the left to reconstruct the word. Each number beginning U+ identifies a Unicode code point. UTF-8 uses three bytes for each one in this example.</figcaption></figure>
<p>In the last row, a linking mark joins two consonants, and a vowel sign completes the group. Four code points stay together as one <b>grapheme cluster</b>, a useful approximation to a character a reader perceives.</p>
<h2>What fits in ten bytes?</h2>
<p>Byte 10 cuts through a code point. Even dropping the incomplete code point leaves <span lang="hi">${cutStory(source,10,'bytes').text}</span>, only partway through the last cluster. Stopping at four code points leaves <span lang="hi">${cutStory(source,4,'points').text}</span>, ending on the linking mark.</p>
<aside>Keep <span lang="hi">${safe}</span>. It takes ${lengths(safe).bytes} bytes. There are four left, and the next whole group needs twelve. For a byte budget, add one cluster at a time and count its encoded bytes before accepting it.</aside>
<table><tr><th>Text</th><th>Bytes</th><th>Points</th><th>Groups</th></tr>
${WORDS.filter(w=>w.id!=='namaste').map(w=>{const n=lengths(w.text);return `<tr><th><bdi>${w.text}</bdi>${w.says==='café'?`<br><small>${w.label}</small>`:''}</th><td>${n.bytes}</td><td>${n.points}</td><td>${n.characters}</td></tr>`}).join('')}</table>
<p>“hello” hides a counting bug. Both spellings of café look alike, but only the single-code-point é version fits in five bytes.</p>
<small>These examples use Unicode 17 segmentation. Older versions before 15.1 split the last Hindi cluster. For general text use a grapheme segmenter, such as JavaScript’s Intl.Segmenter. JavaScript string.length counts UTF-16 code units.</small>
`, 'en');
