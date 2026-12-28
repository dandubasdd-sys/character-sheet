#!/bin/bash
# Builds the installable version into docs/, which GitHub Pages serves. Run "npm ci" once first.
set -e; cd "$(dirname "$0")"; rm -rf docs; mkdir -p docs/{js,vendor,fonts,icons}
npx esbuild src/engine-worker.js --bundle --format=iife --platform=browser --minify --log-level=error --outfile=docs/vendor/engine.js
cp vendor/*.js docs/vendor/; cp src/{log,report,pdfio,core,dialogs,spells,table,play,effects,spellbook,cloud,notes,sheet,main,phone,install,hp,features,acro,rules,pwa}.js docs/js/
for x in grenze:600 grenze:700 alegreya-sans:400 alegreya-sans:700; do cp node_modules/@fontsource/${x%:*}/files/${x%:*}-latin-${x#*:}-normal.woff2 docs/fonts/${x%:*}-${x#*:}.woff2; done
cat src/app.css src/phone.css src/pwa.css > docs/app.css; cp src/icon-256.png src/manifest.webmanifest docs/; cp src/icons/*.png docs/icons/; cp THIRD-PARTY.txt docs/; touch docs/.nojekyll
python3 - <<'P'
import base64,hashlib,json,os,re
D='docs/'; rd=lambda f:open(f,encoding='utf-8').read()
def wr(f,s): open(D+f,'w',encoding='utf-8',newline='\n').write(s)
def once(t,a,b): assert t.count(a)==1,(a,t.count(a)); return t.replace(a,b)
csp="default-src 'none'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src data: blob:; connect-src 'self'; manifest-src 'self'; base-uri 'none'"
h=re.sub(r'<meta name="claude:search"[^>]*>\n','',rd('src/index.html'))
h=once(h,'<link rel="icon"','''<meta http-equiv="Content-Security-Policy" content="'''+csp+'''">
<meta name="description" content="Play from an MPMB character sheet PDF: hit points, spells, features, gear, notes and dice."><meta name="robots" content="noindex">
<meta property="og:title" content="Character Sheet"><meta property="og:description" content="Open your MPMB character sheet PDF and play from it. Installs on phones and computers, and works offline.">
<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-title" content="Char Sheet"><meta name="mobile-web-app-capable" content="yes">
<link rel="icon"''')
h=once(h,'<script src="js/report.js"></script>','<script src="js/report.js"></script>\n<script src="js/pwa.js"></script>')
wr('index.html',h); C=json.loads(rd('src/changes.json'))
files=lambda:sorted(os.path.relpath(os.path.join(r,f),D).replace(os.sep,'/') for r,_,l in os.walk(D) for f in l if not f.startswith('.'))
sha=lambda f:hashlib.sha256(open(D+f,'rb').read())
b=hashlib.sha256(''.join(f+sha(f).hexdigest() for f in files()).encode()+json.dumps(C).encode()).hexdigest()[:10] # same content, same number
wr('js/main.js',once(rd(D+'js/main.js'),'Build: BUILD','Build: '+C[0]['v']+'-'+b))
about=json.dumps({'build':b,'v':C[0]['v'],'date':C[0]['date'],'notes':C},ensure_ascii=False); wr('about.json',about)
F={f:base64.b64encode(sha(f).digest()).decode() for f in files()}
wr('version.json',about); wr('sw.js',once(once(rd('src/sw.js'),'%BUILD%',b),'%FILES%',json.dumps(F)))
print('version',C[0]['v'],'build',b,len(F),'files',sum(os.path.getsize(D+f) for f in F)//1024,'KB')
P
