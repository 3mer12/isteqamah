(function(){
'use strict';
var CFG=window.APP_CONFIG||{};
var PEOPLE={hamoud:'حمود',abdulrahman:'عبدالرحمن',yahya:'يحيى',sulaiman:'سليمان'};
var PKEYS=['hamoud','abdulrahman','yahya','sulaiman'];
// من يتابع مهام من: عبدالرحمن←حمود←سليمان←يحيى←عبدالرحمن
var FOLLOWS={abdulrahman:'hamoud',hamoud:'sulaiman',sulaiman:'yahya',yahya:'abdulrahman'};
var CLEANERS={
  faris:{name:'فاربس',floors:'القبو والطابق الأرضي',color:'teal'},
  mustafa:{name:'مصطفى',floors:'الطابق الأول والثاني',color:'amber'},
  zaid:{name:'زيد',floors:'الطابق الثالث والرابع',color:'plum'}
};
var CKEYS=['faris','mustafa','zaid'];
var DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
var MONTHS=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
var PAGES=[['home','الرئيسية'],['supplies','النواقص'],['warnings','الإنذارات'],['tasks','المهام']];
var STATUS=[['ok','متوفر'],['low','قارب على النفاد'],['out','نفد']];

var AR='٠١٢٣٤٥٦٧٨٩';
function ar(s){return String(s).replace(/\d/g,function(d){return AR[d]})}
function pad(n){return n<10?'0'+n:''+n}
function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function addDays(d,n){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n)}
function weekStart(d){return addDays(d,-d.getDay())}
function fmtTime(ts){var d=new Date(Number(ts)),h=d.getHours(),m=d.getMinutes(),s=h>=12?'م':'ص';h=h%12||12;return ar(h+':'+pad(m))+' '+s}
function fmtDateIso(s){var p=s.split('-');return ar(parseInt(p[2],10))+' '+MONTHS[parseInt(p[1],10)-1]+' '+ar(p[0])}
function el(tag,props){
  var e=document.createElement(tag);
  props=props||{};
  for(var k in props){var v=props[k];if(v==null||v===false)continue;
    if(k==='class')e.className=v;else if(k==='text')e.textContent=v;
    else if(k.slice(0,2)==='on')e.addEventListener(k.slice(2),v);
    else if(k==='style')e.style.cssText=v;
    else e.setAttribute(k,v===true?'':v);}
  for(var i=2;i<arguments.length;i++)add(e,arguments[i]);
  return e;
}
function add(e,c){
  if(c==null||c===false)return;
  if(Array.isArray(c)){c.forEach(function(x){add(e,x)});return}
  e.appendChild(c.nodeType?c:document.createTextNode(String(c)));
}

var today=new Date();
var curWeek=iso(weekStart(today));
var st={
  sb:null,ready:false,who:null,
  tasks:[],supplies:[],warnings:[],checks:{},
  loaded:{tasks:false,supplies:false,warnings:false},
  noAccess:false,
  page:'home',viewWeek:curWeek,viewPerson:null,
  edit:false,confirm:null,wform:null,dirty:false,
  login:{who:'hamoud',mode:'login',msg:'',busy:false}
};
var main=document.getElementById('main'),nav=document.getElementById('nav'),whoBtn=document.getElementById('whoBtn');
var weeksLoaded={},queues={},rtChannel=null,poll=null,rtTimers={};

function toast(m){var t=el('div',{class:'toast',text:m});document.body.appendChild(t);setTimeout(function(){t.remove()},2800)}
function dbErr(e){console.error(e);toast('تعذّر الحفظ، حاول مرة أخرى')}
function emailOf(k){return k+'@'+(CFG.EMAIL_DOMAIN||'isteqamah-team.com')}
function keyOfEmail(e){var k=String(e||'').split('@')[0].toLowerCase();return PEOPLE[k]?k:null}

/* ---------- rendering ---------- */
function render(){
  var a=document.activeElement;
  if(a&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA'||a.tagName==='SELECT')&&main.contains(a)){st.dirty=true;return}
  st.dirty=false;
  main.textContent='';
  if(!CFG.SUPABASE_URL||!CFG.SUPABASE_ANON_KEY){
    nav.classList.add('hidden');whoBtn.classList.add('hidden');
    main.appendChild(el('div',{class:'banner err',text:'الموقع غير مُعدّ بعد: ضع SUPABASE_URL و SUPABASE_ANON_KEY في ملف config.js (التفاصيل في README.md).'}));
    return;
  }
  if(!st.ready){main.appendChild(el('div',{class:'empty',text:'جاري التحميل…'}));return}
  if(!st.who){nav.classList.add('hidden');whoBtn.classList.add('hidden');main.appendChild(pageLogin());return}
  nav.classList.remove('hidden');whoBtn.classList.remove('hidden');
  whoBtn.textContent='خروج — '+PEOPLE[st.who];
  renderNav();
  if(st.noAccess)main.appendChild(accessBanner());
  var fn={home:pageHome,supplies:pageSupplies,warnings:pageWarnings,tasks:pageTasks}[st.page]||pageHome;
  main.appendChild(fn());
}
document.addEventListener('focusout',function(){setTimeout(function(){if(st.dirty)render()},60)});
function renderNav(){
  nav.textContent='';
  PAGES.forEach(function(p,i){
    nav.appendChild(el('button',{class:st.page===p[0]?'on':'',onclick:function(){go(p[0])}},el('b',{text:ar(i+1)}),p[1]));
  });
}
function go(p){if(location.hash!=='#'+p)location.hash=p;else{st.page=p;render()}window.scrollTo(0,0)}
function fromHash(){var h=location.hash.replace('#','');st.page=PAGES.some(function(p){return p[0]===h})?h:'home';render()}
window.addEventListener('hashchange',fromHash);

/* ---------- login ---------- */
function pageLogin(){
  var L=st.login,create=L.mode==='create';
  var names=el('div',{class:'names'});
  PKEYS.forEach(function(k){names.appendChild(el('button',{type:'button',class:L.who===k?'on':'',text:PEOPLE[k],onclick:function(){L.who=k;L.msg='';render()}}))});
  var pw=el('input',{type:'password',id:'pw',required:true,minlength:create?'8':null,autocomplete:create?'new-password':'current-password',placeholder:create?'اختر كلمة مرور (٨ أحرف على الأقل)':'كلمة المرور'});
  var pw2=el('input',{type:'password',id:'pw2',required:true,autocomplete:'new-password',placeholder:'أعد كتابة كلمة المرور'});
  var code=el('input',{type:'password',id:'tc',required:true,autocomplete:'off',placeholder:'رمز الفريق (يعطيك إياه عامر)'});
  var form=el('form',{class:'card login',onsubmit:function(e){e.preventDefault();submitLogin(pw.value,create?pw2.value:null,create?code.value:null)}},
    el('h1',{text:'تسجيل الدخول'}),
    el('div',{class:'small',style:'text-align:center',text:'اختر اسمك'}),
    names,
    el('div',{class:'mode'},
      el('button',{type:'button',class:create?'':'on',text:'دخول',onclick:function(){L.mode='login';L.msg='';render()}}),
      el('button',{type:'button',class:create?'on':'',text:'أول مرة؟ أنشئ كلمة المرور',onclick:function(){L.mode='create';L.msg='';render()}})),
    // حقل اسم المستخدم المخفي ليتعرّف مدير كلمات المرور في المتصفح على الحساب ويحفظه تلقائيًا
    el('input',{type:'text',name:'username',autocomplete:'username',value:L.who,readonly:true,tabindex:'-1','aria-hidden':'true',style:'position:absolute;opacity:0;height:0;width:0;pointer-events:none'}),
    el('label',{for:'pw',text:'كلمة المرور'}),pw,
    create?[el('label',{for:'pw2',text:'تأكيد كلمة المرور'}),pw2,el('label',{for:'tc',text:'رمز الفريق'}),code]:null,
    el('button',{class:'btn pri',type:'submit',disabled:L.busy,text:L.busy?'لحظة…':(create?'إنشاء الحساب والدخول':'دخول')}),
    el('div',{class:'err',text:L.msg}));
  return form;
}
async function submitLogin(p1,p2,tcode){
  var L=st.login;L.msg='';
  if(L.mode==='create'){
    if(p1.length<8){L.msg='كلمة المرور لازم ٨ أحرف على الأقل.';render();return}
    if(p1!==p2){L.msg='كلمتا المرور غير متطابقتين.';render();return}
    if(!tcode.trim()){L.msg='اكتب رمز الفريق.';render();return}
  }
  L.busy=true;render();
  try{
    var r;
    if(L.mode==='create'){
      r=await st.sb.auth.signUp({email:emailOf(L.who),password:p1,options:{data:{team_code:tcode.trim()}}});
      if(r.error){
        var m=String(r.error.message||'');
        L.msg=/already|registered/i.test(m)?'هذا الاسم له حساب بالفعل. اضغط «دخول» وأدخل كلمة مرورك.':(/password/i.test(m)?'كلمة المرور ضعيفة، جرّب كلمة أطول.':'تعذّر إنشاء الحساب: '+m);
      }else if(!r.data.session){
        L.msg='تم إنشاء الحساب لكن الدخول لم يفتح. لازم صاحب الموقع يعطّل «Confirm email» في Supabase.';
      }
    }else{
      r=await st.sb.auth.signInWithPassword({email:emailOf(L.who),password:p1});
      if(r.error){
        L.msg=/invalid/i.test(String(r.error.message))?'كلمة المرور غير صحيحة. وإن كانت أول مرة فاضغط «أول مرة؟ أنشئ كلمة المرور».':'تعذّر الدخول: '+r.error.message;
      }
    }
  }catch(e){console.error(e);L.msg='تعذّر الاتصال بالخادم، تحقق من الإنترنت.'}
  L.busy=false;render();
}
function accessBanner(){
  var codeIn=el('input',{type:'password',placeholder:'رمز الفريق',autocomplete:'off'});
  return el('div',{class:'banner err'},
    el('div',{text:'لا توجد بيانات تظهر لحسابك. غالبًا رمز الفريق غير صحيح (أو لم تُشغَّل قاعدة البيانات بعد).'}),
    el('div',{class:'row',style:'margin-top:8px'},el('div',{class:'grow'},codeIn),
      el('button',{class:'btn pri',text:'تحديث الرمز',onclick:async function(){
        if(!codeIn.value.trim())return;
        var r=await st.sb.auth.updateUser({data:{team_code:codeIn.value.trim()}});
        if(r.error){toast('تعذّر تحديث الرمز');return}
        await st.sb.auth.refreshSession();await loadAll();
      }})));
}
whoBtn.addEventListener('click',async function(){
  if(st.sb)await st.sb.auth.signOut();
});

/* ---------- helpers ---------- */
function checkedOn(taskId,week,date){var c=st.checks[taskId+'__'+week];return c&&c.days&&c.days[date]||null}
function personTasks(p){return p==='all'?st.tasks.slice():st.tasks.filter(function(t){return t.owner===p})}
function groupTasks(list,all){
  var m={},arr=[];
  list.forEach(function(t){
    var z=t.zone||'custom',k=(t.owner||'')+'|'+z;
    if(!m[k]){m[k]={id:z,owner:t.owner,title:t.zoneTitle||'مهام إضافية',floor:t.floor||'',cleaner:t.cleaner||'',items:[],min:t.order};arr.push(m[k])}
    m[k].items.push(t);if(t.order<m[k].min)m[k].min=t.order;
  });
  arr.forEach(function(g){g.items.sort(function(a,b){return a.order-b.order})});
  var rk={faris:1,mustafa:2,zaid:3};
  arr.sort(function(a,b){return all?((rk[a.cleaner]||9)-(rk[b.cleaner]||9))||(a.min-b.min):a.min-b.min});
  return arr;
}
function progressToday(p){
  var list=personTasks(p),d=iso(today),n=0;
  list.forEach(function(t){if(checkedOn(t.id,curWeek,d))n++});
  return {done:n,total:list.length};
}

/* ---------- page 1 ---------- */
function pageHome(){
  var root=el('div');
  root.appendChild(el('h1',{text:'متابعة عمّال النظافة'}));
  root.appendChild(el('p',{class:'lead',text:'يتتبّع حمود وعبدالرحمن ويحيى وسليمان عمّال النظافة في مبنى الشركة. الشركة فيها ٥ طوابق.'}));
  root.appendChild(el('h2',{text:'من ينظّف أي طابق'}));
  var g=el('div',{class:'grid3'});
  CKEYS.forEach(function(k){
    var c=CLEANERS[k],n=st.warnings.filter(function(w){return w.cleaner===k}).length;
    g.appendChild(el('div',{class:'card cl '+c.color},
      el('h3',{text:c.name}),
      el('p',{text:'ينظّف '+c.floors}),
      el('p',{class:'small'},'الإنذارات: '+ar(n)+' ',el('button',{class:'del',text:'عرض',onclick:function(){go('warnings')}}))));
  });
  root.appendChild(g);
  root.appendChild(el('h2',{text:'تقسيم المهام بين الأربعة'}));
  var g4=el('div',{class:'grid4'});
  PKEYS.forEach(function(p){
    var groups=groupTasks(personTasks(p)),pr=progressToday(p);
    var ul=el('ul');
    groups.forEach(function(gr){
      var c=CLEANERS[gr.cleaner];
      var shortTitle=gr.title.length>46?gr.title.slice(0,44)+'…':gr.title;
      ul.appendChild(el('li',{text:(c?c.name+': ':'')+shortTitle}));
    });
    if(!groups.length)ul.appendChild(el('li',{text:st.loaded.tasks?'لا مهام':'جاري التحميل…'}));
    var pct=pr.total?Math.round(pr.done*100/pr.total):0;
    g4.appendChild(el('div',{class:'card person'},
      el('h3',{},PEOPLE[p],st.who===p?el('span',{class:'pill mine',text:'أنت'}):null,FOLLOWS[st.who]===p?el('span',{class:'pill fol',text:'تتابعه'}):null),
      ul,
      el('div',{class:'small',text:'اليوم: '+ar(pr.done)+' من '+ar(pr.total)}),
      el('div',{class:'bar'},el('i',{style:'width:'+pct+'%'})),
      el('button',{class:'btn',style:'margin-top:8px',text:'افتح مهامه',onclick:function(){st.viewPerson=p;go('tasks')}})));
  });
  root.appendChild(g4);
  root.appendChild(el('h2',{text:'من يتابع مهام من'}));
  var ch=el('div',{class:'chain'});
  ['abdulrahman','hamoud','sulaiman','yahya'].forEach(function(p){
    ch.appendChild(el('span',{},el('b',{text:PEOPLE[p]}),' يتابع مهام '+PEOPLE[FOLLOWS[p]]));
  });
  root.appendChild(ch);
  root.appendChild(el('p',{class:'small',text:'الأربعة يرون كل شيء في الموقع، وما يُعلَّم يظهر للجميع مباشرة.'}));
  return root;
}

/* ---------- page 2: supplies ---------- */
function pageSupplies(){
  var root=el('div');
  root.appendChild(el('h1',{text:'متابعة النواقص'}));
  root.appendChild(el('p',{class:'lead',text:'المناديل والقهوة والأكواب، ويمكنك إضافة أي منتج جديد.'}));
  var list=st.supplies.slice().sort(function(a,b){return (a.order||0)-(b.order||0)});
  var cnt={ok:0,low:0,out:0};list.forEach(function(s){cnt[s.status||'ok']++});
  root.appendChild(el('div',{class:'sumrow'},
    el('div',{},el('b',{class:'tag-out',text:ar(cnt.out)}),'نفد'),
    el('div',{},el('b',{class:'tag-low',text:ar(cnt.low)}),'قارب على النفاد'),
    el('div',{},el('b',{class:'tag-ok',text:ar(cnt.ok)}),'متوفر')));
  var nameIn=el('input',{type:'text',placeholder:'اسم المنتج (مثال: صابون، معطر)',maxlength:'60'});
  var noteIn=el('input',{type:'text',placeholder:'ملاحظة أو الكمية المطلوبة (اختياري)',maxlength:'120'});
  var addBtn=el('button',{class:'btn pri',text:'إضافة منتج',onclick:function(){
    var n=nameIn.value.trim();if(!n){nameIn.focus();return}
    var note=noteIn.value.trim();nameIn.value='';noteIn.value='';
    write('supplies',function(){return st.sb.from('supplies').insert({name:n,note:note,status:'ok',by_user:st.who,ts:Date.now(),ord:Date.now()})});
  }});
  root.appendChild(el('div',{class:'card',style:'margin-bottom:14px'},el('b',{text:'إضافة منتج جديد'}),
    el('div',{class:'row',style:'margin-top:8px'},el('div',{class:'grow'},nameIn),el('div',{class:'grow'},noteIn),addBtn)));
  var wrap=el('div',{class:'sup'});
  if(!list.length)wrap.appendChild(el('div',{class:'empty',text:st.loaded.supplies?'لا توجد منتجات بعد':'جاري التحميل…'}));
  list.forEach(function(s){
    var seg=el('div',{class:'seg'});
    STATUS.forEach(function(x){
      seg.appendChild(el('button',{class:(s.status||'ok')===x[0]?'on '+x[0]:'',text:x[1],onclick:function(){
        if((s.status||'ok')===x[0])return;
        s.status=x[0];render();
        write('supplies',function(){return st.sb.from('supplies').update({status:x[0],by_user:st.who,ts:Date.now()}).eq('id',s.id)});
      }}));
    });
    var note=el('input',{type:'text',value:s.note||'',placeholder:'ملاحظة / الكمية المطلوبة',maxlength:'120',onchange:function(e){
      var v=e.target.value.trim();if(v===(s.note||''))return;
      write('supplies',function(){return st.sb.from('supplies').update({note:v,by_user:st.who,ts:Date.now()}).eq('id',s.id)});
    }});
    var isC=st.confirm==='s'+s.id;
    var del=el('button',{class:isC?'btn warn':'del',text:isC?'تأكيد الحذف':'حذف',onclick:function(){
      if(!isC){st.confirm='s'+s.id;render();return}
      st.confirm=null;write('supplies',function(){return st.sb.from('supplies').delete().eq('id',s.id)});
    }});
    var last=s.ts?'آخر تحديث: '+fmtDateIso(iso(new Date(Number(s.ts))))+' '+fmtTime(s.ts)+(s.by&&PEOPLE[s.by]?' — '+PEOPLE[s.by]:''):'';
    wrap.appendChild(el('div',{class:'card item'},
      el('div',{class:'head'},el('h3',{text:s.name||''}),del),seg,note,el('div',{class:'small',text:last})));
  });
  root.appendChild(wrap);
  return root;
}

/* ---------- page 3: warnings ---------- */
function compress(file){
  return new Promise(function(res,rej){
    var url=URL.createObjectURL(file),img=new Image();
    img.onload=function(){
      URL.revokeObjectURL(url);
      var max=720,q=0.6,out='';
      for(var i=0;i<7;i++){
        var sc=Math.min(1,max/Math.max(img.width,img.height));
        var c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*sc));c.height=Math.max(1,Math.round(img.height*sc));
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        out=c.toDataURL('image/jpeg',q);
        if(out.length<=90000)break;
        max=Math.round(max*0.82);q=Math.max(0.35,q-0.06);
      }
      if(out.length>140000)rej(new Error('big'));else res(out);
    };
    img.onerror=function(){URL.revokeObjectURL(url);rej(new Error('img'))};
    img.src=url;
  });
}
function lightbox(src){
  var lb=el('div',{class:'lb',onclick:function(){lb.remove()}},el('img',{src:src,alt:''}));
  document.body.appendChild(lb);
}
function pageWarnings(){
  var root=el('div');
  root.appendChild(el('h1',{text:'الإنذارات'}));
  root.appendChild(el('p',{class:'lead',text:'سجّل إنذارات فاربس ومصطفى وزيد مع صور توضّح السبب.'}));
  CKEYS.forEach(function(k){
    var c=CLEANERS[k];
    var list=st.warnings.filter(function(w){return w.cleaner===k}).sort(function(a,b){return (b.date||'').localeCompare(a.date||'')||(b.ts||0)-(a.ts||0)});
    var card=el('div',{class:'card '+c.color,style:'margin-top:14px'});
    card.appendChild(el('div',{class:'wh'},el('div',{class:'av',text:c.name[0]}),
      el('div',{},el('h3',{text:c.name}),el('div',{class:'small',text:c.floors})),
      el('div',{class:'cnt'},ar(list.length),el('small',{text:'إنذار'}))));
    var f=st.wform&&st.wform.cleaner===k?st.wform:null;
    if(!f){
      card.appendChild(el('div',{style:'margin-top:12px'},el('button',{class:'btn pri',text:'＋ إضافة إنذار',onclick:function(){st.wform={cleaner:k,date:iso(today),reason:'',photos:[],busy:false};render()}})));
    }else{
      var thumbs=el('div',{class:'thumbs'});
      f.photos.forEach(function(p,i){
        thumbs.appendChild(el('div',{class:'x'},el('img',{src:p,alt:'',onclick:function(){lightbox(p)}}),el('button',{text:'×','aria-label':'إزالة الصورة',onclick:function(){f.photos.splice(i,1);render()}})));
      });
      var file=el('input',{type:'file',accept:'image/*',multiple:true,style:'display:none',onchange:function(e){
        var files=Array.prototype.slice.call(e.target.files).slice(0,3-f.photos.length);
        if(!files.length){toast('الحد الأقصى ٣ صور');return}
        f.busy=true;render();
        Promise.all(files.map(function(x){return compress(x).catch(function(){return null})})).then(function(r){
          r.forEach(function(x){if(x&&f.photos.length<3)f.photos.push(x)});
          if(r.some(function(x){return !x}))toast('تعذّر قراءة بعض الصور');
          f.busy=false;render();
        });
      }});
      var dIn=el('input',{type:'date',value:f.date,oninput:function(e){f.date=e.target.value}});
      var rIn=el('textarea',{placeholder:'سبب الإنذار',maxlength:'600',oninput:function(e){f.reason=e.target.value}});rIn.value=f.reason;
      card.appendChild(el('div',{class:'addtask'},
        el('label',{class:'small',text:'التاريخ'}),dIn,
        el('label',{class:'small',text:'السبب'}),rIn,
        el('div',{class:'row'},el('button',{class:'btn',text:f.busy?'جاري تجهيز الصور…':'📷 إرفاق صور ('+ar(f.photos.length)+'/٣)',disabled:f.busy||f.photos.length>=3,onclick:function(){file.click()}}),file),
        thumbs,
        el('div',{class:'row'},
          el('button',{class:'btn pri',text:'حفظ الإنذار',disabled:f.busy,onclick:function(){
            if(!f.reason.trim()&&!f.photos.length){toast('اكتب السبب أو أرفق صورة');return}
            var row={cleaner:k,date:f.date||iso(today),reason:f.reason.trim(),photos:f.photos,by_user:st.who,ts:Date.now()};
            st.wform=null;render();
            write('warnings',function(){return st.sb.from('warnings').insert(row)});
          }}),
          el('button',{class:'btn ghost',text:'إلغاء',onclick:function(){st.wform=null;render()}}))));
    }
    var wl=el('div',{class:'wlist'});
    list.forEach(function(w){
      var th=el('div',{class:'thumbs'}),n=0;
      (w.photos||[]).forEach(function(p){if(typeof p==='string'&&p.indexOf('data:image/')===0){n++;th.appendChild(el('img',{src:p,alt:'صورة الإنذار',onclick:function(){lightbox(p)}}))}});
      var isC=st.confirm==='w'+w.id;
      wl.appendChild(el('div',{class:'warn'},
        el('div',{class:'row',style:'justify-content:space-between'},
          el('span',{class:'d',text:w.date?fmtDateIso(w.date):''}),
          el('button',{class:isC?'btn warn':'del',text:isC?'تأكيد الحذف':'حذف',onclick:function(){
            if(!isC){st.confirm='w'+w.id;render();return}
            st.confirm=null;write('warnings',function(){return st.sb.from('warnings').delete().eq('id',w.id)});
          }})),
        w.reason?el('div',{text:w.reason,style:'white-space:pre-wrap'}):null,
        n?th:null,
        el('div',{class:'small',text:w.by&&PEOPLE[w.by]?'سجّله: '+PEOPLE[w.by]:''})));
    });
    if(!list.length)wl.appendChild(el('div',{class:'small',text:st.loaded.warnings?'لا توجد إنذارات.':'جاري التحميل…'}));
    card.appendChild(wl);
    root.appendChild(card);
  });
  return root;
}

/* ---------- page 4: tasks ---------- */
function toggleCheck(task,week,date){
  var key=task.id+'__'+week,cur=st.checks[key],days={};
  if(cur&&cur.days)Object.keys(cur.days).forEach(function(d){days[d]=cur.days[d]});
  var removing=!!days[date];
  if(removing)delete days[date];else days[date]={by:st.who,ts:Date.now()};
  st.checks[key]={days:days};render();
  write('checks',function(){
    var t=st.sb.from('checks');
    return removing?t.delete().eq('task_id',task.id).eq('day',date)
      :t.upsert({task_id:task.id,day:date,by_user:st.who,ts:Date.now()},{onConflict:'task_id,day'});
  });
}
function pageTasks(){
  var root=el('div');
  var p=st.viewPerson||'all';
  root.appendChild(el('h1',{text:'المهام اليومية'}));
  root.appendChild(el('p',{class:'lead',text:'اضغط على المربع ليُعلَّم «تم» ويُسجَّل الوقت والتاريخ تلقائيًا. اضغط مرة أخرى للتراجع.'}));
  var tabs=el('div',{class:'tabs'});
  tabs.appendChild(el('button',{class:p==='all'?'on':'',onclick:function(){st.viewPerson='all';st.edit=false;render()}},'الكل'));
  PKEYS.forEach(function(k){
    tabs.appendChild(el('button',{class:k===p?'on':'',onclick:function(){st.viewPerson=k;st.edit=false;render()}},PEOPLE[k],
      st.who===k?el('span',{class:'pill',text:'مهامي'}):(FOLLOWS[st.who]===k?el('span',{class:'pill',text:'أتابعه'}):null)));
  });
  root.appendChild(tabs);
  var ws=new Date(st.viewWeek+'T00:00:00'),we=addDays(ws,6);
  var label=ar(ws.getDate())+' '+MONTHS[ws.getMonth()]+' – '+ar(we.getDate())+' '+MONTHS[we.getMonth()]+' '+ar(we.getFullYear());
  root.appendChild(el('div',{class:'weekbar'},
    el('button',{class:'btn',text:'الأسبوع السابق',onclick:function(){setWeek(iso(addDays(ws,-7)))}}),
    el('div',{class:'lbl',text:label}),
    el('button',{class:'btn',text:'الأسبوع التالي',onclick:function(){setWeek(iso(addDays(ws,7)))}})));
  if(st.viewWeek!==curWeek)root.appendChild(el('div',{style:'margin:-4px 0 10px'},el('button',{class:'btn ghost',text:'العودة إلى هذا الأسبوع',onclick:function(){setWeek(curWeek)}})));
  var pr=progressToday(p);
  root.appendChild(el('div',{class:'small',style:'margin-bottom:8px',text:(p==='all'?'كل المهام':'مهام '+PEOPLE[p])+' — تم اليوم: '+ar(pr.done)+' من '+ar(pr.total)}));
  var groups=groupTasks(personTasks(p),p==='all');
  if(!groups.length){
    root.appendChild(el('div',{class:'empty card',text:st.loaded.tasks?'لا توجد مهام لهذا الشخص.':'جاري تحميل المهام…'}));
  }else{
    var thead=el('tr',{},el('th',{class:'t',text:'المهمة'}));
    for(var i=0;i<7;i++){
      var d=addDays(ws,i);
      thead.appendChild(el('th',{class:iso(d)===iso(today)?'today':''},DAYS[i],el('small',{text:ar(d.getDate())+'/'+ar(d.getMonth()+1)})));
    }
    var tbody=el('tbody');
    groups.forEach(function(g){
      var c=CLEANERS[g.cleaner];
      tbody.appendChild(el('tr',{class:'zh '+(c?c.color:'')},el('td',{colspan:'8'},
        el('div',{class:'zhin'},c?el('span',{class:'chip '+c.color,text:c.name+' · '+g.floor}):(g.floor?el('span',{class:'chip neutral',text:g.floor}):null),' ',g.title,p==='all'&&PEOPLE[g.owner]?el('span',{class:'small',text:' — '+PEOPLE[g.owner]}):null))));
      g.items.forEach(function(t){
        var isC=st.confirm==='t'+t.id;
        var tr=el('tr');
        tr.appendChild(el('td',{class:'t'},t.text,st.edit?el('div',{},el('button',{class:isC?'btn warn':'del',text:isC?'تأكيد الحذف':'حذف المهمة',onclick:function(){
          if(!isC){st.confirm='t'+t.id;render();return}
          st.confirm=null;write('tasks',function(){return st.sb.from('tasks').delete().eq('id',t.id)});
        }})):null));
        for(var j=0;j<7;j++){
          (function(j){
            var dt=iso(addDays(ws,j)),ck=checkedOn(t.id,st.viewWeek,dt);
            var b=el('button',{class:'chk'+(ck?' on':''),'aria-pressed':ck?'true':'false',
              'aria-label':t.text+' — '+DAYS[j],title:ck&&ck.by&&PEOPLE[ck.by]?'بواسطة '+PEOPLE[ck.by]:'',
              onclick:function(){toggleCheck(t,st.viewWeek,dt)}},ck?'✓':'',ck?el('span',{class:'tm',text:fmtTime(ck.ts)}):null);
            tr.appendChild(el('td',{class:dt===iso(today)?'today':''},b));
          })(j);
        }
        tbody.appendChild(tr);
      });
    });
    root.appendChild(el('div',{class:'tw'},el('table',{},el('thead',{},thead),tbody)));
    root.appendChild(el('p',{class:'small',text:'الوقت المعروض هو وقت التعليم، والتاريخ من عمود اليوم.'}));
  }
  var opts=[],seen={};
  groups.forEach(function(g){if(g.id!=='custom'&&!seen[g.id]){seen[g.id]=1;opts.push(g)}});
  var tIn=el('input',{type:'text',placeholder:'اكتب المهمة الجديدة',maxlength:'140'});
  var sel=el('select');
  sel.appendChild(el('option',{value:'custom',text:'مهام إضافية (بدون مكان)'}));
  opts.forEach(function(g){sel.appendChild(el('option',{value:g.id,text:(g.title.length>40?g.title.slice(0,38)+'…':g.title)}))});
  root.appendChild(el('div',{class:'card addtask'},el('b',{text:'إضافة مهمة لـ'+PEOPLE[p==='all'?st.who:p]}),tIn,
    el('div',{class:'row'},el('div',{class:'grow'},sel),
      el('button',{class:'btn pri',text:'إضافة المهمة',onclick:function(){
        var v=tIn.value.trim();if(!v){tIn.focus();return}
        var z=sel.value,base=groups.filter(function(g){return g.id===z})[0];
        var row={id:'c_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),owner:(p==='all'?st.who:p),zone:z,
          zone_title:base?base.title:'مهام إضافية',floor:base?base.floor:'',cleaner:base?base.cleaner:'',text:v,ord:Date.now(),custom:true};
        tIn.value='';
        write('tasks',function(){return st.sb.from('tasks').insert(row)});
      }}))));
  if(groups.length)root.appendChild(el('div',{style:'margin-top:10px'},el('button',{class:'btn ghost',text:st.edit?'إنهاء التعديل':'تعديل / حذف مهام',onclick:function(){st.edit=!st.edit;st.confirm=null;render()}})));
  return root;
}
function setWeek(w){st.viewWeek=w;ensureWeek(w);render()}

/* ---------- data layer (Supabase) ---------- */
function write(table,fn){
  queues[table]=(queues[table]||Promise.resolve()).then(async function(){
    var r=await fn();if(r&&r.error)throw r.error;
  }).catch(dbErr).then(function(){return load(table)});
  return queues[table];
}
function ensureWeek(w){if(!st.sb||!st.who)return;weeksLoaded[w]=true;return loadChecks(w)}
async function loadChecks(w){
  var end=iso(addDays(new Date(w+'T00:00:00'),6));
  var r=await st.sb.from('checks').select('*').gte('day',w).lte('day',end);
  if(r.error){console.error(r.error);return}
  Object.keys(st.checks).forEach(function(k){if(k.slice(-10)===w)delete st.checks[k]});
  (r.data||[]).forEach(function(x){
    var key=x.task_id+'__'+w;
    if(!st.checks[key])st.checks[key]={days:{}};
    st.checks[key].days[x.day]={by:x.by_user,ts:x.ts};
  });
  render();
}
async function load(t){
  if(!st.sb||!st.who)return;
  if(t==='checks'){await Promise.all(Object.keys(weeksLoaded).map(loadChecks));return}
  var r=await st.sb.from(t).select('*');
  if(r.error){console.error(r.error);return}
  var rows=r.data||[];
  if(t==='tasks'){
    st.tasks=rows.map(function(x){return{id:x.id,owner:x.owner,zone:x.zone,floor:x.floor,cleaner:x.cleaner,zoneTitle:x.zone_title,text:x.text,order:Number(x.ord)||0,custom:x.custom}});
    st.noAccess=rows.length===0;
  }else if(t==='supplies'){
    st.supplies=rows.map(function(x){return{id:x.id,name:x.name,note:x.note,status:x.status,by:x.by_user,ts:x.ts,order:Number(x.ord)||0}});
  }else if(t==='warnings'){
    st.warnings=rows.map(function(x){return{id:x.id,cleaner:x.cleaner,date:x.date,reason:x.reason,photos:x.photos||[],by:x.by_user,ts:Number(x.ts)||0}});
  }
  st.loaded[t]=true;render();
}
async function loadAll(){
  await Promise.all(['tasks','supplies','warnings'].map(load));
  weeksLoaded[curWeek]=true;weeksLoaded[st.viewWeek]=true;
  await load('checks');
}
function startData(){
  loadAll();
  if(rtChannel)return;
  rtChannel=st.sb.channel('team-changes').on('postgres_changes',{event:'*',schema:'public'},function(p){
    var t=p&&p.table;if(!t)return;
    clearTimeout(rtTimers[t]);rtTimers[t]=setTimeout(function(){load(t)},200);
  }).subscribe();
  // احتياطًا: تحديث دوري إذا تعطّل البث المباشر
  poll=setInterval(function(){if(!document.hidden)loadAll()},45000);
}
function stopData(){
  if(rtChannel){try{st.sb.removeChannel(rtChannel)}catch(e){}rtChannel=null}
  if(poll){clearInterval(poll);poll=null}
  st.tasks=[];st.supplies=[];st.warnings=[];st.checks={};weeksLoaded={};
  st.loaded={tasks:false,supplies:false,warnings:false};st.noAccess=false;
}
function applySession(s){
  var k=s&&s.user?keyOfEmail(s.user.email):null;
  if(k===st.who){return}
  st.who=k;
  if(k){st.viewPerson=null;st.login.msg='';setTimeout(startData,0)}else{stopData()}
  render();
}
async function boot(){
  fromHash();
  if(!CFG.SUPABASE_URL||!CFG.SUPABASE_ANON_KEY||!window.supabase){render();return}
  st.sb=window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  try{var r=await st.sb.auth.getSession();st.ready=true;applySession(r.data&&r.data.session)}catch(e){console.error(e);st.ready=true}
  st.sb.auth.onAuthStateChange(function(ev,s){setTimeout(function(){applySession(s)},0)});
  render();
}
boot();
})();
