// the Features page: choices, duplicates, what the sheet really has
let bad=0;const ok=(n,v,x)=>{if(!v)bad++;console.log(v?'ok  ':'FAIL',n,v?'':JSON.stringify(x))};
(async()=>{const mob=process.argv[2]!=='desk';const {b,p}=await require('./page.js')(mob?{vp:{width:360,height:740},mobile:1,dpr:1.5}:{});p.setDefaultTimeout(6000);const w=ms=>p.waitForTimeout(ms),E=(f,a)=>p.evaluate(f,a),T=()=>p.innerText('#view'),art=n=>p.locator('article.fe',{has:p.locator('.sn>b',{hasText:n})}).first(),idle=async()=>{await w(900);await p.waitForFunction(()=>!FE.busy)};
const tap=l=>mob?l.tap():l.click();
await w(600);await E(()=>UI.go('features'));await w(1300);let t=await T();
ok('no subclass stand-in',!/Wizard Subclass/.test(t));ok('choice asked',/Divine Order needs a choice/.test(t));ok('no engine wording',!/Choose Feature/.test(t));
await tap(art('Awakened Spellbook').locator('.sn'));await w(200);ok('opens with list',await art('Awakened Spellbook').locator('.ftx li').count()>=2);ok('book spelled',/Tasha's Cauldron of Everything, page 77/.test(await art('Awakened').innerText()));await p.screenshot({path:'x1.png'});
await tap(art('Awakened Spellbook').locator('.pip').first());await w(700);ok('use spent',await E(()=>txt('Limited Feature Used 2'))=='1');await tap(art('Awakened Spellbook').locator('.pip').first());await w(500);
await tap(p.locator('.fen button',{hasText:'Choose'}));await p.waitForSelector('dialog[open] .fpk');await w(200);await p.screenshot({path:'x2.png'});await tap(p.locator('.fpk label',{hasText:'Thaumaturge'}));await tap(p.locator('dialog[open] footer button',{hasText:'Use this'}));await idle();await idle();
const q=await E(()=>Eng.query('GetFeatureChoice("classes","cleric","divine order",false)'));ok('sheet has the choice',q==='thaumaturge',q);t=await T();ok('notice gone',!/Divine Order needs/.test(t));ok('text changed',/Thaumaturge/i.test(await E(()=>txt('Class Features'))));ok('all listed once',(t.match(/Thaumaturge/g)||[]).length>=1&&!/Also on your sheet/.test(t),t.slice(0,900));await p.screenshot({path:'x3.png'});
const before=await E(()=>['Arc','His','Rel','Inv','Nat'].map(s=>txt(skillField(s)))+'');
await tap(art('Scholar').locator('.sn'));await w(200);console.log(await art('Scholar').innerText());ok('scholar settled',/Set by hand/.test(await art('Scholar').innerText()));

console.log('notes',await E(()=>JSON.stringify([txt('Extra.Notes').slice(0,300),Object.keys(S.f).filter(k=>/Notes$/.test(k)&&txt(k)).slice(0,5)])));
await w(900);ok('recovery fixed',await E(()=>txt('Limited Feature Recovery 1'))&&/LR|long/i.test(await E(()=>txt('Limited Feature Recovery 1'))),await E(()=>txt('Limited Feature Recovery 1')));ok('no notices',await p.locator('.fen').count()===0);
await p.fill('#feq','quill');await w(400);ok('search',await p.locator('article.fe').count()===1,await p.locator('article.fe').count());await p.fill('#feq','');await w(300);
for(const k of ['use','cleric','wizard','feat','race','bg']){await E(k=>ACT.feshow({v:k}),k);await w(80);ok('filter '+k,await p.locator('article.fe').count()>0)}await E(()=>ACT.feshow({v:'all'}));
// actions
await E(()=>UI.go('play'));await w(700);await tap(art('Telekinetic Shove').locator('.sn'));await w(900);let a=await art('Telekinetic Shove').innerText();ok('shove detail',/within 30 ft/.test(a)&&/2024 Player's Handbook, page 208/.test(a),a);await art('Telekinetic Shove').scrollIntoViewIfNeeded();await p.screenshot({path:'x4.png'});
await tap(art('Wizardly Quill').locator('.sn'));await w(200);ok('quill detail',await art('Wizardly Quill').locator('li').count()>=3);
for(const n of await p.locator('.std2 .chips button').allInnerTexts()){const l=p.locator('.std2 .chips button',{hasText:new RegExp('^'+n+'$')});await tap(l);await w(60);ok('std '+n,(await p.locator('.stdx').allInnerTexts()).join().includes(n))}
await tap(p.locator('.std2 .chips button',{hasText:'Search'}));await w(100);await p.locator('.stdx').first().scrollIntoViewIfNeeded();await p.screenshot({path:'x5.png'});const d0=await E(()=>Dice.log?Dice.log.length:-1);await tap(p.locator('.stds button').first());await w(300);
await tap(p.locator('.at .nmb',{hasText:'Mind Sliver'}));await w(900);ok('cantrip detail',/Casting time/i.test(await p.locator('.ats .sd').innerText()));
await tap(art('Arcane Recovery').locator('.sn'));await w(150);ok('limited detail',/long rest/i.test(await art('Arcane Recovery').innerText()));
const ox=await E(()=>document.documentElement.scrollWidth-innerWidth);ok('no sideways scroll',ox<=0,ox);
const small=await E(()=>mobTargets=[...document.querySelectorAll('#view button')].filter(x=>{const r=x.getBoundingClientRect();return r.width&&r.height<43}).map(x=>x.textContent+x.offsetHeight));if(mob)ok('touch size',!small.length,small);
// edit mode
await E(()=>UI.edit(true));await E(()=>UI.go('features'));await w(700);ok('edit boxes',await p.locator('textarea').count()>=2);await p.screenshot({path:'x6.png'});await E(()=>{const v=S.f['Class Features'].v;return setF('Class Features',v+'\r◆ Tavern secret (DM 1)\r   Knows the cellar door')&&1});await idle();ok('typed feature shows',/Tavern secret/.test(await T()));await E(()=>UI.edit(false));await w(300);
// tiers
await E(()=>UI.go(Ph.on?'stats':'play'));await w(400);const tr=await E(()=>[...document.querySelectorAll('.skl .tr')].map(x=>x.textContent+':'+x.className.match(/t\d/)[0]));ok('tiers',tr.includes('+10:t5')&&tr.includes('-1:t1')&&tr.length===18,tr);
// export, reopen

const dl=p.waitForEvent('download',{timeout:70000}).catch(()=>null);await E(()=>{exportPdf()});await p.waitForSelector('dialog footer .main',{timeout:60000});await w(200);await p.locator('dialog[open] footer .main').first().click();const D=await dl;ok('exported',!!D);if(D){await D.saveAs(require('./page.js').tmp('fx.pdf'));await b.close();const r=await require('./page.js')({pdf:require('./page.js').tmp('fx.pdf')});await r.p.waitForTimeout(800);await r.p.evaluate(()=>UI.go('features'));await r.p.waitForTimeout(1500);const t2=await r.p.innerText('#view');ok('reopened keeps choice',/Thaumaturge/.test(t2)&&/Tavern secret/.test(t2)&&!/needs a choice/.test(t2),t2.slice(0,1800));ok('no errors',!p.errs.length&&!r.p.errs.length,[p.errs,r.p.errs]);await r.b.close()}else await b.close();
console.log('bad',bad)})().catch(e=>{console.log('CRASH',e);process.exit(1)})
