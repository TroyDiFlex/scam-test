const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
class Element{
 constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.value='';this.disabled=false;this.text='';this.listeners={};this.attrs={};this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),toggle:(x,on)=>on?this.classes.add(x):this.classes.delete(x),contains:x=>this.classes.has(x)};this.props={};this.style={setProperty:(k,v)=>this.props[k]=v,getPropertyValue:k=>this.props[k]||''};}
 set textContent(v){this.text=String(v);this.children=[];} get textContent(){return this.text+this.children.map(x=>typeof x==='string'?x:x.textContent).join('');}
 append(...xs){this.children.push(...xs);} prepend(...xs){this.children.unshift(...xs);} replaceChildren(...xs){this.text='';this.children=[...xs];} addEventListener(k,f){this.listeners[k]=f;} setAttribute(k,v){this.attrs[k]=v;} focus(){} select(){} remove(){} click(){return this.listeners.click?.();} querySelector(tag){return this.children.find(x=>x.tag===tag);}
 getContext(){return {measureText:t=>({width:t.length*16}),fillRect(){},fillText(){}};} toBlob(cb){cb(new Blob(['png'],{type:'image/png'}));}
}
function boot({record,hash='',blocked=false,clipboardFail=false}={}){
 const elements=new Map();for(const m of html.matchAll(/id="([^"]+)"/g))elements.set(m[1],new Element());
 for(const id of ['savedPanel','results','quiz'])elements.get(id).classList.add('hidden');
 const storage=new Map(record?[['scam-test:last-result:v8',JSON.stringify(record)]]:[]),writes=[],downloads=[];
 const location={href:'https://troydiflex.github.io/scam-test/'+hash,origin:'https://troydiflex.github.io',pathname:'/scam-test/',search:'',hash,protocol:'https:'};
 const context={console,Blob,URL,Date,ClipboardItem:class {constructor(data){this.data=data;}},navigator:{clipboard:{async write(items){if(clipboardFail)throw Error();writes.push(await items[0].data['image/png']);},async writeText(t){if(clipboardFail)throw Error();writes.push(t);}}},location,history:{replaceState(){location.hash='';}},localStorage:{getItem(k){if(blocked)throw Error();return storage.get(k)||null;},setItem(k,v){if(blocked)throw Error();storage.set(k,v);}},document:{getElementById:id=>{assert(elements.has(id),id);return elements.get(id);},createElement:tag=>{const e=new Element(tag);if(tag==='a')e.click=()=>downloads.push(e.download);return e;},body:new Element(),execCommand:()=>false},window:{scrollTo(){},addEventListener(){}},setTimeout:()=>{}};
 vm.createContext(context);vm.runInContext(script,context);
 return {context,elements,storage,writes,downloads,run:code=>vm.runInContext(code,context),click:id=>elements.get(id).click(),text:id=>elements.get(id).textContent};
}
(async()=>{
 let app=boot();assert(!app.elements.get('welcome').classList.contains('hidden'));assert(app.elements.get('quiz').classList.contains('hidden'));await app.click('start');assert(app.elements.get('welcome').classList.contains('hidden'));assert(!app.elements.get('quiz').classList.contains('hidden'));assert.equal(app.text('counter'),'Вопрос 1 из 15');assert(app.elements.get('savedPanel').classList.contains('hidden'));
 app.run('answers=cases.map(c=>c[1]);finish()');assert.equal(app.text('score'),'+30/ 30');assert(!app.run('summary').includes('\\n'));assert(app.run('summary').includes('\n'));
 const record=JSON.parse(app.storage.get('scam-test:last-result:v8'));assert.equal(record.answers.length,15);
 app=boot({record});assert(!app.elements.get('savedPanel').classList.contains('hidden'));await app.click('previous');assert.equal(app.text('score'),'+30/ 30');assert.match(app.text('resultOrigin'),/Прошлое/);assert.equal(JSON.parse(app.storage.get('scam-test:last-result:v8')).completedAt,record.completedAt);
 await app.click('copyImage');assert(app.writes[0] instanceof Blob);assert.match(app.text('copyStatus'),/скопирована в буфер обмена/);await app.click('downloadImage');assert.deepEqual(app.downloads,['scam-test-result.png']);await app.click('shareLink');const link=app.writes[1];assert.match(link,/#result=v8-[ABC]{15}$/);
 const shared=boot({record,hash:new URL(link).hash});assert.equal(shared.text('resultOrigin'),'Результат по ссылке');assert.equal(shared.storage.get('scam-test:last-result:v8'),JSON.stringify(record));await shared.click('restart');assert.equal(shared.run('location.hash'),'');assert(shared.elements.get('savedPanel').classList.contains('hidden'));assert(shared.elements.get('welcome').classList.contains('hidden'));assert.equal(shared.text('counter'),'Вопрос 1 из 15');
 const invalid=boot({hash:'#result=v8-'+encodeURIComponent('<script>alert(1)</script>')});assert.match(invalid.text('storageStatus'),/повреждена/);assert.equal(invalid.text('counter'),'Вопрос 1 из 15');
 const unavailable=boot({blocked:true,clipboardFail:true});unavailable.run("answers=cases.map(()=> 'A');finish()");assert.match(unavailable.text('storageStatus'),/Не удалось сохранить/);await unavailable.click('copyImage');assert.match(unavailable.text('copyStatus'),/Скачать картинку/);
 const corrupt=boot({record:{version:8,answers:['X'],completedAt:'wrong'}});assert(corrupt.elements.get('savedPanel').classList.contains('hidden'));
 assert.equal(require('node:crypto').createHash('sha256').update(script.match(/const cases = ([\s\S]*?)const labels=/)[1].replace(/\r/g,'')).digest('hex'),'6c2a887db0322c5cc9ce0ae1da2e7a498ffd536a72561a8617ec639fbcc7ef41');
 assert(!/<script[^>]+src=|<link[^>]+href=/i.test(html));assert(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket/.test(script));
 console.log('PASS: scoring, saved result, reload, image copy/download, share link, imported isolation, restart, corrupt/blocked storage, clipboard fallback, unchanged test content, no remote dependencies/requests.');
})().catch(e=>{console.error(e);process.exitCode=1});
