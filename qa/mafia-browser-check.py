"""Real multi-client browser checks. Requires Playwright and Chromium; no external service used."""
import json, os, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root = Path(__file__).resolve().parents[1]
out = Path(os.environ.get('MAFIA_QA_OUTPUT', '/tmp/mafia-qa')); out.mkdir(parents=True, exist_ok=True)
server_code = r"""
const {createServer}=require('./game-server/server.cjs');
const app=createServer();app.server.listen(0,'127.0.0.1',()=>console.log(JSON.stringify({port:app.server.address().port})));
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const m=JSON.parse(line),r=[...app.mafiaService.rooms.values()][0];
 if(m.cmd==='roles'){r.game.deadline=Date.now()+60000;const roles=['mafia','mafia','police','doctor','soldier','citizen','citizen','citizen','citizen','citizen'];r.game.players.forEach((p,i)=>{p.role=roles[i];p.shield=i===4;});for(const p of r.players)p.ws?.send(JSON.stringify(app.mafiaService.view(r,p)));}
 if(m.cmd==='advance')r.game.deadline=Date.now()-1;
 if(m.cmd==='disconnect')r.players[m.index].ws.close();
});
"""
proc = subprocess.Popen(['node','-e',server_code], cwd=root, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
base = 'http://127.0.0.1:' + str(json.loads(proc.stdout.readline())['port'])
def command(cmd, **kw):
    proc.stdin.write(json.dumps(dict(cmd=cmd, **kw))+'\n'); proc.stdin.flush()
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, executable_path=os.environ.get('MAFIA_CHROMIUM'), args=['--no-sandbox'])
        pages=[]; errors=[]
        for i in range(10):
            context=browser.new_context(viewport={'width':1440,'height':1050})
            page=context.new_page(); page.on('pageerror', lambda e:errors.append(str(e)))
            page.route('**/block-online-config.js', lambda r:r.fulfill(content_type='application/javascript',body='window.BLOCK_ONLINE_SERVER=location.origin;'))
            page.goto(base+'/mafia-game.html');page.locator('#name').fill('친구'+str(i+1))
            if i==0:
                page.screenshot(path=str(out/'entry.png'),full_page=True)
                page.locator('#create').click();expect(page.locator('#room')).to_be_visible();code=page.locator('#room-title').inner_text().split()[-1]
            else:
                page.locator('#code').fill(code);page.locator('#join').click();expect(page.locator('#room')).to_be_visible()
            pages.append(page)
            if i==3: expect(pages[0].locator('#soldier')).to_be_disabled()
        host=pages[0]
        expect(host.locator('.seat')).to_have_count(10)
        expect(pages[1].locator('#soldier')).to_be_disabled()
        host.locator('#soldier').check();expect(host.locator('#composition')).to_contain_text('군인 1');expect(host.locator('#composition')).to_contain_text('시민 5')
        expect(pages[1].locator('#day-untimed')).to_be_disabled()
        pages[1].locator('#ready').click();expect(pages[1].locator('#ready')).to_contain_text('준비 완료')
        host.locator('#day-untimed').check();expect(pages[1].locator('#day-untimed')).to_be_checked();expect(pages[1].locator('#ready')).to_have_text('준비하기')
        expect(host.locator('#room-mode')).to_have_text('낮 무제한 · 과반수 진행')
        host.screenshot(path=str(out/'desktop-lobby.png'),full_page=True)
        for p in pages: p.locator('#ready').click()
        expect(host.locator('#start')).to_be_enabled();host.locator('#start').click();expect(host.locator('#phase-title')).to_have_text('비밀 직업 확인')
        command('roles');expect(host.locator('#role-dialog')).to_be_visible()
        expect(host.locator('#role-card-front')).to_have_attribute('aria-hidden','true')
        host.screenshot(path=str(out/'role-back.png'))
        for i,role in [(0,'마피아'),(2,'경찰'),(3,'의사'),(4,'군인'),(5,'시민')]:
            p=pages[i];p.locator('#role-flip').click();expect(p.locator('#role-card-name')).to_have_text(role)
            expect(p.locator('#role-card-front')).to_have_attribute('aria-hidden','false')
        # A fresh private state must not turn an already revealed card over again.
        command('roles');expect(host.locator('#role-card')).to_have_class('role-card is-revealed')
        host.screenshot(path=str(out/'role-mafia-desktop.png'))
        host.locator('#role-confirm').click();expect(host.locator('#role-dialog')).not_to_be_visible()
        host.locator('#reveal-role').click();expect(host.locator('#role-card-front')).to_have_attribute('aria-hidden','true')
        host.keyboard.press('Enter');expect(host.locator('#role-card-name')).to_have_text('마피아')
        host.keyboard.press('Escape');expect(host.locator('#role-dialog')).not_to_be_visible()
        # Small screens and reduced motion still expose the complete ability and close action.
        mobile=pages[4];mobile.set_viewport_size({'width':320,'height':700});mobile.emulate_media(reduced_motion='reduce')
        mobile.screenshot(path=str(out/'role-soldier-mobile.png'))
        assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth')
        expect(mobile.locator('#role-confirm')).to_be_in_viewport()
        mobile.locator('#role-confirm').click();mobile.locator('#reveal-role').click();mobile.locator('#role-flip').click()
        assert mobile.locator('#role-card').evaluate('(e)=>getComputedStyle(e).transitionDuration')=='0s'
        # Advancing the game closes cards on every client, including unrevealed cards.

        command('advance');expect(host.locator('#phase-title')).to_have_text('낮 · 이야기 시간')
        for p in pages: expect(p.locator('#role-dialog')).not_to_be_visible()
        expect(host.locator('#timer')).to_have_text('무제한');expect(mobile.locator('#mobile-timer')).to_have_text('∞');expect(host.locator('#action-hint')).to_contain_text('시간 제한 없이')
        host.locator('#chat-input').fill('<img src=x onerror=alert(1)>');host.locator('#chat-send').click();expect(pages[5].locator('#chat-log')).to_contain_text('<img');assert pages[5].locator('#chat-log img').count()==0
        # Consecutive sends must not erase the next draft when acknowledgements arrive.
        for i in range(12):
            host.locator('#chat-input').fill('연속 대화 '+str(i));host.locator('#chat-input').press('Enter')
        host.locator('#chat-input').fill('아직 작성 중인 문장')
        expect(pages[5].locator('#chat-log')).to_contain_text('연속 대화 11')
        expect(host.locator('#chat-input')).to_have_value('아직 작성 중인 문장');expect(host.locator('#chat-error')).to_be_empty()
        host.locator('#chat-input').fill('😀'*2001);expect(host.locator('#chat-send')).to_be_disabled();host.locator('#chat-input').fill('')
        # Any living participant can vote to end; 10 players need six votes.
        host.locator('#end-phase-vote').click();expect(host.locator('#end-phase-vote')).to_have_attribute('aria-pressed','true')
        host.locator('#end-phase-vote').click();expect(host.locator('#end-phase-vote')).to_have_attribute('aria-pressed','false')
        for p in pages[1:6]:
            p.locator('#end-phase-vote').click();expect(p.locator('#end-phase-vote')).to_have_attribute('aria-pressed','true')
        expect(host.locator('#phase-title')).to_have_text('낮 · 이야기 시간');expect(host.locator('#end-vote-count')).to_have_text('5명 동의 / 6명 필요')
        host.locator('#end-phase-vote').click();expect(host.locator('#phase-title')).to_have_text('낮 · 투표 시간');expect(host.locator('#submit')).to_be_disabled()
        expect(host.locator('#end-vote-count')).to_have_text('0명 동의 / 6명 필요');expect(host.locator('#timer')).to_have_text('무제한');expect(host.locator('#end-vote-rule')).to_contain_text('낮 시간 무제한')
        host.locator('#targets button').filter(has_text='친구3').click();host.locator('#submit').click();expect(host.locator('#selection-text')).to_contain_text('저장된 선택: 친구3')
        host.locator('#targets button').filter(has_text='기권').click();host.locator('#submit').click();expect(host.locator('#selection-text')).to_contain_text('저장된 선택: 기권')
        # Reload must restore this seat and private choice, not create a new participant.
        host.reload();expect(host.locator('#room')).to_be_visible();expect(host.locator('.seat')).to_have_count(10);expect(host.locator('#selection-text')).to_contain_text('저장된 선택: 기권');expect(host.locator('#timer')).to_have_text('무제한')
        command('advance');expect(host.locator('#phase-title')).to_have_text('투표 결과');command('advance');expect(host.locator('#phase-title')).to_have_text('밤 · 비밀의 시간')
        expect(pages[5].locator('#chat-input')).to_be_disabled();expect(pages[2].locator('#chat-input')).to_be_disabled()
        host.locator('#chat-input').fill('오늘 밤은 친구6');host.locator('#chat-send').click();expect(pages[1].locator('#chat-log')).to_contain_text('오늘 밤은 친구6');expect(pages[5].locator('#chat-log')).not_to_contain_text('오늘 밤은 친구6')
        for p in pages[:2]: p.locator('#targets button').filter(has_text='친구6').click();p.locator('#submit').click()
        pages[2].locator('#targets button').filter(has_text='친구1').filter(has_not_text='친구10').click();pages[2].locator('#submit').click()
        pages[3].locator('#targets button').filter(has_text='친구4').click();pages[3].locator('#submit').click()
        host.screenshot(path=str(out/'desktop-night.png'),full_page=True)
        host.set_viewport_size({'width':390,'height':844});host.screenshot(path=str(out/'mobile-night.png'),full_page=True)
        expect(host.locator('#chat-panel')).to_be_hidden();host.locator('#chat-toggle').click();expect(host.locator('#chat-panel')).to_be_visible();host.screenshot(path=str(out/'mobile-chat.png'))
        expect(host.locator('#chat-phase')).to_have_text('밤 · 비밀의 시간');expect(host.locator('#chat-timer')).not_to_be_empty()
        host.set_viewport_size({'width':390,'height':420})
        expect(host.locator('#chat-input')).to_be_in_viewport();expect(host.locator('#chat-send')).to_be_in_viewport()
        host.screenshot(path=str(out/'mobile-chat-keyboard.png'))
        host.locator('#chat-action').click();expect(host.locator('#chat-panel')).to_be_hidden();expect(host.locator('#action-panel')).to_be_in_viewport()
        host.set_viewport_size({'width':390,'height':844});host.locator('#village-jump').click()
        assert host.evaluate('document.documentElement.scrollWidth <= innerWidth')
        boxes=host.locator('.seat').evaluate_all('(els)=>els.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})')
        assert all(b['x']>=0 and b['x']+b['w']<=390 for b in boxes),boxes
        for i,a in enumerate(boxes):
            for b in boxes[i+1:]: assert not (a['x']<b['x']+b['w'] and a['x']+a['w']>b['x'] and a['y']<b['y']+b['h'] and a['y']+a['h']>b['y']), (a,b)
        host.set_viewport_size({'width':320,'height':700});assert host.evaluate('document.documentElement.scrollWidth <= innerWidth')
        host.locator('#chat-toggle').click();expect(host.locator('#chat-input')).to_be_in_viewport();expect(host.locator('#chat-send')).to_be_in_viewport();host.locator('#chat-close').click()
        host.set_viewport_size({'width':390,'height':844})
        command('advance');expect(host.locator('#phase-title')).to_have_text('새 아침');expect(pages[2].locator('#reports')).to_contain_text('친구1: 마피아입니다.')
        expect(pages[5].locator('#end-phase-vote')).to_be_disabled();expect(pages[5].locator('#chat-title')).to_have_text('유령 대화');pages[5].locator('#chat-input').fill('유령의 비밀');pages[5].locator('#chat-send').click();expect(host.locator('#chat-log')).not_to_contain_text('유령의 비밀')
        # Ordinary transport loss resumes automatically with the same seat.
        command('disconnect',index=3);expect(pages[3].locator('#status')).to_contain_text('연결 복구 중',timeout=4000);expect(pages[3].locator('#status')).to_contain_text('연결됐어요',timeout=8000)
        assert not errors,errors
        print('PASS: 10-client lobby, soldier option, readiness, role reveal, chat/XSS/Unicode, vote changes, reload, secret chat, night actions, police report, ghost isolation, mobile seats and reconnect')
        print('Screenshots:',out)
        browser.close()
finally:
    proc.terminate();proc.wait(timeout=10)
