export function createTransitionEngine({canvas,ctx,transitionCanvas,transitionCtx}) {
function drawMedia(source, targetCanvas, fitMode, clear = true, opacity = 1) {
  const width = targetCanvas.width, height = targetCanvas.height;
  const targetContext = ctxFor(targetCanvas);
  targetContext.save();
  targetContext.globalAlpha = Math.max(0, Math.min(1, opacity));
  if (clear) {
    targetContext.fillStyle = "#000";
    targetContext.fillRect(0, 0, width, height);
  }
  const sw = source.videoWidth || source.naturalWidth;
  const sh = source.videoHeight || source.naturalHeight;
  if (sw && sh) {
    const scale = fitMode === "cover" ? Math.max(width / sw, height / sh) : Math.min(width / sw, height / sh);
    const dw = sw * scale, dh = sh * scale;
    targetContext.drawImage(source, (width - dw) / 2, (height - dh) / 2, dw, dh);
  }
  targetContext.restore();
}
const TRANSITION_EFFECT_OPTIONS = [
  {value:"none",label:"없음"},
  {value:"fade-black",label:"검은색 페이드"},
  {value:"fade-white",label:"흰색 페이드"},
  {value:"cross-dissolve",label:"크로스 디졸브"}
];
const TRANSITION_DURATION_OPTIONS = ["0.5","1","1.5","2","3"];
function transitionSettingsFor(items, index) {
  const item = Array.isArray(items) ? items[index] : null;
  if (!item || index < 0 || index >= items.length - 1) return {effect:"none",duration:0,color:"#000"};
  const validEffect = TRANSITION_EFFECT_OPTIONS.some(option => option.value === item.transitionEffect);
  const effect = validEffect ? item.transitionEffect : "none";
  const duration = effect === "none" ? 0 : Math.max(0.1, Number(item.transitionDuration) || 1);
  return {effect,duration,color:effect === "fade-white" ? "#fff" : "#000"};
}
function crossfadeDurationForPair(firstDuration, secondDuration, settings) {
  if (!settings || settings.effect !== "cross-dissolve" || !settings.duration) return 0;
  const first = Number(firstDuration), second = Number(secondDuration);
  if (!Number.isFinite(first) || !Number.isFinite(second) || first <= 0 || second <= 0) return 0;
  return Math.min(settings.duration, first / 2, second / 2);
}
function imageCrossfadeDuration(items, index, itemDuration) {
  return crossfadeDurationForPair(itemDuration,itemDuration,transitionSettingsFor(items,index));
}
function buildImageTimeline(items,itemDuration) {
  const starts = [0];
  const overlaps = [];
  if (!Array.isArray(items) || !items.length) return {starts,overlaps,total:0};
  for (let i = 0; i < items.length - 1; i++) {
    const overlap = imageCrossfadeDuration(items,i,itemDuration);
    overlaps.push(overlap);
    starts.push(starts[i] + itemDuration - overlap);
  }
  return {starts,overlaps,total:Math.max(0,starts[starts.length - 1] + itemDuration)};
}
function imageTimelineDuration(items,itemDuration) {
  return buildImageTimeline(items,itemDuration).total;
}
function videoTimelineDuration(items) {
  if (!Array.isArray(items) || !items.length) return 0;
  let total = items.reduce((sum,item)=>sum + (Number(item.duration) || 0),0);
  for (let i = 0; i < items.length - 1; i++) {
    total -= crossfadeDurationForPair(items[i].duration,items[i + 1].duration,transitionSettingsFor(items,i));
  }
  return Math.max(0,total);
}
function imageTransitionAppearance(index,localTime,itemDuration,items) {
  if (index > 0) {
    const incoming = transitionSettingsFor(items,index - 1);
    const half = Math.min(incoming.duration / 2,itemDuration / 2);
    if ((incoming.effect === "fade-black" || incoming.effect === "fade-white") && half > 0 && localTime < half) {
      return {opacity:1 - localTime / half,color:incoming.color};
    }
  }
  if (index < items.length - 1) {
    const outgoing = transitionSettingsFor(items,index);
    const half = Math.min(outgoing.duration / 2,itemDuration / 2);
    if ((outgoing.effect === "fade-black" || outgoing.effect === "fade-white") && half > 0 && localTime > itemDuration - half) {
      return {opacity:(localTime - (itemDuration - half)) / half,color:outgoing.color};
    }
  }
  return {opacity:0,color:"#000"};
}
function videoTransitionAppearance(index,currentTime,duration,items) {
  if (index > 0) {
    const incoming = transitionSettingsFor(items,index - 1);
    const half = Math.min(incoming.duration / 2,duration / 2);
    if ((incoming.effect === "fade-black" || incoming.effect === "fade-white") && half > 0 && currentTime < half) {
      return {opacity:1 - currentTime / half,color:incoming.color};
    }
  }
  if (index < items.length - 1) {
    const outgoing = transitionSettingsFor(items,index);
    const half = Math.min(outgoing.duration / 2,duration / 2);
    if ((outgoing.effect === "fade-black" || outgoing.effect === "fade-white") && half > 0 && currentTime > duration - half) {
      return {opacity:(currentTime - (duration - half)) / half,color:outgoing.color};
    }
  }
  return {opacity:0,color:"#000"};
}
function drawImageSequenceFrame(items,elapsed,itemDuration,fitMode,targetCanvas = canvas,timeline = null) {
  if (!Array.isArray(items) || !items.length) return;
  const layout = timeline || buildImageTimeline(items,itemDuration);
  let low = 0, high = layout.starts.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (elapsed >= layout.starts[mid]) low = mid;
    else high = mid - 1;
  }
  const index = low;
  const localTime = Math.max(0,elapsed - layout.starts[index]);
  if (index > 0 && layout.overlaps[index - 1] > 0 && localTime < layout.overlaps[index - 1]) {
    const progress = Math.max(0,Math.min(1,localTime / layout.overlaps[index - 1]));
    drawCrossfadeMedia(items[index - 1].image,items[index].image,targetCanvas,fitMode,progress);
    return;
  }
  const appearance = imageTransitionAppearance(index,localTime,itemDuration,items);
  drawTransitionMedia(items[index].image,targetCanvas,fitMode,appearance,appearance.opacity);
}
function drawVideoSequenceFrame(state,items,fitMode,targetCanvas = canvas) {
  if (!state || !state.current || state.current.readyState < 2) return 0;
  if (state.incoming && state.overlap > 0 && state.incoming.readyState >= 2) {
    const progress = Math.max(0,Math.min(1,(state.current.currentTime - state.transitionStart) / state.overlap));
    drawCrossfadeMedia(state.current,state.incoming,targetCanvas,fitMode,progress);
    return progress;
  }
  const item = items[state.index];
  const duration = Number.isFinite(state.current.duration) ? state.current.duration : (item && item.duration);
  const appearance = videoTransitionAppearance(state.index,state.current.currentTime,duration,items);
  drawTransitionMedia(state.current,targetCanvas,fitMode,appearance,appearance.opacity);
  return 0;
}
function drawTransitionMedia(source,targetCanvas,fitMode,settings,opacity) {
  drawMedia(source,targetCanvas,fitMode);
  if (!settings || !Number.isFinite(opacity) || opacity <= 0) return;
  const targetContext = ctxFor(targetCanvas);
  targetContext.save();
  targetContext.globalAlpha = Math.max(0,Math.min(1,opacity));
  targetContext.fillStyle = settings.color || "#000";
  targetContext.fillRect(0,0,targetCanvas.width,targetCanvas.height);
  targetContext.restore();
}
function drawCrossfadeMedia(baseSource, incomingSource, targetCanvas, fitMode, progress) {
  const blend = Math.max(0, Math.min(1, Number(progress) || 0));
  drawMedia(baseSource, targetCanvas, fitMode, true);
  if (blend <= 0 || !transitionCtx) return;
  drawMedia(incomingSource, transitionCanvas, fitMode, true);
  const targetContext = ctxFor(targetCanvas);
  targetContext.save();
  targetContext.globalAlpha = blend;
  targetContext.drawImage(transitionCanvas, 0, 0, targetCanvas.width, targetCanvas.height);
  targetContext.restore();
}
function drawTransitionMedia(source, targetCanvas, fitMode, settings, opacity) {
  drawMedia(source, targetCanvas, fitMode);
  if (!settings || !settings.duration || !Number.isFinite(opacity) || opacity <= 0) return;
  const targetContext = ctxFor(targetCanvas);
  targetContext.save();
  targetContext.globalAlpha = Math.max(0, Math.min(1, opacity));
  targetContext.fillStyle = settings.color;
  targetContext.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
  targetContext.restore();
}
function imageTransitionOpacity(index, localTime, itemCount, itemDuration, settings) {
  if (!settings || settings.effect === "cross-dissolve" || !settings.duration || itemCount < 2) return 0;
  const half = Math.min(settings.duration / 2, itemDuration / 2);
  if (index > 0 && localTime < half) return 1 - localTime / half;
  if (index < itemCount - 1 && localTime > itemDuration - half) return (localTime - (itemDuration - half)) / half;
  return 0;
}
function videoTransitionOpacity(index, currentTime, duration, itemCount, settings) {
  if (!settings || settings.effect === "cross-dissolve" || !settings.duration || itemCount < 2) return 0;
  const half = Math.min(settings.duration / 2, duration / 2);
  if (index > 0 && currentTime < half) return 1 - currentTime / half;
  if (index < itemCount - 1 && currentTime > duration - half) return (currentTime - (duration - half)) / half;
  return 0;
}
function ctxFor(targetCanvas) { return targetCanvas === canvas ? ctx : targetCanvas.getContext("2d"); }

  return {
    TRANSITION_EFFECT_OPTIONS,TRANSITION_DURATION_OPTIONS,transitionSettingsFor,
    crossfadeDurationForPair,imageCrossfadeDuration,buildImageTimeline,
    imageTimelineDuration,videoTimelineDuration,imageTransitionAppearance,
    videoTransitionAppearance,drawImageSequenceFrame,drawVideoSequenceFrame,
    drawMedia,drawTransitionMedia,drawCrossfadeMedia,imageTransitionOpacity,videoTransitionOpacity
  };
}