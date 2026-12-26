export function createAudioManager({videoEl,transitionVideoEl,bgAudio,getVideoAudioEnabled,getVideoVolume = () => 1}) {
  let audioContext = null;
  let videoAudioNode = null;
  let transitionVideoAudioNode = null;
  let videoAudioGain = null;
  let transitionVideoAudioGain = null;
  let bgAudioNode = null;
  let audioDestination = null;

async function ensureAudioGraph() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error("이 브라우저는 Web Audio API를 지원하지 않습니다.");
    let context = null, destination = null, videoNode = null, musicNode = null;
    try {
      context = new AudioContextClass();
      destination = context.createMediaStreamDestination();
      videoNode = context.createMediaElementSource(videoEl);
      transitionVideoAudioNode = context.createMediaElementSource(transitionVideoEl);
      videoAudioGain = context.createGain();
      transitionVideoAudioGain = context.createGain();
      musicNode = context.createMediaElementSource(bgAudio);
      videoNode.connect(videoAudioGain);
      videoAudioGain.connect(destination); videoAudioGain.connect(context.destination);
      transitionVideoAudioNode.connect(transitionVideoAudioGain);
      transitionVideoAudioGain.connect(destination); transitionVideoAudioGain.connect(context.destination);
      musicNode.connect(destination); musicNode.connect(context.destination);
      audioContext = context; audioDestination = destination;
      videoAudioNode = videoNode; bgAudioNode = musicNode;
      videoAudioGain.gain.value = 1; transitionVideoAudioGain.gain.value = 0;
    } catch (error) {
      try { videoNode && videoNode.disconnect(); } catch (_) {}
      try { transitionVideoAudioNode && transitionVideoAudioNode.disconnect(); } catch (_) {}
      try { videoAudioGain && videoAudioGain.disconnect(); } catch (_) {}
      try { transitionVideoAudioGain && transitionVideoAudioGain.disconnect(); } catch (_) {}
      try { musicNode && musicNode.disconnect(); } catch (_) {}
      if (context) { try { await context.close(); } catch (_) {} }
      throw new Error("오디오 처리 환경을 초기화하지 못했습니다: " + (error.message || error));
    }
  }
  if (audioContext.state === "closed") throw new Error("오디오 처리 환경이 종료되었습니다. 페이지를 새로고침한 뒤 다시 시도해주세요.");
  await audioContext.resume();
}
function setVideoAudioBlend(progress = 0, currentElement = videoEl, incomingElement = null) {
  const value = Math.max(0, Math.min(1, Number(progress) || 0));
  const rawVolume = Number(getVideoVolume());
  const volume = Number.isFinite(rawVolume) ? Math.max(0,Math.min(1,rawVolume)) : 1;
  const scale = getVideoAudioEnabled() ? volume : 0;
  const currentGain = Math.cos(value * Math.PI / 2) * scale;
  const incomingGain = Math.sin(value * Math.PI / 2) * scale;
  if (currentElement === transitionVideoEl) {
    if (videoAudioGain) videoAudioGain.gain.value = incomingElement ? incomingGain : 0;
    if (transitionVideoAudioGain) transitionVideoAudioGain.gain.value = currentGain;
  } else {
    if (videoAudioGain) videoAudioGain.gain.value = currentGain;
    if (transitionVideoAudioGain) transitionVideoAudioGain.gain.value = incomingElement ? incomingGain : 0;
  }
}

  return {
    ensureAudioGraph,
    setVideoAudioBlend,
    get audioContext() { return audioContext; },
    get audioDestination() { return audioDestination; }
  };
}