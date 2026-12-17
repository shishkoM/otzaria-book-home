// Local, synthetic SDK. No access to a real user's books or preferences.
(() => {
  if (location.protocol !== 'file:') return;
  const events = {}, calls = [], errors = [], checks = [], sdk = new Map();
  const permissions = ['library.books.read','library.content.read','reader.open','search.fulltext.read'];
  const hit = {book:'משנה',bookId:'משנה',type:'text',source:'library',bookUid:'test:1',index:0,text:'שַׁבָּת',reference:'א'};
  let accepted = false, opened = null, writes = 0;
  window.addEventListener('error', e => errors.push(e.message));
  window.addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
  const ok = data => Promise.resolve({success:true,data});
  window.Otzaria = {
    on(event,fn) { (events[event] ??= []).push(fn); },
    call(method,p={}) {
      calls.push(method);
      switch(method) {
        case 'app.getGrantedPermissions': return ok({permissions});
        case 'app.getConnectivity': return ok({isOfflineMode:true,isOnline:false});
        case 'plugin.setNewTabPage': return ok(accepted);
        case 'plugin.listInstalled': return ok([{pluginId:'demo',name:'דוגמה',toolTabIconName:'unknown'}]);
        case 'icons.resolve': return ok({icons:{}});
        case 'plugin.openSelf': return ok(true);
        case 'search.getOptions': return ok({});
        case 'storage.list': return ok([...sdk.keys()]);
        case 'storage.remove': return ok(sdk.delete(p.key));
        case 'storage.get': return ok(sdk.get(p.key) ?? null);
        case 'storage.set': if(p.key==='home_page_cards_v1') writes++; sdk.set(p.key,p.value);return ok(true);
        case 'reader.getCurrentState': return ok(!opened?{openTabs:[]}:{
          openTabs:[opened], currentBook:opened.book,currentType:opened.type,bookUid:opened.bookUid,
          currentIndex:opened.index,currentSource:opened.source
        });
        case 'library.getBookMetadata': return ok(p.bookUid===hit.bookUid ? {...hit,title:hit.book} : null);
        case 'library.getBookContent': return ok('אב\nגד\nסוף'.slice(p.offset,p.offset+p.limit));
        case 'reader.openBook':
          if(p.bookUid!==hit.bookUid||p.index!==0)return ok(false);
          opened={...hit,...p};return ok(true);
        case 'reader.getSectionTextMap': return ok({...p,renderedText:p.sectionIndex?'אחר כך':hit.text});
        case 'search.query': return (async function*(){
          yield {results:[{...hit,text:p.query}],total:1,offset:0,limit:p.limit};
        })();
        default: return ok([]);
      }
    }
  };
  const $ = s => document.querySelector(s);
  const emit = (event,obj) => (events[event] || []).forEach(fn=>fn(obj));
  const wait = ms => new Promise(r=>setTimeout(r,ms));
  const check = (pass,label) => {if(!pass)throw new Error(label);checks.push(label);};
  const until = async (ready,label) => {
    const start=performance.now();
    while(!ready()) {
      if(performance.now()-start>5000)throw new Error(label);
      await wait(8);
    }
  };
  const summary = ([first,...rest])=>{
    rest.sort((a,b)=>a-b);
    return {first,median:(rest[9]+rest[10])/2,p95:rest[18],warm:rest.length};
  };
  window.addEventListener('DOMContentLoaded',async()=>{
    const timings=[], openings=[];
    const heap = () => performance.memory?.usedJSHeapSize ?? null;
    try {
      emit('plugin.boot',{app:{language:'he',version:'0.9.99'},permissions,restore:true,connectivity:{isOfflineMode:true}});
      await until(()=>$('#home-registration-error').textContent,'registration refusal');
      $('#home-settings').click();
      accepted=true;
      $('#home-registration-retry').click();
      await until(()=>!$('#home-registration-error').textContent,'registration retry');
      check(calls.filter(m=>m==='plugin.setNewTabPage').length>=2,'registration refusal and retry');
      $('#homeSettingsClose').click();
      emit('plugin.page_opened',{source:'newTabButton',newTabCreated:true});
      await wait(50);
      check(!calls.includes('plugin.openSelf'),'no duplicate native tab');
      emit('plugin.page_opened',{source:'newTabButton'});
      emit('plugin.page_opened',{source:'newTabButton'});
      await until(()=>calls.filter(m=>m==='plugin.openSelf').length===2,'fallback tabs');
      check(true,'two legacy clicks, two requests');
      const field=$('#content-search');
      for(let i=0;i<=20;i++){
        const value=i===20?'שבת':'שאילתה '+i;
        field.value=value;
        field.dispatchEvent(new Event('input',{bubbles:true}));
        const start=performance.now();
        $('#content-search-submit').click();
        await until(()=>$('.content-result')?.textContent.includes(value) &&
          $('#content-search-results').getAttribute('aria-busy')==='false','missing result '+i);
        timings.push(performance.now()-start);
      }
      $('.search-preview-trigger').click();
      check(!calls.includes('reader.getSectionTextMap'),'context is lazy');
      $('#content-preview-context').click();
      await until(()=>$('#content-context-after').textContent==='אחר כך','context after first line');
      check(calls.filter(m=>m==='reader.getSectionTextMap').length===2,'first line has no previous section');
      $('#content-preview-add').click();
      await until(()=>$('#toolbarCardDialog').open,'card picker');
      $('#toolbarCardNew').click();
      $('#groupName').value='כרטיס לדוגמה';
      $('#saveGroupButton').click();
      await until(()=>sdk.get('home_page_cards_v1')?.cards?.length===1,'save source');
      const saved=sdk.get('home_page_cards_v1').cards[0].books[0];
      check(saved.index===0 && saved.bookUid===hit.bookUid && !calls.includes('reader.openBook'),'save exact line without reader');
      $('#content-preview-close').click();
      await wait(30);
      const baseline = heap();
      const shortcut = $('.card-shortcut');
      for(let i=0;i<=20;i++){
        opened=null;
        const start=performance.now();
        shortcut.click();
        await until(()=>opened && !shortcut.disabled,'card opening');
        if(!opened || !$('#cards-status').textContent.includes('נפתח.')) throw new Error($('#cards-status').textContent);
        openings.push(performance.now()-start);
      }
      check(writes===1 && calls.filter(m=>m==='reader.openBook').length===21,'card reopens line zero and is read-only');
      const after=heap();
      const cardChoice=$('#content-scope-card');
      cardChoice.value=sdk.get('home_page_cards_v1').cards[0].id;
      cardChoice.dispatchEvent(new Event('change',{bubbles:true}));
      $('#content-regex-enabled').click();
      $('#content-regex-case-sensitive').click();
      field.value='אב\\nגד';
      field.dispatchEvent(new Event('input',{bubbles:true}));
      $('#content-search-submit').click();
      await until(()=>calls.includes('library.getBookContent') && $('.content-result')?.textContent.includes('גד') &&
        $('#content-search-results').getAttribute('aria-busy')==='false','Regex on selected card: '+$('#content-search-status').textContent);
      check(calls.filter(m=>m==='search.query').length===21,'local Regex Worker over file URL');
      opened=null;
      $('.content-result').click();
      await until(()=>opened,'open Regex result');
      check(opened.bookUid===hit.bookUid && opened.index===0 && opened.searchQuery==='אב\nגד','multiline search and exact anchor');
      emit('theme.changed',{mode:'dark',colorScheme:{primary:'#d4ab8a'},surfaces:{panel:'#201e1b'}});
      await wait(120);
      check(!calls.includes('network.fetchStream'),'offline');
      check(!errors.length,errors.length ? errors.join(',') : 'no runtime errors');
      window.chrome.webview.postMessage({passed:true,host:'Simulated Otzaria 0.9.99',checks,
        scale:devicePixelRatio, submitToResultMs:summary(timings),
        cardOpenMs:summary(openings), estimatedJsHeapBytes:{baseline,after}});
    } catch(e) { window.chrome.webview.postMessage({passed:false,checks,errors,error:String(e),calls:calls.slice(-15)}); }
  });
})();
