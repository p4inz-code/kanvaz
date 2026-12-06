module.exports=async function(cdp){
 await cdp.send('Page.reload',{ignoreCache:true});await cdp.sleep(4500);
 await cdp.eval("var s=document.getElementById('startup-screen');if(s)s.remove();1");
 function vis(){return cdp.eval("JSON.stringify([].filter.call(document.querySelectorAll('#minimap-wrap,#map-minimap-wrap'),function(e){var r=e.getBoundingClientRect();return r.width>0&&getComputedStyle(e).display!=='none'}).map(function(e){return e.id}))");}
 console.log('board view:',await vis());
 await cdp.eval("(document.querySelector('[data-view=map]')||[].filter.call(document.querySelectorAll('button'),function(b){return b.textContent.trim()==='Map'})[0]).click()");await cdp.sleep(900);
 console.log('map view:',await vis());
 await cdp.key('Tab','Tab');await cdp.sleep(900);console.log('map + Tab:',await vis());
 await cdp.key('Tab','Tab');await cdp.sleep(500);
 await cdp.eval("[].filter.call(document.querySelectorAll('button'),function(b){return b.textContent.trim()==='Board'})[0].click()");await cdp.sleep(900);
 console.log('back to board:',await vis());
 await cdp.key('Tab','Tab');await cdp.sleep(900);console.log('board + Tab:',await vis());
};
