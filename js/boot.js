/* ---- wiring (runs once; elements are static HTML above the scripts) ---- */
(function(){
  /* photo quick-log: snap the meal, punch in the numbers, the photo rides along */
  var qpb = document.getElementById("qPhotoBtn"), qpf = document.getElementById("qPhotoFile");
  if(qpb && qpf){
    qpb.onclick = function(){ qpf.click(); };
    qpf.onchange = function(){
      var f = qpf.files && qpf.files[0]; if(!f) return;
      downscalePhoto(f, 480, function(url){ /* 2026.10.09-h: was 640 — meal thumbs do not need the bytes */
        window.__qPhoto = url;
        var img = document.getElementById("qPhotoImg"), pv = document.getElementById("qPhotoPrev");
        if(img) img.src = url;
        if(pv) pv.style.display = "flex";
      });
      qpf.value = "";
    };
    var qpd = document.getElementById("qPhotoDel");
    if(qpd) qpd.onclick = function(){
      window.__qPhoto = null;
      var pv = document.getElementById("qPhotoPrev");
      if(pv) pv.style.display = "none";
    };
  }
})();
autoPilot();
/* 2026.12.05-e: a new day while the app stays open. iOS keeps a home-screen app in memory, so coming
   back the next morning used to show yesterday as "Today" until you tapped something, and the once-a-day
   Autopilot step (it runs at launch) waited for a relaunch. On coming back, and once a minute while open,
   a changed date moves to the new day: Today stays today, a past day you were looking at stays that day. */
(function(){
  var seen = todayStr();
  function dayCheck(){
    var now = todayStr(); if(now === seen) return;
    var gap = Math.round((new Date(now+"T12:00:00") - new Date(seen+"T12:00:00"))/864e5);
    seen = now;
    if(dayOffset !== 0) dayOffset -= gap; /* keep the same date on screen */
    if(dayOffset > 0) dayOffset = 0;
    /* the week strip shows the week of the day on screen */
    var mon = function(ds){ var x = new Date(ds+"T12:00:00"); x.setDate(x.getDate()-((x.getDay()+6)%7)); return x; };
    weekOff = Math.round((mon(viewDate()) - mon(now))/(7*864e5));
    try{ autoPilot(); }catch(e){ console.error("autoPilot", e); }
    try{ takeSnapshot(); }catch(e){}
    renderAll();
  }
  document.addEventListener("visibilitychange", function(){ if(document.visibilityState === "visible") dayCheck(); });
  window.addEventListener("pageshow", dayCheck);
  window.addEventListener("focus", dayCheck);
  setInterval(dayCheck, 60000);
  window.__dayCheck = dayCheck;
})();
