#!/usr/bin/env python3
"""Turn raw.json from extract-learning.cjs into the sanitised static files in apps/web/public/learn.

Usage: python3 tools/build-learning.py <raw.json>
Only a fixed list of tags is allowed; event attributes, in-app links and scripts are removed,
and SVG ids are made unique so several figures can share one page.
"""
import itertools, json, re, sys, pathlib

raw = json.load(open(sys.argv[1]))
OUT = pathlib.Path(__file__).resolve().parent.parent / 'apps/web/public/learn'
(OUT / 'm').mkdir(parents=True, exist_ok=True)
ALLOWED = {t.lower() for t in 'a b br circle defs div ellipse g h2 h3 h4 i li line marker p path polygon polyline rect small span svg table tbody td text th thead tr ul clipPath em strong ol sup sub tspan title use linearGradient stop radialGradient'.split()}
cnt = itertools.count()

def clean(h: str) -> str:
    bad = {t.lower() for t in re.findall(r'<\s*([a-zA-Z][a-zA-Z0-9]*)', h)} - ALLOWED
    assert not bad, f'unexpected tags: {bad}'
    h = re.sub(r'\s+on[a-z]+\s*=\s*("[^"]*"|\'[^\']*\')', '', h, flags=re.I)
    h = re.sub(r'\s(data-go|data-ic|tabindex|role="button")(="[^"]*")?', '', h)
    h = re.sub(r'href="(?!https?://)[^"]*"', '', h)
    h = re.sub(r'(<a\b[^>]*href="https?://[^"]*")', r'\1 target="_blank" rel="noopener noreferrer"', h)
    for i in set(re.findall(r'\sid="([^"]+)"', h)):
        n = f'l{next(cnt)}'
        h = h.replace(f'id="{i}"', f'id="{n}"').replace(f'url(#{i})', f'url(#{n})').replace(f'href="#{i}"', f'href="#{n}"')
    return re.sub(r'\n\s+', '\n', h)

for k in ['criteria', 'concepts', 'map']:
    (OUT / f'{k}.html').write_text(clean(raw[k]))
idx = []
keys = ['name', 'kind', 'canal', 'mod', 'sided', 'for']
for k, m in raw['maneuvers'].items():
    steps = {s: [{**st, 'svg': clean(st['svg'])} for st in v] for s, v in m['steps'].items()}
    (OUT / 'm' / f'{k}.json').write_text(json.dumps({**{x: m[x] for x in keys + ['notes']}, 'steps': steps}, separators=(',', ':')))
    idx.append({'key': k, **{x: m[x] for x in keys}})
(OUT / 'maneuvers.json').write_text(json.dumps(idx, separators=(',', ':')))
print(f'wrote {len(idx)} maneuvers and 3 pages to {OUT}')
