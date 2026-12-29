import json,sys,asyncio,urllib.parse
from playwright.async_api import async_playwright
src,out,n=sys.argv[1],sys.argv[2],3;L=json.load(open(src));res=[]
async def w(b,k):
  c=await b.new_context(locale='en-US',viewport={'width':1200,'height':1000});pg=await c.new_page()
  await c.route('**/*',lambda r:r.abort() if r.request.resource_type in('image','media','font') else r.continue_())
  await pg.goto('https://www.google.com/maps?hl=en',wait_until='domcontentloaded');await pg.wait_for_timeout(1500)
  if 'consent.google' in pg.url:
    await pg.get_by_role('button',name='Reject all').first.click(no_wait_after=True,timeout=8000);await pg.wait_for_timeout(5000)
  for x in L[k::n]:
    a=x.get('gaddr') or x['address'];q=f"car wash near {a}" + ('' if (x['city'] or '') in a else f", {x['city']}, {x['state']}")
    r={'id':x['id'],'name':x['name'],'q':q,'near':[]}
    try:
      await pg.goto('https://www.google.com/maps/search/'+urllib.parse.quote(q)+'?hl=en',timeout=30000,wait_until='domcontentloaded')
      try:await pg.wait_for_selector('div[role=article],h1.DUwDvf',timeout=12000)
      except:pass
      await pg.wait_for_timeout(1200)
      r['near']=await pg.evaluate('''()=>{const a=[...document.querySelectorAll('div[role=article]')].slice(0,8).map(e=>({n:e.getAttribute('aria-label'),t:e.innerText.replace(/\\s+/g,' ').slice(0,190),u:(e.querySelector('a')?.href.match(/!3d(-?[\\d.]+)!4d(-?[\\d.]+)/)||[]).slice(1)}));if(a.length)return a;const h=document.querySelector('h1.DUwDvf');return h?[{n:h.innerText,t:'SINGLE '+(document.querySelector('button[data-item-id="address"]')?.innerText||'')+' '+(/Permanently closed|Temporarily closed/.exec(document.body.innerText)?.[0]||'')}]:[]}''')
    except Exception as e:r['err']=str(e)[:80]
    res.append(r)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch();await asyncio.gather(*[w(b,k) for k in range(n)]);await b.close()
asyncio.run(main());json.dump(res,open(out,'w'))
print('done',len(res),'empty',sum(not r['near'] for r in res))
