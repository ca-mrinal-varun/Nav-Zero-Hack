import sys, asyncio
from playwright.async_api import async_playwright
ROUTES=['command','simulation','signals','hazards','school','hotspots','emergency','analytics','citizen','settings']
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for theme in ['light','dark']:
            ctx=await b.new_context(viewport={'width':1366,'height':820},color_scheme=theme)
            pg=await ctx.new_page(); errs=[]
            pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)))
            pg.on('console',lambda m:errs.append('CONSOLE '+m.text) if m.type=='error' and 'net::' not in m.text and 'Failed to load resource' not in m.text else None)
            await pg.goto('file:///home/claude/flow/index.html'); await pg.wait_for_timeout(1500)
            for r in ROUTES:
                n=len(errs)
                await pg.evaluate(f"location.hash='#{r}'"); await pg.wait_for_timeout(1800 if r=='simulation' else 900)
                await pg.screenshot(path=f'/tmp/shots/{theme}-{r}.png')
                print(theme,r,'errors:',errs[n:])
            await ctx.close()
        await b.close()
asyncio.run(main())
