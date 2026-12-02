import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright';
import axe from 'axe-core';
const origin='http://127.0.0.1:3197';
const server=spawn(process.execPath,['scripts/demo-v4.mjs'],{env:{...process.env,MB_DEMO_PASSWORD:'ModaBem-Demo-2026!',PORT:'3197'},stdio:'ignore'});
let browser;
try {
  for(let i=0;i<50;i++) {
    if(await fetch(origin+'/healthz').then(r=>r.ok).catch(()=>false))break;
    if(i===49||server.exitCode!==null)throw Error('Servidor local indisponível');
    await wait(200);
  }
  browser=await chromium.launch(process.env.MB_CHROME_CHANNEL?{channel:process.env.MB_CHROME_CHANNEL}:{});
  const context=await browser.newContext({viewport:{width:390,height:844},bypassCSP:true});
  const page=await context.newPage();
  for(const [email,routes] of [
    ['doador@example.test',['/doar','/recompensas','/carteira']],
    ['fiscal@example.test',['/fiscal','/logistica']],
    ['lojista@example.test',['/partners','/financeiro']],
    ['atendimento@example.test',['/partners/validar']]
  ]) {
    await context.clearCookies();
    await page.goto(origin+'/entrar');
    await page.getByLabel('E-mail').fill(email);
    await page.locator('#auth-password').fill('ModaBem-Demo-2026!');
    await page.getByRole('button',{name:'Entrar',exact:true}).click();
    await page.waitForURL(origin+'/conta');
    for(const route of routes) {
      const response=await page.goto(origin+route);
      if(!response?.ok()||page.url()!==origin+route)throw Error('Rota indisponível: '+route);
      await page.addScriptTag({content:axe.source});
      const result=await page.evaluate(()=>window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));
      const violations=result.violations.map(issue=>({id:issue.id,impact:issue.impact,nodes:issue.nodes.map(node=>node.target)}));
      console.log(JSON.stringify({route,passed:result.passes.length,violations,manual:result.incomplete.length}));
      if(violations.length)process.exitCode=1;
    }
  }
} finally {
  await browser?.close();
  server.kill();
}
