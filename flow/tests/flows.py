import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':1366,'height':820}); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'Failed to load' not in m.text else None)
        await pg.goto('file:///home/claude/flow/index.html'); await pg.wait_for_timeout(1000)
        # assistant
        await pg.click('#ai-btn'); 
        for q in ['Which junction is most congested?','Why is Madan Mahal congested?','Fastest safe route to school','Which junctions have accident risk?','Summarise network status','How does the adaptive signal work?','Predict Sadar','tell me a joke']:
            await pg.fill('#as-in',q); await pg.press('#as-in','Enter'); await pg.wait_for_timeout(150)
        print((await pg.inner_text('#as-m'))[-900:])
        await pg.click('#as-x')
        # citizen report
        await pg.evaluate("location.hash='#citizen'"); await pg.wait_for_timeout(600)
        html=await pg.inner_html('#view') if await pg.query_selector('#view') else ''
        ids=await pg.evaluate("[...document.querySelectorAll('main input,main select,main textarea,main button')].map(e=>e.id||e.textContent.trim().slice(0,20))")
        print('citizen controls',ids[:30])
        await pg.select_option('#r-node','RJ')
        await pg.fill('#r-desc','Large pothole near the signal causing two-wheelers to swerve.')
        await pg.screenshot(path='/tmp/shots/citizen-filled.png')
        btns=await pg.query_selector_all('main button[type=submit], #r-submit')
        if btns: await btns[0].click(); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/shots/citizen-after.png')
        print('reports in storage', await pg.evaluate("FLOW.reports().length"), await pg.evaluate("FLOW.reports().filter(r=>r.mine).length"))
        # emergency run
        await pg.evaluate("location.hash='#emergency'"); await pg.wait_for_timeout(500)
        await pg.select_option('#spd','50'); await pg.click('#go'); await pg.wait_for_timeout(3500)
        await pg.screenshot(path='/tmp/shots/emerg-run.png')
        print('emerg t', await pg.evaluate("[FLOW.emerg.t,FLOW.emerg.plan&&FLOW.emerg.plan.baselineTotal,FLOW.emerg.plan&&FLOW.emerg.plan.corridorTotal,FLOW.emerg.plan&&FLOW.emerg.plan.saved]"))
        await pg.wait_for_timeout(11000)
        print('emerg done', await pg.evaluate("[FLOW.emerg.done, FLOW.emerg.result]"))
        # analytics csv
        await pg.evaluate("location.hash='#analytics'"); await pg.wait_for_timeout(500)
        csv=await pg.evaluate("FLOW.reportCSV('7d','all')"); print('csv lines',len(csv.split('\n')), csv[:200].replace('\n',' | '))
        await pg.click('#prn'); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/shots/print.png'); await pg.keyboard.press('Escape')
        # demo
        await pg.click('#demo-btn'); await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/shots/demo1.png')
        seen=[]
        for i in range(10):
            seen.append(await pg.evaluate("location.hash"))
            await pg.click('#demo-bar [data-a=next]') if i<9 else None; await pg.wait_for_timeout(700)
            if i in (2,4,8): await pg.screenshot(path=f'/tmp/shots/demo-{i}.png')
        print('demo hashes',seen)
        # hazard admin change
        await pg.evaluate("location.hash='#hazards'"); await pg.wait_for_timeout(500)
        print('ERRORS',errs)
        await b.close()
asyncio.run(main())
