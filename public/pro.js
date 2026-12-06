(function(){
  var TOKEN_KEY="arthika_pro_token";
  var ADFREE_KEY="arthika_adfree";
  function token(){ try{return localStorage.getItem(TOKEN_KEY)||'';}catch(e){return '';} }
  function applyPro(on){
    try{
      if(on){ localStorage.setItem(ADFREE_KEY,'1'); document.documentElement.dataset.pro='1'; document.documentElement.classList.add('ad-free'); if(document.body) document.body.classList.add('ad-free'); }
      else { localStorage.removeItem(ADFREE_KEY); document.documentElement.dataset.pro=''; document.documentElement.classList.remove('ad-free'); if(document.body) document.body.classList.remove('ad-free'); }
    }catch(e){}
    if(on){
      document.querySelectorAll('.adsbygoogle, .mkt-slot, .home-ad, .sidebar-ad, .adbox').forEach(function(el){ el.style.display='none'; el.innerHTML=''; });
    }
  }
  var t=token();
  if(!t) return;
  fetch('/api/billing/status?token='+encodeURIComponent(t)).then(function(r){return r.json();}).then(function(j){
    applyPro(!!j.pro);
    if(!j.pro){ try{ localStorage.removeItem(TOKEN_KEY); }catch(e){} }
  }).catch(function(){});
  window.__PRO_TOKEN = t;
  window.isProUser = function(){ return document.documentElement.dataset.pro==='1'; };
})();
