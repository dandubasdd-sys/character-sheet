// typing session notes while saves and other devices change them
let bad=0;const ok=(n,v,x)=>{if(!v)bad++;console.log(v?'ok  ':'FAIL',n,v?'':JSON.stringify(x))};
(async()=>{const {b,c,p}=await require('./page.js')({vp:{width:360,height:740},mobile:1});p.setDefaultTimeout(9000);const w=ms=>p.waitForTimeout(ms),E=(f,a)=>p.evaluate(f,a),box=()=>p.inputValue('#nt-text'),st=()=>E(()=>Notes.N.s[NF.cur].text);await w(800);
await E(()=>UI.go('sessions'));await w(300);await p.click('[data-a=nnew]');await w(300);await p.fill('#nt-text','First line\nSecond line');await w(900);
// pretend the account holds this version
const remote=async(f)=>E((f)=>{const l=Notes.N.s[NF.cur],base={t:l.b||l.t,text:(l.h&&l.h.length?l.h[l.h.length-1].f.text:l.text)};const r={title:l.title,date:l.date,at:l.at,dn:'Mac',t:Date.now()+5e6+Math.floor(Math.random()*1e5),n:(l.n||0)+1,a:[l.b||0,...(l.a||[])],text:new Function('x','return '+f)(base.text)};Notes.merge('s',[{id:NF.cur,data:()=>r}])},f);
await E(()=>{const l=Notes.N.s[NF.cur];took(l,Object.assign(nBare(l),{n:1,a:[]}));delete l.p;});
await E(()=>{const t=document.querySelector('#nt-text');window.__b=t;t.focus();t.setSelectionRange(t.value.length,t.value.length)});await p.keyboard.press('Enter');const cd=await c.newCDPSession(p);
for(const x of ['f','fo','fou','foun','found']){await cd.send('Input.imeSetComposition',{text:x,selectionStart:x.length,selectionEnd:x.length});await w(150)}
ok('composing',await E(()=>composing));await remote("'Mac line on top\\n'+x");await w(500);ok('box left alone in the middle of a word',await box()==='First line\nSecond line\nfound',await box());ok('but the note has both',(await st())==='Mac line on top\nFirst line\nSecond line\nfound',await st());
await cd.send('Input.imeSetComposition',{text:'founder',selectionStart:7,selectionEnd:7});await w(200);await cd.send('Input.insertText',{text:'founder '});await w(600);const want='Mac line on top\nFirst line\nSecond line\nfounder ';ok('word once, other line shown after it',await box()===want&&await st()===want,[await box(),await st()]);ok('same box, still focused',await E(()=>window.__b===document.activeElement));
await p.keyboard.type('x');await w(200);ok('caret at the end of the word',(await box()).endsWith('founder x'),await box());
// every redraw the app does while typing
await E(()=>{UI.later();Notes.key('item','Rope','50 ft',NF.cur);UI.draw()});await p.keyboard.type('yz',{delay:60});await w(300);ok('key note added without touching the box',(await box()).endsWith('founder xyz')&&await E(()=>window.__b===document.querySelector('#nt-text')&&document.querySelectorAll('.kn').length===1));
// search box in key notes keeps focus
await p.click('[data-a=nsug], .chips [data-y=item]');await w(400);
// leaving at once
await p.click('#nt-text');await p.keyboard.type('!');const last=await box();await p.reload();await p.waitForFunction(()=>typeof S!=='undefined'&&S.ready,null,{timeout:60000});await w(700);ok('kept when closed at once',await E((l)=>Notes.sessions().some(s=>s.text===l),last),[last,await E(()=>Notes.sessions().map(s=>s.text))]);
ok('no errors',!p.errs.length,p.errs);console.log('bad',bad);await b.close()})().catch(e=>{console.log('CRASH',String(e).slice(0,700));process.exit(1)})
