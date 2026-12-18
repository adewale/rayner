"""Join frozen judgements only after all reviewers have returned."""
from collections import Counter
from pathlib import Path
from html import escape as esc
from hashlib import sha256
import json, os, shutil, subprocess

here = Path(__file__).parent
out = Path(os.getenv('RESULTS', 'out/argument'))
key = json.loads((out/'key.json').read_text())
sizes = {}
for item in subprocess.check_output(['git','ls-tree','-rlz','a6bbdb905']).split(b'\0'):
    if not item: continue
    info,name=item.split(b'\t',1)
    sizes[name.decode()] = int(info.split()[-1])
names = dict(plain='Unaided',method='Model + web',rayner='Rayner',tie='Tie')
ratings = dict(S='Supported',U='Unresolved',C='Contradicted')
arms = ('plain','method','rayner')
briefs = {}
def collect(folder):
    data = {}
    for n in range(6):
        entries = json.loads((here/folder/f'{n}.json').read_text())
        items = (here/'briefs'/f'{n}.txt').read_text().splitlines()
        assert len(entries)==len(items)==10
        for line in items:
            slug, q, reader = line.split(' | ',2)
            briefs[slug] = (q.lstrip('# '),reader.split('Reader:**')[-1].strip())
        assert sorted(e['id'] for e in entries)==sorted(x.split(' | ')[0] for x in items)
        for row in entries:
            assert row['id'] not in data
            data[row['id']] = row
    return data

reviews, edits = collect('review'), collect('edits')
assert len(key)==60 and key.keys()==reviews.keys()==edits.keys()==briefs.keys()
assert set(key)=={p.parent.name for base in ['scenes/explainers','scenes/tutorial','recipes'] for p in Path(base).glob('*/scene.ts')}
(out/'plain').mkdir(exist_ok=True)
def rotation(n):
    entries = []
    for batch in 'abc':
        group = json.loads((here/'repeat'/f'{n}{batch}.json').read_text())
        assert len(group)==20
        entries.extend(group)
    assert len(entries)==60 and {e['id'] for e in entries}==key.keys()
    return {e['id']:e for e in entries}

rounds = [reviews,rotation(1),rotation(2)]
rows, cards = [], []
for slug in sorted(key):
    assert sorted(key[slug])==sorted(arms)
    r, e = reviews[slug], edits[slug]
    labels = dict(zip(key[slug],'ABC'))
    pick = dict(zip('ABC',key[slug]),tie='tie')[r['pick']]
    title, reader = map(esc,briefs[slug])
    subject = next(p for p in [Path(base)/slug for base in ['scenes/explainers','scenes/tutorial','recipes']] if (p/'scene.ts').is_file())
    def size(files): return sum(p.stat().st_size for p in files if p.is_file())
    sources = dict(plain=size([here/'plain'/f'{slug}.html']), method=size([here/'method'/f'{slug}.ts']),
                   rayner=sum(sizes.get(str(subject/f),0) for f in ('scene.ts','script.md','picture.ts')))
    shutil.copyfile(here/'plain'/f'{slug}.html', out/'plain'/f'{slug}.html')
    votes, reasons = [], []
    for n,group in enumerate(rounds):
        order = key[slug][n:]+key[slug][:n]
        vote = dict(zip('ABC',order),tie='tie')[group[slug]['pick']]
        votes.append(vote)
        legend = ' / '.join(names[a] for a in order)
        reasons.append(f"<li><small>A / B / C · {legend}</small><br><b>{names[vote]}</b> · {esc(group[slug]['reason'])}</li>")
    best, count = Counter(votes).most_common(1)[0]
    majority = best if count>=2 else 'tie'
    digest = sha256((out/'packets'/f'{slug}.txt').read_bytes()).hexdigest()
    row = dict(id=slug, reading=digest, pick=pick, votes=votes, majority=majority)
    links, checks = [], []
    for arm in arms:
        path = f'{arm}/{slug}.html'
        sample = json.loads((out/'read'/arm/f'{slug}.json').read_text())
        assert (sample['id'],sample['arm'])==(slug,arm)
        assert sha256((out/path).read_bytes()).hexdigest()==sample['sha256']
        desktop,phone=sample['views']
        assert [v['width'] for v in sample['views']]==[1280,390]
        assert [s['id'] for s in desktop['stops']]==[s['id'] for s in phone['stops']] and desktop['stops']
        letter=labels[arm]
        grade,claim=r[letter]
        errors=[f"{v['width']}px {error}" for v in sample['views'] for error in v['errors']]
        row[arm]=dict(label=letter,claim=grade,sourceBytes=sources[arm],pageBytes=sample['bytes'],stops=len(desktop['stops']),errors=errors)
        warning=' · '+esc(', '.join(errors)) if errors else ''
        links.append(f'<a href="{path}">{letter} · {names[arm]}</a>')
        checks.append(f'<li><b>{letter} · {names[arm]} · {ratings[grade]}</b>{warning}<br>{esc(claim)}</li>')
    rows.append(row)
    cards.append(f"""<article id="{slug}"><small>{slug} · Majority   {names[majority]}</small>
<h2><a href="#{slug}">{title}</a></h2><nav>{' '.join(links)}</nav>
<details><summary>Revised argument and minimum picture</summary>
<p>{esc(e['prose'])}</p><pre>{esc(e['picture'])}</pre>
<h3>What to direct</h3><p>{esc(e['direction'])}</p><h3>One revision by inspection</h3><p>{esc(e['revision'])}</p></details>
<details><summary>Judgment, evidence and a fresh case</summary><p>Reader · {reader}</p><ol>{''.join(reasons)}</ol><h3>One checked claim per page · first reading labels</h3>
<ul>{''.join(checks)}</ul><p>{esc(r['source'])}</p><h3>Transfer question and rationale</h3>
<p>{esc(r['transfer'])}</p><h3>Design implication</h3><p>{esc(r['implication'])}</p></details></article>""")

frozen = here/'results.json'
if frozen.exists():
    prior = json.loads(frozen.read_text())
    assert [(r['id'],r['reading']) for r in prior]==[(r['id'],r['reading']) for r in rows], 'readings changed, re-review before applying frozen ratings'
stats = ''
for arm in arms:
    counts = Counter(row[arm]['claim'] for row in rows)
    wins = sum(row['majority']==arm for row in rows)
    stats += f"<tr><th>{names[arm]}</th><td>{wins}</td><td>{counts['S']}</td><td>{counts['U']}</td><td>{counts['C']}</td></tr>"
    print(arm,wins,[sum(r['votes'][i]==arm for r in rows) for i in range(3)],counts,{k:sum(row[arm][k] for row in rows) for k in ['sourceBytes','pageBytes','stops']},[(row['id'],row[arm]['errors']) for row in rows if row[arm]['errors']])
print('unanimous',Counter(r['majority'] for r in rows if len(set(r['votes']))==1))
print('majority',Counter(r['majority'] for r in rows))
print('votes',Counter(vote for r in rows for vote in r['votes']))
(out/'results.json').write_text(json.dumps(rows,indent=2)+'\n')
(out/'index.html').write_text(f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>What does the player earn? · Rayner</title><style>
*{{box-sizing:border-box}} body{{margin:auto;padding:clamp(14px,4vw,60px);max-width:880px;color:#172f37;background:#fbfaf5;font:17px/1.55 system-ui;overflow-wrap:anywhere}}
h1,h2,h3{{line-height:1.12;letter-spacing:-.025em}}h1{{font-size:clamp(42px,6vw,72px)}}h2{{margin:.4em 0}}a{{color:#005a64;text-underline-offset:.16em}}
article{{padding:1.7em 0;border-top:2px solid;scroll-margin:1rem}}article:target{{border-top-color:#c1471a}}small,summary{{font-weight:700;color:#90380f}}summary{{cursor:pointer}}
details{{padding:.5em 0}}li{{margin-bottom:.8em}}nav{{display:flex;flex-wrap:wrap;gap:1em;margin:.9em 0}}
pre{{overflow:auto;padding:1em;background:#e5eeea}}table{{width:100%;table-layout:fixed;text-align:left;font-size:clamp(12px,2vw,16px)}}td,th{{border-bottom:1px solid #bbcecb;padding:.4em .1em}}
</style><main><small>RAYNER   /   60 SUBJECTS   /   180 PAGES</small><h1>What does the player earn?</h1>
<p>Start with an argument and a picture. Spend motion where a reader needs to follow a change. Try two new studies of <a href="studies/proof.html">a geometric proof</a> (<a href="studies/proof-still.html">still</a>) and <a href="studies/sunset.html">a sunset</a> (<a href="studies/sunset-still.html">still</a>).</p>
<table><tr><th>Reading</th><th>Majority</th><th>Supported</th><th>Unresolved</th><th>Contradicted</th></tr>{stats}</table>
<p>Three AI reviewers per subject chose from rotated readings. The first count requires two votes. {sum(r['majority']=='tie' for r in rows)} subjects had no majority. The first reviewer also checked one claim per page. The last three describe evidence for that claim. No human learning or animation advantage was measured. The first judgments came before the revisions. The repeats used the original readings. The new studies and the revised arguments are ungraded. <a href="studies/hanoi.html">Try the revised Tower of Hanoi</a>.</p>
<p>The original unaided pages preserve errors, including those on <a href="#cert-renewal">certificate renewal</a> and <a href="#float-sum">floating point</a>. Open the evidence before relying on them. Use Find for a subject or go to <a href="#hanoi">Hanoi</a>, <a href="#henge">Manhattanhenge</a> or <a href="#how-rayner-works">Pythagoras</a>.</p>
{''.join(cards)}</main></html>""")
