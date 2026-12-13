(() => {
  'use strict';

  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const film=document.querySelector('#film');
  const english=()=>document.documentElement.lang==='en';

  function install(holder) {
    const videos=Array.from(holder.querySelectorAll('video'));
    const buttons=Array.from(holder.querySelectorAll('.selector button'));
    const canvas=holder.querySelector('canvas');
    const transport=holder.querySelector('.transport');
    const toggle=holder.querySelector('.motion-toggle');
    let visible=false, paused=reduce.matches, selected=0, failed=false;
    let initialized=false, tick=null, frame=0, last=0, playRequest=0;
    let cycle=!!transport && !navigator.connection?.saveData;
    const current=()=>videos[selected];
    const active=()=>visible && !paused && !document.hidden && !film?.open;

    function label(){
      const playing=active() && !failed;
      toggle.dataset.playing=String(playing);
      const name=canvas ? (english()?'ring':'円環') : (english()?'film':'動画');
      toggle.querySelector('span').textContent=english()
        ? (playing?'Pause ':'Play ')+name
        : name+(playing?'を一時停止':'を再生');
    }

    function animate(now){
      if(!active() || !tick) { frame=0; return; }
      if(!last || now-last>=1000/32){
        tick(last?Math.min(.075,(now-last)*.001):0);
        last=now;
      }
      frame=requestAnimationFrame(animate);
    }

    function openRing(){
      initialized=true;
      if(!canvas || !window.createMichizane) return;
      function fallback(){
        tick=null;
        canvas.hidden=true;
        current().hidden=false;
        update();
      }
      try {
        tick=window.createMichizane(holder,fallback);
        current().hidden=true;
        canvas.hidden=false;
      } catch { tick=null; }
    }

    function source(v) {
      if(!v.hasAttribute('src') && v.dataset.src) v.src=v.dataset.src;
    }

    function update(){
      if(visible && !initialized) openRing();
      const token=++playRequest;
      const run=active();
      if(!run || !tick){
        cancelAnimationFrame(frame);
        frame=last=0;
      } else if(!frame) frame=requestAnimationFrame(animate);
      for(const video of videos) {
        if(!run || tick || video!==current()){
          if(!video.paused) video.pause();
          continue;
        }
        source(video);
        video.loop=!cycle;
        video.muted=true;
        if(video.paused) {
          video.play().catch(()=>{
            if(token!==playRequest || !active() || video!==current()) return;
            paused=true;
            label();
          });
        }
      }
      label();
    }

    function choose(index,manual=false) {
      if(manual) cycle=false;
      selected=index;
      failed=false;
      buttons.forEach((button,i)=>{
        button.setAttribute('aria-pressed',String(i===index));
        videos[i].setAttribute('aria-hidden',String(i!==index));
      });
      update();
    }

    for(const [i,video] of videos.entries()){
      video.addEventListener('ended',()=>{
        if(cycle && active() && i===selected) choose((i+1)%videos.length);
      });
      video.addEventListener('error',()=>{
        if(video!==current()) return;
        failed=paused=true;
        label();
      });
      video.addEventListener('pause',()=>{
        if(active() && video===current() && !tick && !video.ended && video.paused) {
          paused=true;
          label();
        }
      });
      video.addEventListener('timeupdate',()=>{
        // Start the next transfer only after actual playback and close to the cut.
        if(cycle && active() && i===selected && video.duration-video.currentTime<1.6){
          const next=videos[(i+1)%videos.length];
          if(!next.hasAttribute('src')) {
            next.preload='auto';
            source(next);
          }
        }
      });
    }

    toggle.hidden=false;
    if(transport){
      transport.hidden=false;
      buttons.forEach((button,i)=>button.addEventListener('click',()=>choose(i,true)));
      choose(0);
    }
    toggle.addEventListener('click',()=>{
      paused=!paused;
      if(failed){
        current().load();
        failed=false;
      }
      update();
    });
    document.addEventListener('visibilitychange',update);
    if(film) new MutationObserver(update).observe(film,{attributes:true,attributeFilter:['open']});
    new MutationObserver(label).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    reduce.addEventListener('change',()=>{
      paused=reduce.matches;
      update();
    });
    if('IntersectionObserver' in window) {
      new IntersectionObserver(entries=>{
        const entry=entries[entries.length-1];
        visible=entry.isIntersecting && entry.intersectionRatio>=.12;
        update();
      },{threshold:[0,.12]}).observe(holder);
    } else {
      visible=true;
      update();
    }
  }
  document.querySelectorAll('[data-motion]').forEach(install);
})();
