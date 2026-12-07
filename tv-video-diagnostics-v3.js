import { probeVideoType } from './destination-media-v3.js';

// live observes the real player. Mode 1 additionally exposes the controlled URL tests.
export function createTVVideoDiagnostics({ enabled, trials, scene, video, onVariant, onDirectPlay, onRetry, onBack, onSound, readMusic, readWatchdog, readControl = () => ({}) }) {
  if (!enabled) return { prepare() {}, open() {}, close() {}, attempt() {}, playResult() {}, timeout() {}, variant() {}, focusRetry() {}, control() {}, returned() {}, timer() {}, exception() {} };
  const panel = document.createElement('section');panel.id = 'tv-video-diagnostics';
  panel.setAttribute('aria-label','TV video diagnostika');
  panel.innerHTML = '<h2>TV TEST VIDEA</h2><p data-tv="variant"></p><pre data-tv="report" aria-live="off"></pre><div class="tv-test-actions"><button type="button" data-tv="one">1 · AKTUÁLNA HTTPS</button><button type="button" data-tv="two">2 · PÔVODNÁ HTTPS</button><button type="button" data-tv="three">3 · PREHRAŤ KLIKNUTÍM</button><button type="button" data-tv="retry">ZOPAKOVAŤ TEST</button><button type="button" data-tv="sound">HUDBA</button><button type="button" data-tv="back">SPÄŤ DO CESTY</button></div><p class="tv-test-help">Bez blob cache a prednačítavania. Testy 1 a 2 majú rovnaký automatický štart po 6 s, bez kliknutia na prehratie. Ak po 15 s nehrá 1, skúste 2; ak nehrá ani 2, stlačte 3. Na fotografii musí byť vidieť currentTime.</p>';
  scene.append(panel);
  const el = key => panel.querySelector(`[data-tv="${key}"]`);
  panel.insertBefore(panel.querySelector('.tv-test-actions'), el('report'));
  if (!trials) {
    for (const key of ['one','two','three']) el(key).hidden=true;
    panel.querySelector('.tv-test-help').textContent='Po výzve stlačte OK. Pri chybe odfoťte tento panel.';
  }
  const support = [
    ['MP4','video/mp4'], ['High 4.0','video/mp4; codecs="avc1.640028"'],
    ['High 4.2','video/mp4; codecs="avc1.64002A"'], ['Baseline 3.1','video/mp4; codecs="avc1.42C01F"'],
    ['H.264/AAC','video/mp4; codecs="avc1.42C01F, mp4a.40.2"'], ['VP8','video/webm; codecs="vp8"'],
  ].map(([label,type])=>{
    const answer=probeVideoType(video,type);
    return label+'='+(answer===null?'n/a':answer||'""');
  }).join(' | ');
  let current = 1, timer, play = 'nezavolané', activation = '—', result = '', title = '', source = '';
  let beganAt = performance.now(), timerState = {}, lastReturn = '—', lastException = '—', returnCounts = {}, history = [];
  let failures = [], mediaEvent = '—';
  const seconds = ms => `${(ms/1000).toFixed(1)} s`;
  const elapsed = () => seconds(performance.now()-beganAt);
  function note(event, detail='') { history.push(`${elapsed()} ${event}${detail ? ': '+detail : ''}`);history = history.slice(-4); }
  function exception(where,error) {
    try { lastException = `${elapsed()} ${where}: ${error?.name || 'Error'} ${error?.message || String(error)} ${error?.stack?.split('\n')[1] || ''}`.slice(0,450);note('EXCEPTION',lastException); } catch { lastException = where+' (exception reporting failed)'; }
  }
  const labels = {1:'1 / AKTUÁLNA HTTPS · automaticky · ac_none,vc_h264,f_mp4',2:'2 / PÔVODNÁ HTTPS · automaticky · loc.fullscreenVideo',3:'3 / PÔVODNÁ HTTPS · play() priamo z kliknutia'};
  const number = value => Number.isFinite(value) ? value.toFixed(2) : '—';
  // Keep the failed source and original error even after fallback replaces video.src.
  function recordFailure(reason) {
    const src=video.currentSrc||video.getAttribute('src')||source;
    failures.push(`${elapsed()} ${reason} (ready=${video.readyState}, net=${video.networkState}, t=${number(video.currentTime)}) ${src}`);
    failures=failures.slice(-3);
  }
  for (const type of ['loadstart','loadedmetadata','canplay','waiting','stalled','playing','pause','error','ended']) {
    video.addEventListener(type,()=>{
      if (!source || !video.hasAttribute('src')) return;
      mediaEvent=elapsed()+' '+type;
      if(type==='error' && video.error) recordFailure('MediaError '+video.error.code+' '+(video.error.message||''));
    });
  }
  function renderReport() {
    const watch = readWatchdog(), music = readMusic(), control = readControl();
    let frames = 'n/a';
    try { frames = video.getVideoPlaybackQuality?.().totalVideoFrames ?? video.webkitDecodedFrameCount ?? 'n/a'; } catch { /* Optional TV API must never interrupt play(). */ }
    el('variant').textContent = `${title} — ${trials ? labels[current] : 'BEŽNÉ PREHRÁVANIE · LIVE'}`;
    el('report').textContent = [
      `Stav: ${control.failed ? (result || 'čaká na ručné prehratie') : watch.advanced >= .15 ? 'VIDEO POSTUPOVALO '+number(watch.advanced)+' s' : 'čaká sa na postup videa'} | ${mediaEvent}`,
      `play(): ${play}    userActivation pri play(): ${activation}`,
      `MediaError.code: ${video.error?.code || 0} ${video.error?.message || ''}    readyState: ${video.readyState}    networkState: ${video.networkState}`,
      `currentTime: ${number(video.currentTime)} s    paused: ${video.paused}    ended: ${video.ended}    decoded frames: ${frames}`,
      `Chyby pokusov: ${failures.join('\n') || '—'}`,
      `Aktuálny zdroj: ${video.currentSrc || video.getAttribute('src') || source}`,
      `canPlayType: ${support}`,
      `Čas testu: ${elapsed()}    document.hidden: ${document.hidden}    visibilityState: ${document.visibilityState}`,
      trials ? `Timer 6 s: ${timerState.state || 'nenaplánovaný'} | plán ${timerState.scheduled || '—'} | spustenie ${timerState.fired || '—'} | zrušenie ${timerState.cancelled || '—'} ${timerState.reason || ''}` : '',
      `Posledný návrat: ${lastReturn}`,
      `Výnimka: ${lastException}`,
      `Watchdog: active=${watch.active} ${watch.status} | elapsed=${seconds(watch.elapsedMs || 0)} idle=${seconds(watch.idleMs || 0)} zostáva=${seconds(watch.remainingMs || 0)} | ticks=${watch.ticks || 0} stop=${watch.stopReason || '—'}`,
      `Riadenie: ${Object.entries(control).map(([key,value])=>key+'='+value).join(' ')}`,
      `Hudba: ${music.enabled ? 'ZAPNUTÁ' : 'VYPNUTÁ'} / ${music.paused ? 'paused' : 'hrá'} / ${number(music.time)} s / error ${music.error || 0}`,
      `Návraty (počty): ${Object.entries(returnCounts).map(([key,count])=>key+' ×'+count).join('; ') || 'žiadne'}`,
      `Cesta: ${history.join(' → ')}`,
    ].filter(Boolean).join('\n');
    el('retry').disabled = !trials && !control.failed;
    el('retry').textContent = control.failed || !trials ? 'PREHRAŤ CEZ OK' : 'ZOPAKOVAŤ TEST';
    el('one').disabled = current === 1;el('two').disabled = current === 2;
    el('three').disabled = current === 1;
    el('sound').textContent = music.enabled ? 'VYPNÚŤ HUDBU' : 'ZAPNÚŤ HUDBU';
  }
  // Telemetry must never throw back into the player before video.play().
  function render() {
    try { renderReport(); } catch (error) {
      exception('diagnostic-render',error);
      try { el('report').textContent = `Čas testu: ${elapsed()}\ndocument.hidden: ${document.hidden} / ${document.visibilityState}\nTimer: ${JSON.stringify(timerState)}\nNávrat: ${lastReturn}\nVýnimka: ${lastException}`; } catch { /* Leave playback unaffected. */ }
    }
  }
  window.addEventListener('error',event=>{if(scene.getAttribute('aria-hidden')==='false'){exception('window.error',event.error || event.message);render();}});
  window.addEventListener('unhandledrejection',event=>{if(scene.getAttribute('aria-hidden')==='false'){exception('unhandledrejection',event.reason);render();}});
  panel.addEventListener('click',event=>event.stopPropagation());
  el('one').onclick = () => onVariant(1);
  el('two').onclick = () => onVariant(2);
  // No timeout, promise, animation or load wait before the actual play call.
  el('three').onclick = () => { onDirectPlay();render(); };
  el('retry').onclick = () => {
    if(readControl().failed)onRetry();
    else if(trials){if(current===3)onDirectPlay();else onVariant(current);}
  };
  el('sound').onclick = () => { onSound();render(); };
  el('back').onclick = onBack;
  return {
    prepare(location, url) { title = location.key;source = url;beganAt = performance.now();timerState = {};lastReturn = lastException = mediaEvent = activation = '—';returnCounts = {};history = [];failures = [];play = 'nezavolané';result = ''; },
    open() { clearInterval(timer);render();timer = setInterval(render,500); },
    close() { clearInterval(timer);source=''; },
    attempt(origin,manual) { play = 'pending';try { activation = navigator.userActivation?.isActive ?? 'n/a'; } catch(error) { activation = 'n/a';exception('userActivation',error); }result = '';note('video.play()',origin+(manual?' / OK':''));render(); },
    playResult(error,legacy=false) { play = error ? `${error.name || 'Error'}: ${error.message || error}` : legacy ? 'bez Promise' : 'resolved';if(error)recordFailure(play);render(); },
    timeout(state) { result=(state.status||'timeout')+' · '+seconds(state.idleMs||0)+' bez postupu';recordFailure(result);render(); },
    variant(value) { current = value;play = 'nezavolané';activation = '—';result = ''; },
    focusRetry() { render();try { el('retry').focus(); } catch(error) { exception('focus-retry',error); } },
    control(event,detail='') { note(event,detail);render(); },
    returned(origin,reason) { lastReturn = `${elapsed()} ${origin}: ${reason}`;returnCounts[reason] = (returnCounts[reason] || 0)+1;note('return',origin+': '+reason);render(); },
    timer(action,reason='') { timerState.state = action;timerState.reason = reason;if(action==='scheduled'){timerState.scheduled = elapsed();timerState.fired = timerState.cancelled = undefined;}if(action==='fired')timerState.fired = elapsed();if(action==='cancelled')timerState.cancelled = elapsed();note('timer-'+action,reason);render(); },
    exception(where,error) { exception(where,error);render(); },
  };
}
