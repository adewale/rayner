"""Produce shuffled readings of each explanation for a reviewer. No method labels."""
from pathlib import Path
import os,json,hashlib
root=Path(os.getenv('RESULTS','out/argument'))
(root/'packets').mkdir(exist_ok=True)
key={}
for file in sorted(Path('bench/argument/briefs').glob('*.txt')):
 for line in file.read_text().splitlines():
  slug=line.split(' |')[0]
  arms=sorted(['plain','method','rayner'],key=lambda a:hashlib.sha256(('argument-20261217-'+slug+a).encode()).digest())
  versions=[]
  for label,arm in zip('ABC',arms):
   stops=json.loads((root/'read'/arm/(slug+'.json')).read_text())['views'][0]['stops']
   if not stops: raise ValueError(slug)
   text='\n'.join(s.get('words') or ' '.join(s.get(k) or '' for k in ('title','caption','summary')) for s in stops)
   versions.append(text)
  for n in range(3):
   parts=[line]+[label+'\n'+text for label,text in zip('ABC',versions[n:]+versions[:n])]
   path=root/('packets' if not n else 'rotation'+str(n))
   path.mkdir(exist_ok=True)
   (path/(slug+'.txt')).write_text('\n\n'.join(parts))
  key[slug]=arms
(root/'key.json').write_text(json.dumps(key,indent=2))
