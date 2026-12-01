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
 const storage=new Map(record?[['scam-test:last-result:v'+record.version,JSON.stringify(record)]]:[]),writes=[],downloads=[];
 const location={href:'https://troydiflex.github.io/scam-test/'+hash,origin:'https://troydiflex.github.io',pathname:'/scam-test/',search:'',hash,protocol:'https:'};
 const context={console,Blob,URL,Date,ClipboardItem:class {constructor(data){this.data=data;}},navigator:{clipboard:{async write(items){if(clipboardFail)throw Error();writes.push(await items[0].data['image/png']);},async writeText(t){if(clipboardFail)throw Error();writes.push(t);}}},location,history:{replaceState(){location.hash='';}},localStorage:{getItem(k){if(blocked)throw Error();return storage.get(k)||null;},setItem(k,v){if(blocked)throw Error();storage.set(k,v);}},document:{getElementById:id=>{assert(elements.has(id),id);return elements.get(id);},createElement:tag=>{const e=new Element(tag);if(tag==='a')e.click=()=>downloads.push(e.download);return e;},body:new Element(),querySelectorAll:()=>[],execCommand:()=>false},window:{scrollTo(){},addEventListener(){}},setTimeout:()=>{}};
 vm.createContext(context);vm.runInContext(script,context);
 return {context,elements,storage,writes,downloads,run:code=>vm.runInContext(code,context),click:id=>elements.get(id).click(),text:id=>elements.get(id).textContent};
}
(async()=>{
 let app=boot();assert(!app.elements.get('welcome').classList.contains('hidden'));assert(app.elements.get('quiz').classList.contains('hidden'));await app.click('start');assert(app.elements.get('welcome').classList.contains('hidden'));assert(!app.elements.get('quiz').classList.contains('hidden'));assert.equal(app.text('counter'),'Вопрос 1 из 15');assert(app.elements.get('savedPanel').classList.contains('hidden'));
 app.run('answers=cases.map(c=>c[1]);finish()');assert.equal(app.text('score'),'30/ 30');
 const record=JSON.parse(app.storage.get('scam-test:last-result:v9'));assert.equal(record.answers.length,15);
 app=boot({record});assert(!app.elements.get('savedPanel').classList.contains('hidden'));await app.click('previous');assert.equal(app.text('score'),'30/ 30');assert.match(app.text('resultOrigin'),/Прошлое/);assert.equal(JSON.parse(app.storage.get('scam-test:last-result:v9')).completedAt,record.completedAt);
 await app.click('shareResults');const link=app.writes[0];assert.match(link,/#result=v9-[ABC]{15}$/);assert.match(app.text('copyStatus'),/скопирована в буфер обмена/);assert.equal(app.elements.get('shareResults').disabled,false);
 const shared=boot({record,hash:new URL(link).hash});assert.equal(shared.text('resultOrigin'),'Чужой результат теста');assert.equal(shared.storage.get('scam-test:last-result:v9'),JSON.stringify(record));await shared.click('restart');assert.equal(shared.run('location.hash'),'');assert(shared.elements.get('savedPanel').classList.contains('hidden'));assert(shared.elements.get('welcome').classList.contains('hidden'));assert.equal(shared.text('counter'),'Вопрос 1 из 15');
 const invalid=boot({hash:'#result=v9-'+encodeURIComponent('<script>alert(1)</script>')});assert.match(invalid.text('storageStatus'),/повреждена/);assert.equal(invalid.text('counter'),'Вопрос 1 из 15');
 const unavailable=boot({blocked:true,clipboardFail:true});unavailable.run("answers=cases.map(()=> 'A');finish()");assert.match(unavailable.text('storageStatus'),/Не удалось сохранить/);await unavailable.click('shareResults');assert.equal(unavailable.elements.get('copyStatus').children[1].tag,'input');
 const corrupt=boot({record:{version:9,answers:['X'],completedAt:'wrong'}});assert(corrupt.elements.get('savedPanel').classList.contains('hidden'));
 const currentKey=app.run('cases.map(c=>c[1]).join(" ")');assert.equal(currentKey,'C B C B A A B A A A B A C A B');
 const oldAnswers='CBCBACBAACBACAB';
 const legacy=boot({hash:'#result=v8-'+oldAnswers});assert.equal(legacy.text('score'),'24/ 30');assert.equal(legacy.text('resultOrigin'),'Чужой результат теста');
 const oldRecord={version:8,answers:oldAnswers.split(''),completedAt:'2026-12-01T12:00:00.000Z'};
 const restored=boot({record:oldRecord});assert.equal(restored.text('storageStatus'),'');await restored.click('previous');assert.equal(restored.text('score'),'24/ 30');assert(!restored.text('resultOrigin').includes('ключ'));assert(!restored.text('review').includes('ключ v'));assert.equal(restored.run('cases[0][1]'),'C');assert.deepEqual(Array.from(restored.run('answers')),oldRecord.answers);assert.equal(JSON.parse(restored.storage.get('scam-test:last-result:v8')).completedAt,oldRecord.completedAt);
 const migrated=boot({record:{version:9,answers:oldAnswers.split(''),completedAt:oldRecord.completedAt,score:65}});await migrated.click('previous');assert.equal(migrated.text('score'),'24/ 30');assert.deepEqual(Array.from(migrated.run('answers')),oldRecord.answers);assert.equal(JSON.parse(migrated.storage.get('scam-test:last-result:v9')).completedAt,oldRecord.completedAt);
 const sharedV9=boot({hash:'#result=v9-'+oldAnswers});assert.equal(sharedV9.text('score'),'24/ 30');
 const exactZero=boot();exactZero.run("answers=cases.map(c=>c[1]==='A'?'C':'A');for(let i=0;i<5;i++)answers[i]=cases[i][1];finish({save:false})");assert.equal(exactZero.text('score'),'0/ 30');assert.equal(exactZero.elements.get('resultMeter').attrs['aria-valuenow'],0);assert.equal(exactZero.elements.get('resultMeter').attrs['aria-valuemax'],30);
 assert.equal(require('node:crypto').createHash('sha256').update(script.match(/const cases = ([\s\S]*?)const labels=/)[1].replace(/\r/g,'')).digest('hex'),'daf2e85e5afa65782cf7cb73aefad2017085a64652f6ac12484437da24e47028');
 assert(!/<script[^>]+src=|<link[^>]+href=/i.test(html));assert(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket/.test(script));
 const expectedRules={A:{A:2,B:-2,C:-1},B:{A:-1,B:2,C:-1},C:{A:-1,B:-1,C:2}};
 for(const [key,choices] of Object.entries(expectedRules))for(const [answer,n] of Object.entries(choices))assert.equal(app.run(`pointsFor('${answer}','${key}')`),n);
 for(const [answer,expected] of [['A',0],['B',-5],['C',0]])assert.equal(app.run(`['A','B','C'].reduce((sum,key)=>sum+5*pointsFor('${answer}',key),0)`),expected);
 const table=app.elements.get('scoringTable').children[1];assert.deepEqual(table.children.map(row=>row.children.slice(1).map(td=>td.textContent)),[['+2','−2','−1'],['−1','+2','−1'],['−1','−1','+2']]);
 for(const [answer,expected] of [['A',6],['B',-7],['C',-6]]){
   const fixed=boot();fixed.run(`answers=cases.map(()=>'${answer}');finish({save:false})`);assert.equal(fixed.text('score'),String(expected).replace('-','−')+'/ 30');assert(!fixed.text('verdictTitle').includes('Слишком хорошо'));assert(!fixed.text('verdictText').includes('Большинство ситуаций ты оценил верно'));
 }
 const lowest=boot();lowest.run("answers=cases.map(c=>c[1]==='B'?'A':'B');finish({save:false})");assert.equal(lowest.text('score'),'−22/ 30');assert.equal(lowest.elements.get('resultMeter').attrs['aria-valuemin'],-22);assert.equal(lowest.elements.get('resultMeter').attrs['aria-valuenow'],-22);assert.equal(lowest.elements.get('resultFill').style.width,'0%');
 const zero=boot();zero.run("answers=cases.map(c=>c[1]==='A'?'B':c[1]==='B'?'B':'A');finish({save:false})");assert.equal(zero.text('score'),'−7/ 30');
 const worst=boot();worst.run("answers=cases.map(c=>c[1]==='A'?'B':'A');finish()");assert.equal(worst.text('score'),'−22/ 30');
 assert.equal(app.run('assess(analyseAnswers(cases.map(c=>c[1]))).title'),'А вы случайно не мошенник?');
 const firstReview=app.elements.get('review').children[0];assert.equal(firstReview.children.length,4);assert.equal(firstReview.children[2].children.length,1);assert.equal(firstReview.children[0].children[1].textContent,'✓ Верно · +2');assert.equal(firstReview.children[2].children[0].dataset.tone,'good');assert.equal(firstReview.children[3].tag,'details');assert.equal(firstReview.children[3].children[2].tag,'details');assert(!firstReview.children[3].open);assert(!firstReview.children[3].children[2].open);
 const mixed=boot();mixed.run("answers=cases.map(c=>c[1]);for(const i of [0,1,2,3,12])answers[i]='A';finish({save:false})");assert.equal(mixed.text('score'),'15/ 30');
 const cards=mixed.elements.get('stats').children;assert.deepEqual(cards.map(x=>x.children[0].textContent),['0','2','0','0','3','0']);assert.equal(cards[0].dataset.active,'false');assert.equal(cards[1].dataset.active,'true');assert.match(cards[4].children[1].textContent,/Заподозрил скам/);assert.deepEqual(cards[4].children[2].children.map(x=>x.href),['#review-1','#review-3','#review-13']);
 const mixedReview=mixed.elements.get('review').children;assert.equal(mixedReview[0].id,'review-1');assert.equal(mixedReview[0].children[2].children.length,2);assert.equal(mixedReview[0].children[2].children[0].dataset.tone,'bad');assert.equal(mixedReview[0].children[2].children[1].dataset.tone,'good');assert.equal(mixedReview[4].children[2].children.length,1);
 let displayedSum=0;for(const row of mixedReview){const badge=row.children[0].children[1].textContent;displayedSum+=Number(badge.match(/([+−-]?\d+)$/)[1].replace('−','-'));}assert.equal(displayedSum,15);assert.equal(displayedSum+mixed.run('START_POINTS'),15);assert.equal(mixed.text('startingPoints'),'Старт: 0 баллов. Отрицательный результат допустим.');
 const risky=boot();risky.run("answers=cases.map(c=>c[1]);answers[4]='B';answers[0]='B';finish({save:false})");assert.match(risky.elements.get('review').children[4].children[0].children[1].textContent,/Штраф · −2/);assert.match(risky.elements.get('review').children[0].children[0].children[1].textContent,/Штраф · −1/);
 const cautious=boot();cautious.run("answers=cases.map(c=>c[1]);answers[1]='A';finish({save:false})");assert.match(cautious.elements.get('review').children[1].children[0].children[1].textContent,/Штраф · −1/);
 const uncertain=legacy.elements.get('review').children[5];assert.equal(uncertain.children[2].children[0].dataset.tone,'bad');
 const personal=boot();personal.run("answers=cases.map(c=>c[1]);for(const i of [0,2])answers[i]='B';for(const i of [6,12,14])answers[i]='A';finish({save:false})");assert.equal(personal.text('score'),'15/ 30');assert.equal(personal.text('verdictTitle'),'Есть что перепроверить');assert.equal(personal.text('verdictInsight'),'');assert(!personal.text('verdictText').includes('Радар'));
 const commentAudit=app.run(`(()=>{
   const positions={A:[],B:[],C:[]};cases.forEach((c,i)=>positions[c[1]].push(i));
   const patterns=new Set(),styles=new Set();let checked=0,maxLength=0;
   function check(ok,message){if(!ok)throw Error(message);}
   for(let m=0;m<=positions.A.length;m++)for(let sd=0;sd<=positions.A.length-m;sd++)
   for(let r=0;r<=positions.B.length;r++)for(let ld=0;ld<=positions.B.length-r;ld++)
   for(let ca=0;ca<=positions.C.length;ca++)for(let tr=0;tr<=positions.C.length-ca;tr++){
     const given=cases.map(c=>c[1]);
     positions.A.slice(0,m).forEach(i=>given[i]='B');positions.A.slice(m,m+sd).forEach(i=>given[i]='C');
     positions.B.slice(0,r).forEach(i=>given[i]='A');positions.B.slice(r,r+ld).forEach(i=>given[i]='C');
     positions.C.slice(0,ca).forEach(i=>given[i]='A');positions.C.slice(ca,ca+tr).forEach(i=>given[i]='B');
     const profile=analyseAnswers(given),expected={miss:m,reject:r,scamDoubt:sd,legitDoubt:ld,cautious:ca,trusting:tr};
     check(JSON.stringify(profile.counts)===JSON.stringify(expected),'Profile categories disagree');
     const correct=cases.length-m-r-sd-ld-ca-tr;
     check(profile.match===correct,'Exact answer count disagrees');
     check(profile.points===correct*2-m*2-r-sd-ld-ca-tr,'Score disagrees with independent ledger');check(profile.score===profile.points,'Start offset disagrees');check(profile.score>=-22&&profile.score<=30,'Display score out of range');
     const comment=assess(profile),active=Object.keys(expected).filter(id=>expected[id]>0).sort();
     check(JSON.stringify([...comment.considered].sort())===JSON.stringify(active),'A behavior was not considered');
     const text=comment.title+' '+comment.description+' '+comment.insight;
     check(text.length<320,'Comment too long');check(comment.insight==='','Statistics repeated under the verdict');check(!/радар|фильтр|режим|настройк/i.test(text),'Vague metaphor');check(comment.focus.every(id=>expected[id]>0),'Comment focuses on an absent behavior');check(!/undefined|null|NaN|v9|ключ v|ключ теста|сервер/.test(text),'Technical or invalid text: '+text);
     if(!m)check(!/предложени[ей] показал[а-я]+ легальн|доверие рискованным/.test(text),'Invented trust in a scam');
     if(!m&&!tr)check(!text.includes('штраф'),'Invented a penalty');
     if(!r)check(!/[Лл]ожн(ая тревога|ые тревоги)/.test(text),'Invented a false alarm');
     if(correct<=cases.length/2)check(comment.style!=='strong'&&comment.style!=='perfect'&&!comment.style.startsWith('single-'),'Low accuracy praised as expertise');
     patterns.add(Object.values(expected).map(n=>n>0?'1':'0').join(''));styles.add(comment.style);maxLength=Math.max(maxLength,text.length);checked++;
   }
   return {checked,patterns:patterns.size,styles:[...styles],maxLength};
 })()`);
 assert.equal(commentAudit.checked,7560);assert.equal(commentAudit.patterns,64);assert(commentAudit.styles.includes('perfect'));assert(commentAudit.styles.includes('opposite-errors'));assert(commentAudit.styles.includes('needs-work'));assert(commentAudit.styles.includes('strong'));
 console.log('PASS: '+commentAudit.checked+' count profiles, '+commentAudit.patterns+' behavior combinations, '+commentAudit.styles.length+' comment styles; max '+commentAudit.maxLength+' characters.');
 assert(!html.includes('Подробнее о результате'));assert(!html.includes('Уверенный ответ при нехватке данных'));assert(!html.includes('class="privacy-note"'));assert(!html.includes('ключ v'));assert(!html.includes('приватном режиме'));
 assert(!html.includes('id="copyImage"'));assert(!html.includes('id="downloadImage"'));assert(!html.includes('id="copy"'));
 const native=boot();native.run('answers=cases.map(c=>c[1]);finish({save:false})');const nativeCalls=[];native.context.navigator.share=async value=>nativeCalls.push(value);await native.click('shareResults');assert.equal(nativeCalls.length,1);assert.match(nativeCalls[0].url,/#result=v9-[ABC]{15}$/);assert.equal(native.writes.length,0);
 native.context.navigator.share=async()=>{const e=Error('cancelled');e.name='AbortError';throw e;};await native.click('shareResults');assert.equal(native.writes.length,0);assert.equal(native.text('copyStatus'),'');
 console.log('PASS: scoring, saved result, reload, native sharing, share link, imported isolation, restart, corrupt/blocked storage, clipboard fallback, expected test content, no remote dependencies/requests.');
})().catch(e=>{console.error(e);process.exitCode=1});
