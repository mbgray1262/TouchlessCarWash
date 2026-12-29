"""Read public Google Maps pages, signed out, at no cost. Used by the six-monthly jobs.

  python3 read_maps.py IN.json OUT.jsonl [tabs]

IN.json is [{"id":..., "pid": google_place_id}] or [{"id":..., "q": "text search", "lat":, "lng":}].
Writes one line per item and skips ids already in OUT, so a stopped run can resume.

A visible browser window is deliberate: a hidden one gets a cut-down page with only
today's hours and no review count. Works with or without the VPN.
"""
import asyncio, json, os, sys, urllib.parse
from playwright.async_api import async_playwright

SRC, OUT = sys.argv[1], sys.argv[2]
TABS = min(int(sys.argv[3]) if len(sys.argv) > 3 else 4, 5)
MAX_MISSES = 15  # consecutive unreadable pages = Google or the connection is refusing us

JS = r'''()=>{const q=s=>document.querySelector(s),t=s=>q(s)?.innerText?.trim()||null;
const body=document.body.innerText,top=(t('div.F7nice')||'').replace(/\s+/g,' ');
const days=[...document.querySelectorAll('table tr')].map(r=>r.innerText.replace(/[\s\u202f\u00a0\ue000-\uf8ff]+/g,' ').trim())
  .filter(s=>/^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day/.test(s));
return{g:t('h1.DUwDvf'),cat:t('button.DkEaL'),addr:(t('button[data-item-id="address"]')||'').replace(/[\ue000-\uf8ff\n]/g,'').trim()||null,
phone:(q('button[data-item-id^="phone"]')?.getAttribute('data-item-id')||'').replace(/^phone:tel:/,'')||null,
web:q('a[data-item-id="authority"]')?.href||null,days,
rating:parseFloat((top.match(/^([\d.]+)/)||[])[1])||null,count:parseInt(((top.match(/\(([\d,]+)\)/)||[])[1]||'').replace(/,/g,''))||null,
closed:(/Permanently closed|Temporarily closed/.exec(body.slice(0,6000))||[])[0]||null,
topics:[...document.querySelectorAll('[role=radio]')].map(e=>e.getAttribute('aria-label')).filter(a=>/mentioned in/.test(a||'')),
list:[...document.querySelectorAll('div[role=article]')].slice(0,6).map(e=>({n:e.getAttribute('aria-label'),t:e.innerText.replace(/\s+/g,' ').slice(0,200),u:e.querySelector('a')?.href||null})),
url:location.href}}'''

async def main():
    items = json.load(open(SRC))
    done = set()
    if os.path.exists(OUT):
        done = {r['id'] for r in map(json.loads, open(OUT)) if r.get('g') or r.get('list')}
    todo = [x for x in items if x['id'] not in done and (x.get('pid') or x.get('q'))]
    state = {'miss': 0, 'n': 0, 'stop': False}
    print(f'{len(todo)} to read, {len(done)} already read', flush=True)
    if not todo: return
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=False, args=['--lang=en-US', '--window-size=1100,800'])
        c = await b.new_context(locale='en-US', viewport={'width': 1100, 'height': 800})
        await c.route('**/*', lambda r: r.abort() if r.request.resource_type in ('image', 'media', 'font') else r.continue_())
        first = await c.new_page()
        for attempt in range(6):  # a VPN connection can stall for a minute
            try: await first.goto('https://www.google.com/maps?hl=en', wait_until='domcontentloaded'); break
            except Exception:
                if attempt == 5: print('STOP: cannot reach Google. Check the internet connection or VPN.', flush=True); sys.exit(2)
                await asyncio.sleep(5)
        await first.wait_for_timeout(1500)
        if 'consent.google' in first.url:  # Europe: decline optional cookies
            await first.get_by_role('button', name='Reject all').first.click(no_wait_after=True, timeout=8000)
            await first.wait_for_timeout(4000)
        out = open(OUT, 'a')

        async def worker(pg):
            while todo and not state['stop']:
                x = todo.pop(0); r = {'id': x['id']}
                url = (f"https://www.google.com/maps/place/?q=place_id:{x['pid']}&hl=en" if x.get('pid')
                       else 'https://www.google.com/maps/search/' + urllib.parse.quote(x['q'])
                       + (f"/@{x['lat']},{x['lng']},16z" if x.get('lat') else '') + '?hl=en')
                for wait in (1100, 2600):  # second, slower try if the page came back thin
                    try:
                        await pg.goto(url, wait_until='domcontentloaded', timeout=30000)
                        await pg.wait_for_selector('h1.DUwDvf, div[role=article]', timeout=10000)
                    except Exception: pass
                    await pg.wait_for_timeout(wait)
                    if x.get('q') and '!1s0x' not in pg.url and await pg.locator('h1.DUwDvf').count():
                        try: await pg.wait_for_url(lambda u: '!1s0x' in u, timeout=6000, wait_until='commit')  # the address bar fills in late
                        except Exception: pass
                    try: r.update(await pg.evaluate(JS)); r.pop('err', None)
                    except Exception as e: r['err'] = str(e)[:80]
                    if '/sorry/' in pg.url: state['stop'] = True; print('STOP: Google asked us to slow down', flush=True); return
                    if r.get('list') or (r.get('g') and (r.get('count') or r.get('closed'))): break
                out.write(json.dumps(r) + '\n'); out.flush()
                state['n'] += 1; state['miss'] = 0 if r.get('g') or r.get('list') else state['miss'] + 1
                if state['n'] % 100 == 0: print(f"{state['n']} read, {len(todo)} left", flush=True)
                if state['miss'] >= MAX_MISSES: state['stop'] = True; print('STOP: too many unreadable pages', flush=True)
        pages = [first] + [await c.new_page() for _ in range(TABS - 1)]
        await asyncio.gather(*[worker(pg) for pg in pages])
        await b.close()
    print(f"finished {state['n']}", flush=True)
    sys.exit(2 if state['stop'] else 0)

asyncio.run(main())
