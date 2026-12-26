export function createVideoPlayer({
  videoEl,transitionVideoEl,setVideoAudioBlend,isExporting,isExportCancelRequested,
  checkExportCancelled,crossfadeDurationForPair,transitionSettingsFor
}) {
  let activePlaybackWait = null;
  let activePreviewVideoWait = null;
  let activeVideoLoadCancel = null;
  let activeTransitionVideoLoadCancel = null;
  // 목록의 길이·해상도 표시용으로 별도의 video 요소를 사용해 미리보기/내보내기 로딩과 분리합니다.
  const metadataProbeEl = document.createElement("video");
  metadataProbeEl.muted = true;
  metadataProbeEl.playsInline = true;
  const metadataProbeCancel = {value:null};
  let metadataProbeQueue = Promise.resolve();

function loadVideoItem(item, element = videoEl, cancelState = null) {
  return new Promise((resolve,reject) => {
    let settled = false;
    let durationRepairState = "idle";
    const isPrimary = element === videoEl;
    const getActiveCancel = () => cancelState
      ? cancelState.value
      : isPrimary ? activeVideoLoadCancel : activeTransitionVideoLoadCancel;
    const setActiveCancel = value => {
      if (cancelState) { cancelState.value = value; return; }
      if (isPrimary) activeVideoLoadCancel = value;
      else activeTransitionVideoLoadCancel = value;
    };
    const cleanup = () => {
      clearTimeout(timer);
      element.removeEventListener("loadedmetadata",onLoaded);
      element.removeEventListener("loadeddata",onLoaded);
      element.removeEventListener("canplay",onLoaded);
      element.removeEventListener("durationchange",onDurationChange);
      element.removeEventListener("seeked",onSeeked);
      element.removeEventListener("timeupdate",onTimeUpdate);
      element.removeEventListener("error",onError);
      element.removeEventListener("abort",onAbort);
    };
    const finish = (callback,value) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (getActiveCancel() === cancelLoad) setActiveCancel(null);
      callback(value);
    };
    const hasValidMetadata = () =>
      Number.isFinite(element.duration) && element.duration > 0 &&
      element.videoWidth > 0 && element.videoHeight > 0;
    const resolveWithMetadata = () => {
      if (element.readyState < 2 || element.seeking || element.currentTime > 0.05 || !hasValidMetadata()) return;
      finish(resolve,{duration:element.duration,width:element.videoWidth,height:element.videoHeight});
    };
    const checkDurationRepair = () => {
      if (durationRepairState === "seek-end") {
        if (!hasValidMetadata() || element.seeking) return;
        // The out-of-range seek is complete only once the browser clamps the
        // position to the discovered end of the WebM stream.
        if (!element.ended && element.currentTime < element.duration - 0.1) return;
        durationRepairState = "seek-start";
        try {
          element.currentTime = 0;
        } catch (error) {
          finish(reject,new Error(item.file.name + " 녹화 WebM의 시작 위치로 돌아가지 못했습니다. (" + (error.message || error) + ")"));
        }
        return;
      }
      if (durationRepairState === "seek-start") resolveWithMetadata();
    };
    const startDurationRepair = () => {
      if (durationRepairState !== "idle") return;
      durationRepairState = "seek-end";
      try {
        // MediaRecorder recordings with timesliced WebM chunks can have no
        // Duration metadata. Seeking far past the end forces duration discovery.
        element.currentTime = 1e101;
      } catch (error) {
        finish(reject,new Error(item.file.name + " 녹화 WebM의 재생 시간을 확인하지 못했습니다. (" + (error.message || error) + ")"));
      }
    };
    const onLoaded = () => {
      if (element.duration === Infinity) {
        startDurationRepair();
        return;
      }
      if (durationRepairState !== "idle") {
        checkDurationRepair();
        return;
      }
      if (element.readyState < 2) return;
      if (!hasValidMetadata()) {
        finish(reject,new Error(item.file.name + " 영상의 길이 또는 해상도를 확인할 수 없습니다."));
        return;
      }
      finish(resolve,{duration:element.duration,width:element.videoWidth,height:element.videoHeight});
    };
    const onDurationChange = () => {
      if (element.duration === Infinity) startDurationRepair();
      else checkDurationRepair();
    };
    const onSeeked = () => checkDurationRepair();
    const onTimeUpdate = () => checkDurationRepair();
    const onError = () => {
      const code = element.error ? element.error.code : 0;
      const reasons = {1:"재생이 중단되었습니다.",2:"파일을 읽는 중 네트워크 오류가 발생했습니다.",3:"영상 디코딩에 실패했습니다.",4:"지원하지 않는 영상 형식 또는 코덱입니다."};
      finish(reject,new Error(item.file.name + " 파일을 열 수 없습니다. " + (reasons[code] || "파일 손상 여부와 브라우저 지원 형식을 확인해주세요.")));
    };
    const onAbort = () => finish(reject,new Error(item.file.name + " 영상 로딩이 중단되었습니다."));
    const cancelLoad = () => {
      const error = new Error("영상 로딩이 취소되었습니다.");
      error.name = "AbortError";
      finish(reject,error);
    };
    const timer = setTimeout(() => finish(reject,new Error(item.file.name + " 영상 정보를 30초 안에 불러오지 못했습니다. 파일 손상 또는 브라우저 호환성을 확인해주세요.")),30000);
    setActiveCancel(cancelLoad);
    element.pause();
    element.preload = "auto";
    element.addEventListener("loadedmetadata",onLoaded);
    element.addEventListener("loadeddata",onLoaded);
    element.addEventListener("canplay",onLoaded);
    element.addEventListener("durationchange",onDurationChange);
    element.addEventListener("seeked",onSeeked);
    element.addEventListener("timeupdate",onTimeUpdate);
    element.addEventListener("error",onError);
    element.addEventListener("abort",onAbort);
    element.src = item.url;
    element.load();
    if (element.readyState >= 2) onLoaded();
  });
}
function waitForVideoEnd(item, timeoutMs, element = videoEl, shouldCancel = () => false) {
  let cancelWait;
  const promise = new Promise((resolve, reject) => {
    let settled = false;
    let pollTimer = null;
    const cleanup = () => {
      clearTimeout(timer);
      if (pollTimer) clearTimeout(pollTimer);
      element.removeEventListener("ended", onEnded);
      element.removeEventListener("error", onError);
      element.removeEventListener("abort", onAbort);
    };
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback(value);
    };
    const onEnded = () => finish(resolve);
    const onError = () => finish(reject, new Error(item.file.name + " 재생 중 오류가 발생했습니다. 영상 코덱 또는 파일 손상 여부를 확인해주세요."));
    const onAbort = () => finish(reject, new Error(item.file.name + " 재생이 중단되었습니다."));
    const pollCancel = () => {
      if (settled) return;
      if (shouldCancel()) {
        const error = new Error("영상 재생이 취소되었습니다."); error.name = "AbortError";
        finish(reject, error); return;
      }
      pollTimer = setTimeout(pollCancel, 100);
    };
    const timer = setTimeout(() => finish(reject, new Error(item.file.name + " 재생이 완료되지 않았습니다.")), timeoutMs);
    cancelWait = () => { const error = new Error(item.file.name + " 재생 대기가 취소되었습니다."); error.name = "AbortError"; finish(reject, error); };
    element.addEventListener("ended", onEnded);
    element.addEventListener("error", onError);
    element.addEventListener("abort", onAbort);
    if (element.ended) finish(resolve);
    else pollCancel();
  });
  return {promise, cancel:() => cancelWait && cancelWait()};
}
function waitForVideoTime(element, targetTime, item, timeoutMs, shouldCancel = () => false) {
  let cancelWait;
  const promise = new Promise((resolve, reject) => {
    let settled = false;
    let pollTimer = null;
    const cleanup = () => {
      clearTimeout(timer);
      if (pollTimer) clearTimeout(pollTimer);
      element.removeEventListener("error", onError);
      element.removeEventListener("abort", onAbort);
    };
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback(value);
    };
    const onError = () => finish(reject, new Error(item.file.name + " 전환 중 영상 재생 오류가 발생했습니다."));
    const onAbort = () => finish(reject, new Error(item.file.name + " 전환 중 영상 재생이 중단되었습니다."));
    const poll = () => {
      if (settled) return;
      if (shouldCancel()) {
        const error = new Error("영상 전환이 취소되었습니다."); error.name = "AbortError"; finish(reject, error); return;
      }
      if (element.currentTime >= targetTime || element.ended) { finish(resolve); return; }
      pollTimer = setTimeout(poll, 25);
    };
    const timer = setTimeout(() => finish(reject, new Error(item.file.name + " 전환 시점을 기다리는 시간이 초과되었습니다.")), timeoutMs);
    cancelWait = () => { const error = new Error("영상 전환 대기가 취소되었습니다."); error.name = "AbortError"; finish(reject, error); };
    element.addEventListener("error", onError);
    element.addEventListener("abort", onAbort);
    poll();
  });
  return {promise, cancel:() => cancelWait && cancelWait()};
}
function readVideoMetadata(item) {
  const run = metadataProbeQueue.then(async () => {
    try {
      return await loadVideoItem(item, metadataProbeEl, metadataProbeCancel);
    } finally {
      metadataProbeEl.removeAttribute("src");
      metadataProbeEl.load();
    }
  });
  metadataProbeQueue = run.catch(() => {});
  return run;
}
function cancelMetadataProbe() {
  if (metadataProbeCancel.value) metadataProbeCancel.value();
}
async function prepareVideoMetadata(items) {
  const results = [];
  for (const item of items) {
    const metadata = await loadVideoItem(item, videoEl);
    if (isExporting()) checkExportCancelled();
    item.duration = metadata.duration; item.width = metadata.width; item.height = metadata.height;
    results.push(metadata);
  }
  return results;
}
async function playVideoSequence(items, onState, options = {}) {
  const shouldCancel = options.shouldCancel || (() => false);
  const preview = Boolean(options.preview);
  let current = videoEl;
  let incoming = transitionVideoEl;
  const checkCancelled = () => {
    if (shouldCancel() || (isExporting() && isExportCancelRequested())) {
      const error = new Error("영상 이어붙이기가 취소되었습니다."); error.name = "AbortError"; throw error;
    }
  };
  const setState = state => { if (typeof onState === "function") onState(state); };
  const waitForCurrentEnd = async item => {
    const waiter = waitForVideoEnd(item, Math.max(30000, (item.duration + 10) * 1000), current, shouldCancel);
    if (preview) activePreviewVideoWait = waiter;
    else activePlaybackWait = waiter;
    try { await waiter.promise; }
    finally {
      if (preview && activePreviewVideoWait === waiter) activePreviewVideoWait = null;
      if (!preview && activePlaybackWait === waiter) activePlaybackWait = null;
    }
  };
  if (!Array.isArray(items) || !items.length) throw new Error("재생할 동영상이 없습니다.");
  try {
    await loadVideoItem(items[0], current);
    for (let index = 0; index < items.length; index++) {
      checkCancelled();
      const item = items[index];
      const nextItem = items[index + 1];
      const overlap = nextItem ? crossfadeDurationForPair(item.duration,nextItem.duration,transitionSettingsFor(items,index)) : 0;

      // Start loading the following clip while the current clip is playing.
      // The promise resolves to a result object so a fast load failure is handled at the boundary.
      const nextLoad = nextItem
        ? loadVideoItem(nextItem, incoming).then(() => ({error:null}), error => ({error}))
        : Promise.resolve({error:null});

      // On the first segment, make sure the next clip is decoded before recording starts.
      if (index === 0 && nextItem) {
        const firstNext = await nextLoad;
        if (firstNext.error) throw firstNext.error;
      }
      checkCancelled();

      if (index === 0) current.currentTime = 0;
      const initialState = {current,incoming:null,index,overlap:0,transitionStart:0};
      if (index === 0 && typeof options.onReady === "function") {
        // Export can draw the decoded first frame and start the recorder at this point.
        await options.onReady(initialState);
        checkCancelled();
      }
      await current.play();
      setState(initialState);

      if (!nextItem) {
        await waitForCurrentEnd(item);
        break;
      }

      if (overlap > 0) {
        const targetTime = Math.max(0, item.duration - overlap);
        const timeWait = waitForVideoTime(current, targetTime, item, Math.max(30000, (item.duration + 10) * 1000), shouldCancel);
        await timeWait.promise;
        checkCancelled();

        // Do not let the outgoing clip run past the transition point while the
        // incoming clip is still decoding. Hold the last frame until it is ready.
        current.pause();
        const loaded = await nextLoad;
        if (loaded.error) throw loaded.error;

        incoming.currentTime = 0;
        const transitionStart = current.currentTime;
        const transitionState = {current,incoming,index,overlap,transitionStart};
        setState(transitionState);
        await Promise.all([current.play(),incoming.play()]);
        await waitForCurrentEnd(item);
      } else {
        await waitForCurrentEnd(item);
        checkCancelled();
        const loaded = await nextLoad;
        if (loaded.error) throw loaded.error;
        incoming.currentTime = 0;
        await incoming.play();
      }

      checkCancelled();
      current.pause();
      [current,incoming] = [incoming,current];
      setVideoAudioBlend(0,current,null);
      setState({current,incoming:null,index:index + 1,overlap:0,transitionStart:0});
    }
  } finally {
    current.pause(); incoming.pause();
    setVideoAudioBlend(0,current,null);
  }
}

  function cancelPreviewWait() {
    if (activePreviewVideoWait) { activePreviewVideoWait.cancel(); activePreviewVideoWait = null; }
  }
  function cancelPlaybackWait() {
    if (activePlaybackWait) { activePlaybackWait.cancel(); activePlaybackWait = null; }
  }
  function cancelLoads() {
    if (activeVideoLoadCancel) activeVideoLoadCancel();
    if (activeTransitionVideoLoadCancel) activeTransitionVideoLoadCancel();
  }
  function cancelAll() {
    cancelPreviewWait();
    cancelPlaybackWait();
    cancelLoads();
  }
  return {
    loadVideoItem,waitForVideoEnd,waitForVideoTime,prepareVideoMetadata,playVideoSequence,
    readVideoMetadata,cancelMetadataProbe,
    cancelPreviewWait,cancelPlaybackWait,cancelLoads,cancelAll
  };
}