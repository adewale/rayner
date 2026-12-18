"""Account for shared source and the rest of the tree separately from author files."""
from collections import Counter
from pathlib import Path
import subprocess

def category(p):
    parts = p.parts
    top = parts[0]
    if top in ('scenes','recipes'):
        if p.name in ('picture.ts','scene.ts','script.md'):
            return 'Author files · scene, picture, script'
        if p.name=='model.ts': return 'Topic models'
        if p.name.endswith('.test.ts') or p.name=='fidelity.ts' or 'oracle' in parts or 'fixtures' in parts:
            return 'Topic evidence · tests, fidelity, oracle, fixtures'
        return 'Other subject files · data, helpers, answers, reviews, catalog'
    if top in ('src','app','explain','tools','vendor','extras','integrations','test'):
        return top
    return 'Everything else · documentation, earlier benchmarks, config, etc.'

tally, files = Counter(), Counter()
for item in subprocess.check_output(['git','ls-tree','-rlz','a6bbdb905']).split(b'\0'):
    if not item: continue
    info,name=item.split(b'\t',1)
    group=category(Path(name.decode()))
    tally[group]+=int(info.split()[-1])
    files[group]+=1
for name,size in sorted(tally.items()): print(f'{name} | {files[name]} | {size:,}')
print('Full tracked tree',sum(tally.values()))
for d in ['plain','method','briefs','edits','review','repeat','performance','.']:
    paths=[p for p in (Path(__file__).parent/d).iterdir() if p.is_file()]
    print(d,len(paths),sum(p.stat().st_size for p in paths))
