"""Shared result UI, mobile accessibility and actual local-game integration."""
import functools, http.server, threading, json, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'frontend')))
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
out=Path('/tmp/arcade-results-qa');out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path=os.environ.get('MAFIA_CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
 context=b.new_context(viewport={'width':1280,'height':900})
 context.route('**/rooms*',lambda r:r.fulfill(json={'rooms':[]}))
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 pages=['block-game','block-online','puyo-game','dodge-game','code-game','water-game','penguin-game','dalmuti-game','gomoku-game','yut-game','roach-game','mafia-game','maze-online']
 for game in pages:
  page.goto(base+'/'+game+'.html',wait_until='domcontentloaded');page.wait_for_function('!!window.MongleResult');print('Loaded',game,flush=True)
  assert not errors,(game,errors)
 print('PASS: all 13 game pages load; results close, reopen and deduplicate')
 page.goto(base+'/gomoku-game.html')
 page.evaluate("MongleResult.show({key:'test',outcome:'win',detail:'친구 승리 · 내 기록 123점'})")
 expect(page.locator('#mongle-result')).to_be_visible();expect(page.locator('.mr-title')).to_have_text('승리!')
 page.locator('.mr-close').click();expect(page.locator('#mongle-result')).not_to_be_visible()
 page.evaluate("MongleResult.show({key:'test',outcome:'win'})")
 expect(page.locator('#mongle-result')).not_to_be_visible()
 page.locator('.mr-reopen').click();expect(page.locator('#mongle-result')).to_be_visible()
 page.keyboard.press('Escape');expect(page.locator('#mongle-result')).not_to_be_visible()
 page.evaluate('MongleResult.reset()');expect(page.locator('.mr-reopen')).not_to_be_visible()
 page.goto(base+'/gomoku-game.html');page.locator('#practice').click()
 page.on('dialog',lambda d:d.accept());page.locator('#resign').click()
 expect(page.locator('.mr-title')).to_have_text('패배');expect(page.locator('#mongle-result')).to_be_visible()
 page.screenshot(path=str(out/'desktop-defeat.png'))
 page.locator('.mr-close').click();page.locator('#restart').click();expect(page.locator('.mr-reopen')).not_to_be_visible()
 print('PASS: actual gomoku resignation shows loss; restart clears result')
 for width,height in [(390,844),(320,568),(844,390)]:
  page.set_viewport_size({'width':width,'height':height})
  for outcome in ['win','lose','draw','round','record','clear']:
   page.evaluate('(outcome)=>{MongleResult.reset();MongleResult.show({outcome,detail:"함께한 친구 · 내 기록 1,234점"})}',outcome)
   card=page.locator('#mongle-result');expect(card).to_be_visible()
   box=card.bounding_box();assert box['x']>=0 and box['x']+box['width']<=width+1,(width,box)
   page.locator('.mr-close').scroll_into_view_if_needed();expect(page.locator('.mr-close')).to_be_in_viewport()
   if width==390:page.screenshot(path=str(out/(outcome+'-mobile.png')))
   page.locator('.mr-close').click()
 page.emulate_media(reduced_motion='reduce');page.evaluate("MongleResult.reset();MongleResult.show({outcome:'win'})")
 assert page.locator('#mongle-result').evaluate("e=>getComputedStyle(e).animationName")=='none'
 page.goto(base+'/arcade.html');card=page.locator('.game-card[href="block-online.html"]');expect(card).to_have_count(1);card.click();assert page.url.endswith('/block-online.html')
 assert not errors,errors
 print('PASS: six result illustrations at 3 mobile sizes, reduced motion, online Tetris entry')
 b.close()
server.shutdown()
