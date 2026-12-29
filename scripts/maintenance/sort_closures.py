import json,re,sys
from math import radians,cos,hypot
pf,nf,out=sys.argv[1:4];P={x['id']:x for x in json.load(open(pf))};hide=[];hold=[]
num=lambda s:(re.match(r'\s*(\d+)',s or '') or [0,''])[1]
def street(s):
  w=[t for t in re.findall(r'[a-z0-9]+',(s or '').split(',')[0].lower()) if t not in('n','s','e','w','north','south','east','west','state','hwy','us','the') ];return w[1] if len(w)>1 else ''
for r in json.load(open(nf)):
  x=P[r['id']];ga=x.get('gaddr') or '';why=None
  ours,gs=num(x['address']),num(ga)
  zok=str(x.get('zip') or '')[:5] in ga if x.get('zip') else False
  if ours and gs and ours!=gs:why='our address differs from Google: '+x['address']+' / '+ga
  elif not(ours and ours==gs) and not zok and (x['city'] or '~').lower() not in ga.lower():why='cannot match address: '+str(x['address'])+' / '+ga
  if not r['near']:why=why or 'nearby search gave nothing'
  for n in r['near']:
    t=n['t']
    if 'Permanently closed' in t or n['n']==x.get('g'):continue
    if 'SINGLE' in t:
      if gs and gs in t:why=why or 'now '+n['n']
      continue
    d=None
    if len(n.get('u') or [])==2 and x.get('lat'):d=hypot((float(n['u'][0])-x['lat'])*111000,(float(n['u'][1])-x['lng'])*111000*cos(radians(x['lat'])))
    a=re.search(r'· *(\d+[^·]*?)(?: Open| Closed| Closes| Temporarily|$| Website| Directions| ·)',t);a=a[1] if a else ''
    same=gs and num(a)==gs and street(a)==street(ga)
    if same or (d is not None and d<=45):
      if re.search(r'tint|auto repair|detailing service|insurance',t,re.I) and 'ar wash ·' not in t:continue
      why=why or f"now {n['n']} ({'same address' if same else '%dm'%d}): {t[-90:]}"
  (hold if why else hide).append({**x,'why':why})
json.dump({'hide':hide,'hold':hold},open(out,'w'))
print('hide',len(hide),'keep',len(hold))
for x in hold:print('  KEEP',x['name'],x['city'],x['state'],'|',x['why'])
print('no coordinates:',[x['name'] for x in hide if not x.get('lat')])
