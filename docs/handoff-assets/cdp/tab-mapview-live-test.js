module.exports=async function(cdp){
 var T='C:/Users/Admin/AppData/Local/Temp/';
 await cdp.send('Page.reload',{ignoreCache:true});await cdp.sleep(4500);
 await cdp.eval("var s=document.getElementById('startup-screen');if(s)s.remove();1");
 await cdp.key('Tab','Tab');await cdp.sleep(1000);await cdp.shot(T+'t-board.png');
 console.log('board+Tab',await cdp.eval("JSON.stringify(['canvas-container','map-container','map-view','app'].map(function(i){var e=document.getElementById(i);if(!e)return i+':none';var c=getComputedStyle(e),r=e.getBoundingClientRect();return i+' '+Math.round(r.left)+','+Math.round(r.top)+' '+Math.round(r.width)+'x'+Math.round(r.height)+' b='+c.borderTopWidth+' br='+c.borderRadius+' disp='+c.display}))"));
 await cdp.key('Tab','Tab');await cdp.sleep(600);
 await cdp.eval("[].filter.call(document.querySelectorAll('button'),function(b){return b.textContent.trim()==='Map'})[0].click()");await cdp.sleep(900);
 await cdp.key('Tab','Tab');await cdp.sleep(1000);await cdp.shot(T+'t-map.png');
 console.log('map+Tab',await cdp.eval("JSON.stringify(['canvas-container','map-container','map-view','app'].map(function(i){var e=document.getElementById(i);if(!e)return i+':none';var c=getComputedStyle(e),r=e.getBoundingClientRect();return i+' '+Math.round(r.left)+','+Math.round(r.top)+' '+Math.round(r.width)+'x'+Math.round(r.height)+' b='+c.borderTopWidth+' br='+c.borderRadius+' disp='+c.display}))"));
};
