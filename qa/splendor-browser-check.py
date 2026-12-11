"""Real WebSocket + browser flows; controlled server fixtures exercise rare UI phases."""
import json, os, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
SERVER=r"""
const app=require('./game-server/server.cjs').createServer(),C=require('./frontend/splendor-core.js');
app.server.listen(0,'127.0.0.1',()=>console.log(JSON.stringify({port:app.server.address().port})));
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{try{
const m=JSON.parse(line),s=app.splendorService,r=s.rooms.get(m.code);let result={};
if(m.type==='inspect'){result={game:r.game,players:r.players.map(p=>({id:p.id,bot:p.bot}))};}
else{
 const human=r.players.find(p=>!p.bot),previous=r.game.revision;
 r.game=C.create([human,...r.players.filter(p=>p!==human)]);const g=r.game,p=g.players[0];g.revision=previous+1;r.phase='play';r.deadline=null;r.botAt=Date.now()+1000000;
 if(m.type==='buy'){const id=g.market[0][0];p.tokens=[...C.CARDS[id].cost,0];p.tokens.forEach((n,i)=>g.bank[i]-=n);result.id=id;}
 if(m.type==='reserved'){for(let i=0;i<3;i++)p.reserved.push({id:g.decks[i].shift(),secret:true});}
 if(m.type==='discard'){p.tokens=[2,2,2,2,2,1];p.tokens.forEach((n,i)=>g.bank[i]-=n);g.step='discard';}
 if(m.type==='noble'){p.cards=C.CARDS.filter(c=>c.tier===1).map(c=>c.id);g.step='noble';}
 if(m.type==='finish'){
 let n=0;while(!g.done&&n++<600){const p=g.players[g.turn];C.act(g,p.id,C.ai(g,p.id));}if(!g.done)throw Error('AI did not finish');
 r.phase='finished';result.winner=g.winners.includes(human.id);
 }
 for(const p of r.players)if(p.ws?.readyState===1)p.ws.send(JSON.stringify(s.view(r,p)));
}console.log(JSON.stringify(result));}catch(e){console.log(JSON.stringify({error:e.message}));}});
"""
server=subprocess.Popen(['node','-e',SERVER],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
base='http://127.0.0.1:'+str(json.loads(server.stdout.readline())['port'])
def cmd(code,kind):
 server.stdin.write(json.dumps({'code':code,'type':kind})+'\n');server.stdin.flush()
 value=json.loads(server.stdout.readline());assert 'error' not in value,value
 return value
def room(page):return page.evaluate("JSON.parse(sessionStorage.getItem('mongle-splendor-v1')).code")
def overflow(page):assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),page.evaluate('[innerWidth,document.documentElement.scrollWidth]')
out=Path('/tmp/splendor-qa');out.mkdir(exist_ok=True)
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('MAFIA_CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
  errors=[]
  def newpage(width=1280,height=950):
   ctx=browser.new_context(viewport={'width':width,'height':height})
   ctx.route('**/block-online-config.js*',lambda r:r.fulfill(body='window.BLOCK_ONLINE_SERVER='+json.dumps(base)+';',content_type='text/javascript'))
   p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:d.accept());p.goto(base+'/splendor-game.html');return p
  p=newpage();p.screenshot(path=str(out/'entry-desktop.png'),full_page=True)
  p.locator('#name').fill('테스트 상인');p.locator('#bot-count').select_option('3');p.locator('#practice').click();expect(p.locator('#match')).to_be_visible();expect(p.locator('.player')).to_have_count(4);code=room(p)
  cmd(code,'buy');expect(p.locator('#turn-label')).to_have_text('내 차례예요!');p.screenshot(path=str(out/'market-desktop.png'),full_page=True)
  id=cmd(code,'buy')['id'];p.locator(f'#market [data-card="{id}"]').click();expect(p.locator('#buy-card')).to_be_enabled();p.locator('#buy-card').click();expect(p.locator('#card-dialog')).not_to_be_visible();assert len(cmd(code,'inspect')['game']['players'][0]['cards'])==1
  p.locator('#my-collection').click();expect(p.locator('#collection-cards .development')).to_have_count(1);p.locator('#close-collection').click()
  cmd(code,'reset');expect(p.locator('#turn-label')).to_have_text('내 차례예요!')
  for i in range(3):p.locator(f'#bank [data-gem="{i}"]').click()
  expect(p.locator('#confirm-take')).to_be_enabled();p.locator('#confirm-take').click();expect(p.locator('#turn-label')).not_to_have_text('내 차례예요!');assert sum(cmd(code,'inspect')['game']['players'][0]['tokens'])==3
  cmd(code,'reset');expect(p.locator('#turn-label')).to_have_text('내 차례예요!');p.locator('#market [data-deck="3"]').click();expect(p.locator('#reserved-count')).to_have_text('1 / 3');p.reload();expect(p.locator('#reserved-count')).to_have_text('1 / 3');assert room(p)==code
  cmd(code,'discard');expect(p.locator('#gem-title')).to_have_text('초과 보석 돌려주기');p.locator('#bank [data-gem="5"]').click();p.locator('#confirm-take').click();expect(p.locator('#gem-title')).to_have_text('보석 가져오기');assert sum(cmd(code,'inspect')['game']['players'][0]['tokens'])==10
  cmd(code,'noble');expect(p.locator('#turn-hint')).to_contain_text('귀족');p.locator('.noble:enabled').first.click();expect(p.locator('#turn-label')).not_to_have_text('내 차례예요!')
  cmd(code,'buy');expect(p.locator('#turn-label')).to_have_text('내 차례예요!')
  cmd(code,'reserved');expect(p.locator('#reserved .development')).to_have_count(3)
  for width,height in [(1280,720),(390,844),(320,568),(844,390),(667,375)]:
   p.set_viewport_size({'width':width,'height':height});overflow(p)
   expect(p.locator('#market .development:visible')).to_have_count(12)
   if width>650:
    for selector in ['#market','#bank','#nobles','.table-dock']:
     box=p.locator(selector).bounding_box();assert box['y']>=0 and box['y']+box['height']<=height,(selector,box,height)
   for selector in ['#players .gem-pill','#reserved .development']:
    for el in p.locator(selector).all():
     assert el.evaluate('e=>{const p=e.closest(".player, .reserved-panel").getBoundingClientRect(),b=e.getBoundingClientRect();return b.right<=p.right+1}'),selector
   p.locator('#players .player-avatar').first.click();expect(p.locator('#collection-dialog')).to_be_visible();p.locator('#close-collection').click()
   p.locator('#market .development:visible').first.click();p.locator('#reserve-card').scroll_into_view_if_needed();expect(p.locator('#reserve-card')).to_be_in_viewport();overflow(p);p.locator('#close-card').click()
   p.screenshot(path=str(out/f'market-{width}.png'),full_page=True)
  p.locator('.chat-panel summary').click();p.locator('#chat-input').fill('<img src=x onerror=alert(1)>');p.locator('#chat-send').click();expect(p.locator('#chat-log')).to_contain_text('<img');expect(p.locator('#chat-log img')).to_have_count(0)
  result=cmd(code,'finish');expect(p.locator('#mongle-result')).to_be_visible();expect(p.locator('.mr-title')).to_have_text('승리!' if result['winner'] else '패배');p.locator('.mr-close').click();p.locator('#rematch').click();expect(p.locator('#lobby')).to_be_visible();expect(p.locator('.mr-reopen')).not_to_be_visible();p.locator('#leave').click();expect(p.locator('#entry')).to_be_visible()
  print('PASS: 4-player AI practice, buy, take, reserve, refresh, discard, noble, finish/rematch, 12 visible cards at 320/390/667/844/1280, three reservations, compact player resources, safe chat',flush=True)
  host=newpage();host.locator('#name').fill('방장');host.locator('#create').click();expect(host.locator('#lobby')).to_be_visible();online=room(host)
  friend=newpage(390,844);friend.locator('#name').fill('친구');friend.locator('#code').fill(online);friend.locator('#join').click();expect(friend.locator('.player')).to_have_count(2)
  host.locator('#add-bot').click();expect(host.locator('.player')).to_have_count(3);host.locator('#ready').click();friend.locator('#ready').click();expect(host.locator('#start')).to_be_enabled();host.locator('#start').click();expect(friend.locator('#match')).to_be_visible();overflow(friend)
  host.locator('#leave').click();friend.locator('#leave').click();expect(friend.locator('#entry')).to_be_visible()
  for count in ['1','2']:
   p.set_viewport_size({'width':390,'height':844});p.locator('#bot-count').select_option(count);p.locator('#practice-level').select_option('easy');p.locator('#practice').click();expect(p.locator('.player')).to_have_count(int(count)+1);p.locator('#leave').click();expect(p.locator('#entry')).to_be_visible();overflow(p)
  assert not errors,errors
  print('PASS: mixed online humans/AI, ready/start, all AI counts, easy/normal, no JavaScript errors',flush=True)
  browser.close()
finally:server.terminate();server.wait(timeout=10)
