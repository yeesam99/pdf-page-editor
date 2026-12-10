"""Optional real-browser QA: pip install playwright; install a Chromium browser.
ROACH_QA_BASE=http://127.0.0.1:3001 ROACH_CHROMIUM=/usr/bin/chromium python qa/roach-browser-check.py
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
base=os.environ.get('ROACH_QA_BASE','http://127.0.0.1:3001')
out=Path(os.environ.get('ROACH_QA_OUTPUT','/tmp/roach-qa'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    args={'headless':True,'args':['--no-sandbox']}
    if os.environ.get('ROACH_CHROMIUM'):args['executable_path']=os.environ['ROACH_CHROMIUM']
    browser=pw.chromium.launch(**args)
    page=browser.new_page(viewport={'width':1440,'height':1150},device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/block-online-config.js',lambda r:r.fulfill(content_type='application/javascript',body='window.BLOCK_ONLINE_SERVER=location.origin;'))
    page.goto(base+'/roach-game.html')
    page.locator('#practice').click()
    assert page.locator('.seat').count()==4
    assert 1 <= page.locator('.critter-card').count() <= 8
    assert page.locator('#submit').is_disabled()
    page.locator('.critter-card').first.click()
    page.locator('#targets button').first.click()
    page.locator('#claims button').first.click()
    assert page.locator('#submit').is_enabled()
    page.screenshot(path=str(out/'desktop-offer.png'),full_page=True)
    page.locator('#submit').click()
    assert page.locator('#compose').is_hidden()
    assert page.locator('.claim-bubble').count()>=1
    # Stop AI timers and construct a receiving state to exercise the actual controls.
    page.evaluate("""() => {clearTimeout(aiTimer);localGame=C.create(state.players);const sender=localGame.players[1];localGame.turn=sender.id;const card=sender.hand[0];C.act(localGame,sender.id,{type:'offer',card:card.id,target:state.you,claim:card.type,revision:0});lastRevision=-1;lastEvent=null;state.game=C.view(localGame,state.you);acceptState();} """)
    assert page.locator('#response-actions').is_visible()
    page.locator('#peek').click()
    assert page.locator('#private-peek').is_visible()
    assert page.locator('#response-actions').is_hidden()
    assert page.locator('#targets button').count()==2
    page.locator('#targets button').first.click()
    page.locator('#claims button').first.click()
    page.locator('#submit').click()
    page.evaluate('clearTimeout(aiTimer)')
    assert page.locator('#private-peek').is_hidden()
    # Unicode length, literal HTML and visible bubbles in practice.
    page.locator('#chat-input').fill('😀'*2000)
    assert page.locator('#chat-send').is_enabled()
    page.locator('#chat-input').fill('😀'*2001)
    assert page.locator('#chat-send').is_disabled()
    page.locator('#chat-input').fill('<img src=x onerror=alert(1)>')
    page.locator('#chat-send').click()
    assert page.locator('#chat-log img').count()==0
    assert '<img' in page.locator('#chat-log').inner_text()
    # Six-player responsive layout and public piles.
    page.evaluate("""() => {$('practice-count').value='6';practice();localGame.players.forEach((p,i)=>{p.pile[i%8]=3;p.pile[(i+1)%8]=1;});state.game=C.view(localGame,state.you);render();setBubble(state.players[3].id,'이건 바퀴벌레야!','claim');renderSeats();} """)
    page.screenshot(path=str(out/'desktop-six.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    page.screenshot(path=str(out/'mobile-six.png'),full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    scene=page.locator('#table-scene').bounding_box()
    boxes=page.locator('.seat').evaluate_all('(els)=>els.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})')
    assert all(b['x']>=0 and b['x']+b['w']<=390 for b in boxes),boxes
    page.locator('#chat-toggle').click()
    assert page.locator('#chat-panel').is_visible()
    page.locator('#chat-close').click()
    assert page.locator('#chat-panel').is_hidden()
    assert not errors,errors
    print('Browser checks passed: selection, offer, peek/pass, privacy UI, Unicode, XSS, six seats, mobile width and chat drawer')
    print('Screenshots:',out)
    browser.close()
