
import {formatBytes,formatDuration,escapeHtml,loadImage,hasExpectedFileType,validateAudioFile} from "./media-utils.js";
import {registerEditorMode,initializeEditorModeManager} from "./mode-manager.js";
import {createMediaManager} from "./media-manager.js";
import {createTransitionEngine} from "./transition-engine.js";
import {createAudioManager} from "./audio-manager.js";
import {createVideoPlayer} from "./video-player.js";
import {createRecorderTools} from "./recorder.js";
import {createMp4Exporter} from "./mp4-exporter.js";
const $ = id => document.getElementById(id);
const videoEl = $("previewVideo");
const transitionVideoEl = $("transitionVideo");
const canvas = $("previewCanvas");
const previewStage = document.querySelector(".ve-preview");
const ctx = canvas.getContext("2d");
const transitionCanvas = document.createElement("canvas");
const transitionCtx = transitionCanvas.getContext("2d");
const statusEl = $("status");
const progressEl = $("progress");
const downloadArea = $("downloadArea");
const videoInput = $("videoFiles");
const imageInput = $("imageFiles");
const audioInput = $("audioFile");
const bgAudio = new Audio();
bgAudio.preload = "auto";
let videoItems = [];
let imageItems = [];
let audioUrl = "";
let audioFile = null;
let audioDuration = 0;
let audioLoading = false;
let outputUrl = "";
let previewUrls = [];
let previewFrame = 0;
let previewRunning = false;
let previewPreparing = false;
let pendingImageImports = 0;
let exporting = false;
let activeSession = 0;
let videoAudioEnabled = true;
let internalDrag = null;

// 브라우저 메모리 보호를 위한 상한값
const MAX_INPUT_BYTES = 1024 * 1024 * 1024; // 미디어와 배경음악을 합산한 입력 파일 최대 1GB
const MAX_AUDIO_BYTES = 256 * 1024 * 1024; // 배경음악 단일 파일 최대 256MB
const MAX_AUDIO_DURATION_SECONDS = 4 * 60 * 60; // 배경음악 최대 4시간
const MAX_RECORDED_BYTES = 512 * 1024 * 1024; // 녹화 중간 파일 최대 512MB
const MAX_DECODED_IMAGE_BYTES = 256 * 1024 * 1024; // 이미지 디코딩 예상 메모리 상한 256MiB
const MAX_SINGLE_VIDEO_BYTES = 512 * 1024 * 1024; // 기본 편집 동영상 파일 단일 상한 512MiB
const MAX_CANVAS_DIMENSION = 4096; // 브라우저 Canvas 호환성을 위한 한 변의 상한
const MAX_CANVAS_PIXELS = 1920 * 1080; // 출력 Canvas 총 픽셀 상한
let activeFFmpeg = null;
let exportCancelRequested = false;
let backgroundVisibilityCancel = false;

const transitionEngine = createTransitionEngine({canvas,ctx,transitionCanvas,transitionCtx});
const {
  TRANSITION_EFFECT_OPTIONS,TRANSITION_DURATION_OPTIONS,transitionSettingsFor,
  crossfadeDurationForPair,imageCrossfadeDuration,buildImageTimeline,
  imageTimelineDuration,videoTimelineDuration,imageTransitionAppearance,
  videoTransitionAppearance,drawImageSequenceFrame,drawVideoSequenceFrame
} = transitionEngine;
const audioManager = createAudioManager({
  videoEl,transitionVideoEl,bgAudio,getVideoAudioEnabled:()=>videoAudioEnabled,
  getVideoVolume:()=>Number($("audioVolume").value)/100
});
const {ensureAudioGraph,setVideoAudioBlend} = audioManager;
const recorderTools = createRecorderTools({
  canvas,transitionCanvas,ctx,transitionCtx,previewStage,
  maxCanvasDimension:MAX_CANVAS_DIMENSION,maxCanvasPixels:MAX_CANVAS_PIXELS
});
const {
  supportedRecorderType,getSupportError,validateCanvasDimensions,
  updatePreviewStageSize,applyCanvasDimensions
} = recorderTools;
const videoPlayer = createVideoPlayer({
  videoEl,transitionVideoEl,setVideoAudioBlend,
  isExporting:()=>exporting,isExportCancelRequested:()=>exportCancelRequested,
  checkExportCancelled,crossfadeDurationForPair,transitionSettingsFor
});
const {prepareVideoMetadata,playVideoSequence,readVideoMetadata} = videoPlayer;
const mediaManager = createMediaManager({
  videoItems,imageItems,loadImage,hasExpectedFileType,
  maxDecodedImageBytes:MAX_DECODED_IMAGE_BYTES,
  maxInputBytes:MAX_INPUT_BYTES,
  maxSingleVideoBytes:MAX_SINGLE_VIDEO_BYTES,
  getAdditionalInputBytes:()=>audioFile ? audioFile.size : 0,
  isBusy:()=>previewBusy() || exporting || pendingImageImports > 0,
  beginPendingImageImport:()=>{pendingImageImports++;updateButtons();},
  endPendingImageImport:()=>{pendingImageImports=Math.max(0,pendingImageImports-1);updateButtons();},
  renderList,updateButtons,setStatus,revokeUrl,onChange:markOutputStale,
  readVideoMetadata,refreshVideoItem:updateVideoItemMeta
});
const addFiles = mediaManager.addFiles;
const mp4Exporter = createMp4Exporter({
  checkExportCancelled,isCancelRequested:()=>exportCancelRequested,
  getActiveFFmpeg:()=>activeFFmpeg,setActiveFFmpeg:value=>{activeFFmpeg=value;},
  progressEl,setStatus,revokeUrl,getOutputUrl:()=>outputUrl,setOutputUrl:value=>{outputUrl=value;},
  downloadLink:$("downloadLink"),downloadArea
});
const {convertToMp4} = mp4Exporter;

function setStatus(message, type = "") {
  statusEl.textContent = String(message || "");
  statusEl.className = "ve-status" + (type ? " " + type : "");
}
function markOutputStale() {
  progressEl.classList.add("ve-hidden");
  if (!outputUrl) return;
  $("downloadLink").textContent = "이전에 만든 MP4 다운로드";
  downloadArea.style.display = "block";
}
function revokeUrl(url) {
  if (url) { try { URL.revokeObjectURL(url); } catch (error) { console.warn("URL 정리 실패:", error); } }
}
function updateAudioFileInfo() {
  const info = $("audioFileInfo");
  const name = $("audioFileName");
  if (!info || !name) return;
  const hasAudio = Boolean(audioFile && audioUrl);
  name.textContent = hasAudio ? audioFile.name : "";
  info.classList.toggle("ve-hidden",!hasAudio);
}
function stopStreamTracks(...streams) {
  streams.filter(Boolean).forEach(stream => {
    try { stream.getTracks().forEach(track => { try { track.stop(); } catch (_) {} }); }
    catch (error) { console.warn("미디어 트랙 정리 실패:", error); }
  });
}
function stopMediaPlayback() {
  try { videoEl.pause(); } catch (_) {}
  try { transitionVideoEl.pause(); } catch (_) {}
  try { bgAudio.pause(); } catch (_) {}
}
function stopRecorder(recorder) {
  if (recorder && recorder.state !== "inactive") {
    try { recorder.stop(); } catch (error) { console.warn("녹화기 종료 실패:", error); }
  }
}
function currentMode() { return $("sourceMode").value; }
function activeItems() { return currentMode() === "videos" ? videoItems : imageItems; }
function ready() { return currentMode() === "videos" ? videoItems.length > 0 : imageItems.length > 0; }
function previewBusy() { return previewPreparing || previewRunning; }
function updateButtons() {
  const listLocked = exporting || previewBusy() || pendingImageImports > 0;
  const canRun = ready() && !listLocked;
  $("previewBtn").disabled = !canRun;
  const supportError = getSupportError();
  $("exportBtn").disabled = !canRun || Boolean(supportError);
  const supportNotice = $("supportNotice");
  if (supportNotice) {
    supportNotice.textContent = supportError || "";
    supportNotice.classList.toggle("ve-hidden",!supportError);
  }
  $("stopBtn").disabled = !previewBusy() || exporting;
  $("cancelExportBtn").disabled = !exporting;
  $("cancelExportBtn").classList.toggle("ve-hidden", !exporting);
  videoInput.disabled = listLocked;
  imageInput.disabled = listLocked;
  audioInput.disabled = listLocked || audioLoading;
  const removeAudioButton = $("removeAudioBtn");
  if (removeAudioButton) removeAudioButton.disabled = listLocked || audioLoading || !audioFile;
  $("sourceMode").disabled = listLocked;
  document.querySelectorAll(".ve-mode-button, #mobileSourceMode").forEach(control => { control.disabled = listLocked; });
  document.querySelectorAll(".ve-list .ve-item").forEach(row => {
    row.draggable = !listLocked;
    const itemCount = row.dataset.kind === "videos" ? videoItems.length : imageItems.length;
    const itemIndex = Number(row.dataset.index);
    row.querySelectorAll("button[data-action]").forEach(control => {
      const action = control.dataset.action;
      const boundaryDisabled = (action === "up" && itemIndex === 0) ||
        (action === "down" && itemIndex === itemCount - 1);
      control.disabled = listLocked || boundaryDisabled;
    });
    const effectSelect = row.querySelector('select[data-transition="effect"]');
    row.querySelectorAll('select[data-transition]').forEach(control => {
      const durationDisabled = control.dataset.transition === "duration" && effectSelect && effectSelect.value === "none";
      control.disabled = listLocked || Boolean(durationDisabled);
    });
  });
}
function videoItemDetail(item) {
  const parts = [];
  const duration = formatDuration(item.duration);
  if (duration) parts.push(duration);
  if (Number(item.width) > 0 && Number(item.height) > 0) parts.push(item.width + " × " + item.height);
  const size = formatBytes(item.file && item.file.size);
  if (size) parts.push(size);
  return parts.join(" · ");
}
function updateVideoItemMeta(item) {
  const index = videoItems.indexOf(item);
  if (index < 0) return;
  const row = document.querySelector('#videoList .ve-item[data-kind="videos"][data-index="' + index + '"]');
  const meta = row && row.querySelector(".ve-meta");
  if (meta) meta.textContent = videoItemDetail(item);
}
function resetPreviewPlaceholder() {
  canvas.classList.add("ve-hidden");
  videoEl.classList.add("ve-hidden");
  transitionVideoEl.classList.add("ve-hidden");
  if (canvas.width && canvas.height) ctx.clearRect(0,0,canvas.width,canvas.height);
  const placeholder = $("placeholder");
  if (placeholder) placeholder.classList.remove("ve-hidden");
}
function renderList(kind) {
  const items = kind === "videos" ? videoItems : imageItems;
  const target = $(kind === "videos" ? "videoList" : "imageList");
  if (!items.length) {
    target.innerHTML = '<div class="ve-empty">' + (kind === "videos" ? "추가된 동영상이 없습니다." : "추가된 이미지가 없습니다.") + '</div>';
    return;
  }
  target.innerHTML = items.map((item, index) => {
    const detail = kind === "videos" ? videoItemDetail(item) : item.width + " × " + item.height;
    const effect = TRANSITION_EFFECT_OPTIONS.some(option => option.value === item.transitionEffect) ? item.transitionEffect : "none";
    const duration = TRANSITION_DURATION_OPTIONS.includes(String(item.transitionDuration)) ? String(item.transitionDuration) : "1";
    const transitionControls = index < items.length - 1
      ? '<div class="ve-transition"><span>다음 장면 전환</span>' +
        '<select class="ve-effect" data-transition="effect" aria-label="' + (index + 1) + '번 장면 뒤 전환 효과">' +
        TRANSITION_EFFECT_OPTIONS.map(option => '<option value="' + option.value + '"' + (effect === option.value ? " selected" : "") + '>' + option.label + '</option>').join("") +
        '</select><select class="ve-duration" data-transition="duration" aria-label="' + (index + 1) + '번 전환 시간"' + (effect === "none" ? " disabled" : "") + '>' +
        TRANSITION_DURATION_OPTIONS.map(value => '<option value="' + value + '"' + (duration === value ? " selected" : "") + '>' + value + '초</option>').join("") +
        '</select></div>'
      : "";
    const thumbnail = kind === "videos"
      ? '<video class="ve-thumb" src="' + item.url + '" muted playsinline preload="metadata" aria-label="동영상 첫 프레임 미리보기"></video>'
      : '<img class="ve-thumb" src="' + item.url + '" alt="이미지 미리보기">';
    return '<div class="ve-item" draggable="true" data-kind="' + kind + '" data-index="' + index + '">' +
      '<span class="ve-grip" title="드래그하여 순서 변경">⠿</span>' +
      thumbnail +
      '<div class="ve-name-wrap"><div class="ve-name" title="' + escapeHtml(item.file.name) + '">' + escapeHtml(item.file.name) + '</div><div class="ve-meta">' + escapeHtml(detail) + '</div>' + transitionControls + '</div>' +
      '<div class="ve-actions"><button class="ve-btn" type="button" data-action="up" aria-label="위로" title="위로" ' + (index === 0 ? "disabled" : "") + '>↑</button>' +
      '<button class="ve-btn" type="button" data-action="down" aria-label="아래로" title="아래로" ' + (index === items.length - 1 ? "disabled" : "") + '>↓</button>' +
      '<button class="ve-btn danger" type="button" data-action="remove" aria-label="삭제" title="삭제">×</button></div></div>';
  }).join("");
  target.querySelectorAll(".ve-item").forEach(row => {
    row.addEventListener("dragstart", event => {
      if (previewBusy() || exporting || pendingImageImports > 0) { event.preventDefault(); return; }
      const dragIndex = Number(row.dataset.index);
      if (!Number.isInteger(dragIndex)) { event.preventDefault(); return; }
      internalDrag = {kind,index:dragIndex};
      event.dataTransfer.setData("text/plain", String(dragIndex));
      event.dataTransfer.effectAllowed = "move";
      row.classList.add("dragging");
    });
    row.addEventListener("dragend", () => { internalDrag = null; row.classList.remove("dragging"); });
    row.addEventListener("dragover", event => { event.preventDefault(); if (previewBusy() || exporting || pendingImageImports > 0) return; row.classList.add("drag-over"); });
    row.addEventListener("dragleave", () => row.classList.remove("drag-over"));
    row.addEventListener("drop", event => {
      event.preventDefault(); row.classList.remove("drag-over");
      if (previewBusy() || exporting || pendingImageImports > 0) return;
      const drag = internalDrag;
      internalDrag = null;
      if (!drag || drag.kind !== kind) return;
      const from = drag.index;
      const to = Number(row.dataset.index);
      const list = kind === "videos" ? videoItems : imageItems;
      if (!Number.isInteger(from) || from < 0 || from >= list.length ||
          !Number.isInteger(to) || to < 0 || to >= list.length || from === to) return;
      const moved = list.splice(from, 1)[0];
      if (!moved) return;
      list.splice(to, 0, moved);
      renderList(kind); updateButtons();
      markOutputStale();
    });
    row.querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
      if (previewBusy() || exporting || pendingImageImports > 0) return;
      const list = kind === "videos" ? videoItems : imageItems;
      const index = Number(row.dataset.index), action = button.dataset.action;
      if (action === "remove") { const removed = list.splice(index, 1)[0]; if (removed) revokeUrl(removed.url); }
      if (action === "up" && index > 0) [list[index - 1], list[index]] = [list[index], list[index - 1]];
      if (action === "down" && index < list.length - 1) [list[index + 1], list[index]] = [list[index], list[index + 1]];
      renderList(kind); updateButtons();
      markOutputStale();
      if (action === "remove" && kind === currentMode() && !list.length) {
        resetPreviewPlaceholder();
        setStatus("먼저 동영상 또는 이미지를 추가하세요.");
      } else {
        setStatus("목록을 업데이트했습니다.");
      }
    }));
    row.querySelectorAll("select[data-transition]").forEach(select => select.addEventListener("change", () => {
      if (previewBusy() || exporting || pendingImageImports > 0) return;
      const list = kind === "videos" ? videoItems : imageItems;
      const index = Number(row.dataset.index);
      const item = list[index];
      if (!item || index >= list.length - 1) return;
      if (select.dataset.transition === "effect") {
        item.transitionEffect = select.value;
        const durationSelect = row.querySelector('select[data-transition="duration"]');
        if (durationSelect) durationSelect.disabled = item.transitionEffect === "none";
      } else if (select.dataset.transition === "duration") {
        item.transitionDuration = Number(select.value) || 1;
      }
      if (previewRunning) stopPreview();
      markOutputStale();
      setStatus((index + 1) + "번 장면과 " + (index + 2) + "번 장면 사이의 전환 설정을 변경했습니다.");
    }));
  });
}
function syncModeNavigation() {
  const mode = currentMode();
  const images = mode === "images";
  document.querySelectorAll(".ve-mode-button").forEach(button => {
    const active = button.dataset.mode === mode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const mobileMode = $("mobileSourceMode");
  if (mobileMode) mobileMode.value = mode;
  const heading = $("modeHeading");
  if (heading) heading.textContent = images ? "이미지 슬라이드쇼" : "동영상 이어붙이기";
  const description = $("modeDescription");
  if (description) description.textContent = images
    ? "여러 이미지를 원하는 순서로 배치하고 표시 시간과 장면 전환 효과를 설정합니다."
    : "여러 동영상을 원하는 순서로 배치하고 장면 전환 효과를 설정합니다.";
}
function setModeUI() {
  if (previewBusy() || exporting || pendingImageImports > 0) { updateButtons(); return; }
  markOutputStale();
  const images = currentMode() === "images";
  syncModeNavigation();
  $("videoSourceField").classList.toggle("ve-hidden", images);
  $("imageSourceField").classList.toggle("ve-hidden", !images);
  $("slideDurationField").classList.toggle("ve-hidden", !images);
  videoEl.classList.add("ve-hidden"); canvas.classList.add("ve-hidden");
  $("placeholder").classList.remove("ve-hidden");
  stopPreview();
  updateButtons();
  setStatus(images ? "슬라이드쇼에 사용할 이미지를 추가하세요." : "이어붙일 동영상 파일을 추가하세요.");
}
function stopPreview() {
  activeSession++;
  previewRunning = false;
  previewPreparing = false;
  if (previewFrame) cancelAnimationFrame(previewFrame);
  previewFrame = 0;
  videoEl.pause(); transitionVideoEl.pause(); bgAudio.pause(); bgAudio.currentTime = 0;
  videoPlayer.cancelPreviewWait();
  videoPlayer.cancelLoads();
  videoEl.onended = null; transitionVideoEl.onended = null;
  setVideoAudioBlend(0);
  updateButtons();
}
function chooseCanvasSize(width, height) {
  const mode = $("resolution").value;
  const profiles = {
    source: {
      landscapeWidth:1920, landscapeHeight:1080,
      portraitWidth:1080, portraitHeight:1920,
      maxPixels:1920 * 1080, allowUpscale:false
    },
    "1080": {
      landscapeWidth:1920, landscapeHeight:1080,
      portraitWidth:1080, portraitHeight:1920,
      maxPixels:1920 * 1080, allowUpscale:true
    },
    "720": {
      landscapeWidth:1280, landscapeHeight:720,
      portraitWidth:720, portraitHeight:1280,
      maxPixels:1280 * 720, allowUpscale:true
    }
  };
  const profile = profiles[mode] || profiles.source;
  const sourceWidth = Number(width);
  const sourceHeight = Number(height);
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error("미디어의 가로·세로 해상도를 확인할 수 없습니다.");
  }
  const portrait = sourceHeight > sourceWidth;
  const maxWidth = portrait ? profile.portraitWidth : profile.landscapeWidth;
  const maxHeight = portrait ? profile.portraitHeight : profile.landscapeHeight;

  // 원본 유지 모드는 축소만 허용하고, HD/Full HD 모드는 목표 크기까지 확대할 수 있습니다.
  const scale = Math.min(
    profile.allowUpscale ? Number.POSITIVE_INFINITY : 1,
    maxWidth / sourceWidth,
    maxHeight / sourceHeight,
    Math.sqrt(profile.maxPixels / (sourceWidth * sourceHeight))
  );
  // 브라우저 Canvas의 최대 한 변과 전체 픽셀 제한을 마지막으로 적용합니다.
  const safeScale = Math.min(
    scale,
    MAX_CANVAS_DIMENSION / sourceWidth,
    MAX_CANVAS_DIMENSION / sourceHeight,
    Math.sqrt(MAX_CANVAS_PIXELS / (sourceWidth * sourceHeight))
  );
  const outputWidth = Math.max(2, Math.floor(sourceWidth * safeScale / 2) * 2);
  const outputHeight = Math.max(2, Math.floor(sourceHeight * safeScale / 2) * 2);
  validateCanvasDimensions(outputWidth,outputHeight);
  return {width:outputWidth,height:outputHeight,portrait};
}
function getCanvasDimensions(mode, items) {
  if (!Array.isArray(items) || !items.length) {
    throw new Error("출력 화면을 결정할 미디어 파일이 없습니다.");
  }
  // 첫 번째 파일이 출력 화면의 방향과 기준 비율을 결정합니다.
  const first = items[0];
  const width = Number(first.width);
  const height = Number(first.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("첫 번째 파일의 해상도를 확인할 수 없습니다. 파일을 다시 불러와주세요.");
  }
  return chooseCanvasSize(width,height);
}
function previewImages() {
  stopPreview();
  const session = activeSession;
  const items = imageItems.map(item => ({...item}));
  const dimensions = getCanvasDimensions("images", items);
  applyCanvasDimensions(dimensions.width,dimensions.height);
  videoEl.classList.add("ve-hidden"); canvas.classList.remove("ve-hidden");
  $("placeholder").classList.add("ve-hidden");
  const seconds = Number($("slideDuration").value) || 3;
  const timeline = buildImageTimeline(items,seconds);
  const total = timeline.total;
  const start = performance.now();
  if (audioUrl) {
    bgAudio.currentTime = 0;
    bgAudio.loop = true;
    bgAudio.volume = Number($("audioVolume").value) / 100;
    bgAudio.play().catch(() => setStatus("슬라이드쇼 미리보기는 시작했지만 오디오 자동 재생이 차단되었습니다.", "error"));
  }
  const render = () => {
    if (session !== activeSession) return;
    const elapsed = (performance.now() - start) / 1000;
    drawImageSequenceFrame(items,elapsed,seconds,$("fitMode").value,canvas,timeline);
    if (elapsed >= total) { stopPreview(); setStatus("슬라이드쇼 미리보기가 끝났습니다.", "success"); return; }
    previewFrame = requestAnimationFrame(render);
  };
  previewRunning = true;
  updateButtons();
  render();
}
async function previewVideos() {
  stopPreview();
  const session = activeSession;
  const items = videoItems.map(item => ({...item}));
  previewPreparing = true;
  updateButtons();
  try {
    await ensureAudioGraph();
    if (session !== activeSession) return;
    const metadata = await prepareVideoMetadata(items);
    if (session !== activeSession) return;
    const dimensions = getCanvasDimensions("videos", items);
    applyCanvasDimensions(dimensions.width,dimensions.height);
    videoEl.classList.add("ve-hidden"); transitionVideoEl.classList.add("ve-hidden"); canvas.classList.remove("ve-hidden");
    $("placeholder").classList.add("ve-hidden");
    const useBackground = Boolean(audioUrl);
    videoAudioEnabled = !useBackground && !$("muteSource").checked;
    videoEl.muted = false; transitionVideoEl.muted = false;
    setVideoAudioBlend(0);
    if (useBackground) {
      bgAudio.currentTime = 0; bgAudio.loop = true;
      bgAudio.volume = Number($("audioVolume").value) / 100;
      bgAudio.play().catch(()=>{});
    }
    let videoState = {current:videoEl,incoming:null,index:0,overlap:0,transitionStart:0};
    previewPreparing = false;
    previewRunning = true;
    updateButtons();
    const draw = () => {
      if (session !== activeSession) return;
      if (videoState && videoState.current && !videoState.current.paused) {
        const blend = drawVideoSequenceFrame(videoState,items,$("fitMode").value);
        setVideoAudioBlend(blend,videoState.current,videoState.incoming);
      }
      previewFrame = requestAnimationFrame(draw);
    };
    draw();
    await playVideoSequence(items,state=>{videoState=state;},{preview:true,shouldCancel:()=>session !== activeSession});
    if (session === activeSession) {
      stopPreview();
      setStatus(metadata.length + "개 동영상 미리보기가 끝났습니다. 출력 크기: " + dimensions.width + "×" + dimensions.height + (dimensions.portrait ? " (세로형)" : " (가로형)"),"success");
    }
  } catch (error) {
    if (session !== activeSession || error.name === "AbortError") return;
    stopPreview();
    setStatus(friendlyError(error),"error");
  }
}
async function startPreview() {
  if (!ready() || exporting || previewBusy() || pendingImageImports > 0) return;
  if (currentMode() === "images") previewImages();
  else await previewVideos();
}
function setExporting(value) {
  exporting = value;
  // Lock every editor control inside the actual application wrapper.
  // Keep the cancel button available so a running export can always be stopped.
  document.querySelectorAll(".ve-wrap input,.ve-wrap select,.ve-wrap button").forEach(control => {
    const independentModePanel = control.closest(".ve-trim-panel, .ve-resize-panel");
    if (control.id !== "cancelExportBtn" && !independentModePanel) control.disabled = value;
  });
  updateButtons();
}
function checkExportCancelled() {
  if (exportCancelRequested) { const error = new Error("사용자가 작업을 중단했습니다."); error.name = "AbortError"; throw error; }
}
function cancelExport() {
  if (!exporting || exportCancelRequested) return;
  exportCancelRequested = true;
  videoPlayer.cancelAll();
  videoEl.pause(); transitionVideoEl.pause(); bgAudio.pause();
  if (activeFFmpeg) { try { activeFFmpeg.terminate(); } catch (error) { console.warn("FFmpeg 중단 실패:", error); } }
  setStatus("작업 중단을 요청했습니다. 현재 처리 단계를 정리하고 있습니다.");
}
async function waitForExport(durationMs, getStopError = () => null) {
  const endAt = performance.now() + durationMs;
  while (performance.now() < endAt) {
    checkExportCancelled();
    const stopError = getStopError();
    if (stopError) throw stopError;
    await new Promise(resolve => setTimeout(resolve, Math.min(200, endAt - performance.now())));
  }
  checkExportCancelled();
  const stopError = getStopError();
  if (stopError) throw stopError;
}
async function exportVideo() {
  if (document.hidden) { setStatus("브라우저 탭이 활성화된 상태에서 MP4 제작을 시작해주세요.","error"); return; }
  if (exporting || !ready() || previewBusy() || pendingImageImports > 0) return;
  const supportError = getSupportError();
  if (supportError) { setStatus(supportError, "error"); return; }
  stopPreview();
  markOutputStale();
  const snapshot = {mode:currentMode(),videos:videoItems.map(item=>({...item})),images:imageItems.map(item=>({...item})),slideSeconds:Number($("slideDuration").value)||3,
    fit:$("fitMode").value,volume:Number($("audioVolume").value)/100,mute:$("muteSource").checked,resolution:$("resolution").value,audioUrl,audioFile,audioDuration};
  const selectedFiles = snapshot.mode === "videos" ? snapshot.videos.map(item => item.file) : snapshot.images.map(item => item.file);
  const mediaBytes = selectedFiles.reduce((sum, file) => sum + file.size, 0);
  const audioBytes = snapshot.audioFile ? snapshot.audioFile.size : 0;
  const totalBytes = mediaBytes + audioBytes;
  if (!selectedFiles.length || selectedFiles.some(file => !file || !Number.isFinite(file.size))) {
    setStatus("선택한 미디어 파일을 확인할 수 없습니다. 파일을 다시 추가해주세요.", "error");
    return;
  }
  if (totalBytes > MAX_INPUT_BYTES) {
    setStatus("동영상·이미지와 배경음악을 합산한 입력 용량이 1GB를 초과합니다. 파일 수 또는 용량을 줄여주세요.", "error");
    return;
  }
  exportCancelRequested = false;
  setExporting(true);
  progressEl.classList.remove("ve-hidden"); progressEl.value = 0;
  const chunks = [];
  let recordedBytes = 0;
  let recordingLimitError = null;
  let recorder = null, canvasStream = null, combinedStream = null, raf = 0;
  let audioStarted = false;
  try {
    setStatus("미디어 파일을 준비하고 있습니다.");
    if (snapshot.mode === "videos") await prepareVideoMetadata(snapshot.videos);
    const first = snapshot.mode === "videos" ? snapshot.videos[0] : snapshot.images[0];
    const dims = getCanvasDimensions(snapshot.mode, snapshot.mode === "videos" ? snapshot.videos : snapshot.images);
    applyCanvasDimensions(dims.width,dims.height);
    const recordingBitrate = dims.width * dims.height > 1280 * 720 ? 8000000 : 5000000;
    setStatus("출력 화면 준비 완료: " + dims.width + "×" + dims.height + (dims.portrait ? " (세로형)" : " (가로형)") + ". 미디어를 처리하고 있습니다.");
    const imageTimeline = snapshot.mode === "images" ? buildImageTimeline(snapshot.images,snapshot.slideSeconds) : null;
    const totalDuration = snapshot.mode === "images" ? imageTimeline.total : videoTimelineDuration(snapshot.videos);
    if (!Number.isFinite(totalDuration) || totalDuration <= 0) throw new Error("영상 길이를 확인할 수 없습니다.");
    // Video sources have a useful bitrate-based preflight estimate. A still-image
    // slideshow is content-dependent and is checked against actual recorder chunks instead.
    if (snapshot.mode === "videos") {
      const estimatedRecordingBytes = totalDuration * recordingBitrate / 8;
      if (estimatedRecordingBytes > MAX_RECORDED_BYTES) {
        throw new Error("동영상 길이와 설정 비트레이트를 기준으로 예상한 녹화 용량이 512MiB를 초과합니다. 영상 길이를 줄이거나 낮은 해상도로 다시 시도해주세요.");
      }
    }
    checkExportCancelled();
    await ensureAudioGraph();
    checkExportCancelled();
    videoAudioEnabled = snapshot.mode === "videos" && !snapshot.audioUrl && !snapshot.mute;
    videoEl.muted = false; transitionVideoEl.muted = false;
    setVideoAudioBlend(0);
    bgAudio.volume = snapshot.volume;
    if (snapshot.audioUrl) { bgAudio.src = snapshot.audioUrl; bgAudio.loop = true; bgAudio.currentTime = 0; }
    canvasStream = canvas.captureStream(30);
    // 오디오 그래프의 원본 트랙은 재사용하고 녹화용 복제 트랙만 종료합니다.
    const audioTracks = audioManager.audioDestination.stream.getAudioTracks().map(track => track.clone());
    const tracks = [...canvasStream.getVideoTracks(), ...audioTracks];
    combinedStream = new MediaStream(tracks);
    const mime = supportedRecorderType();
    recorder = new MediaRecorder(combinedStream,{mimeType:mime,videoBitsPerSecond:recordingBitrate});
    recorder.ondataavailable = event => {
      if (!event.data || !event.data.size || recordingLimitError) return;
      recordedBytes += event.data.size;
      if (recordedBytes > MAX_RECORDED_BYTES) {
        recordingLimitError = new Error("실제 녹화 데이터가 512MiB를 초과하여 작업을 중단했습니다. 파일 수, 영상 길이 또는 출력 해상도를 줄여주세요.");
        cancelAnimationFrame(raf);
        videoPlayer.cancelAll();
        videoEl.pause();
        transitionVideoEl.pause();
        bgAudio.pause();
        if (recorder && recorder.state !== "inactive") recorder.stop();
        return;
      }
      chunks.push(event.data);
    };
    const recorderStopped = new Promise((resolve,reject)=> {
      recorder.addEventListener("stop",resolve,{once:true});
      recorder.addEventListener("error",()=>reject(new Error("영상 녹화에 실패했습니다.")),{once:true});
    });
    let startedAt = 0;
    const drawImages = () => {
      const elapsed = (performance.now()-startedAt)/1000;
      drawImageSequenceFrame(snapshot.images,elapsed,snapshot.slideSeconds,snapshot.fit,canvas,imageTimeline);
      progressEl.value = Math.min(99,elapsed/totalDuration*100);
      if (elapsed >= totalDuration) return;
      raf = requestAnimationFrame(drawImages);
    };
    let videoState = {current:videoEl,incoming:null,index:0,overlap:0,transitionStart:0};
    const drawVideo = () => {
      if (videoState && videoState.current && !videoState.current.paused) {
        const blend = drawVideoSequenceFrame(videoState,snapshot.videos,snapshot.fit,canvas);
        setVideoAudioBlend(blend,videoState.current,videoState.incoming);
        const elapsed = snapshot.videos.slice(0,videoState.index).reduce((sum,item)=>sum + item.duration,0);
        const currentTime = videoState.current.currentTime;
        const completedOverlap = snapshot.videos.slice(0,videoState.index).reduce((sum,item,i)=>sum + crossfadeDurationForPair(item.duration,snapshot.videos[i + 1].duration,transitionSettingsFor(snapshot.videos,i)),0);
        const timelineElapsed = elapsed - completedOverlap + currentTime;
        progressEl.value = Math.max(0,Math.min(99,timelineElapsed/totalDuration*100));
      }
      raf = requestAnimationFrame(drawVideo);
    };
    if (snapshot.mode === "images") {
      videoAudioEnabled = false; setVideoAudioBlend(0);
      // Paint the opening image before MediaRecorder captures the canvas stream.
      drawImageSequenceFrame(snapshot.images,0,snapshot.slideSeconds,snapshot.fit,canvas,imageTimeline);
      recorder.start(1000);
      if (snapshot.audioUrl) { await bgAudio.play(); audioStarted = true; }
      startedAt = performance.now();
      drawImages();
      await waitForExport(totalDuration * 1000,()=>recordingLimitError);
    } else {
      videoAudioEnabled = !snapshot.audioUrl && !snapshot.mute;
      setVideoAudioBlend(0);
      await playVideoSequence(snapshot.videos,state=>{
        videoState = state;
        setStatus("동영상 이어붙이기 녹화 중: " + (state.index + 1) + " / " + snapshot.videos.length);
      },{
        shouldCancel:()=>exportCancelRequested || Boolean(recordingLimitError),
        onReady:async state=>{
          videoState = state;
          // loadVideoItem has waited for the first decoded frame; paint it before recording.
          drawVideoSequenceFrame(state,snapshot.videos,snapshot.fit,canvas);
          setVideoAudioBlend(0,state.current,null);
          recorder.start(1000);
          if (snapshot.audioUrl) { await bgAudio.play(); audioStarted = true; }
          drawVideo();
        }
      });
      checkExportCancelled();
      progressEl.value = 99;
    }
    cancelAnimationFrame(raf);
    videoEl.pause(); bgAudio.pause();
    if (recorder.state !== "inactive") recorder.stop();
    await recorderStopped;
    if (recordingLimitError) throw recordingLimitError;
    progressEl.value = 100;
    const webm = new Blob(chunks,{type:mime});
    // Blob 생성 후 원본 청크 배열을 비워 중복 참조를 줄입니다.
    chunks.length = 0;
    if (!webm.size) throw new Error("녹화된 영상 데이터가 없습니다.");
    setStatus("녹화 완료. MP4 파일로 변환하고 있습니다.");
    await convertToMp4(webm);
  } catch (error) {
    if (recordingLimitError) setStatus(recordingLimitError.message,"error");
    else if (backgroundVisibilityCancel) setStatus("브라우저 탭이 백그라운드로 이동하여 녹화가 중단되었습니다. 탭을 활성화한 상태에서 다시 제작해주세요.","error");
    else if (exportCancelRequested || error.name === "AbortError") setStatus("작업을 중단했습니다. 임시 데이터와 미디어 트랙을 정리했습니다.");
    else { console.error(error); setStatus("처리하지 못했습니다: " + friendlyError(error), "error"); }
  } finally {
    cancelAnimationFrame(raf);
    // 실패한 경우에도 녹화 청크와 스트림 참조를 즉시 정리합니다.
    chunks.length = 0;
    videoEl.pause(); transitionVideoEl.pause(); bgAudio.pause(); videoEl.muted = false; transitionVideoEl.muted = false;
    setVideoAudioBlend(0); videoAudioEnabled = true;
    videoPlayer.cancelPlaybackWait();
    stopRecorder(recorder);
    stopStreamTracks(combinedStream,canvasStream);
    if (audioStarted) { try { bgAudio.currentTime = 0; } catch (_) {} }
    if (audioManager.audioContext && audioManager.audioContext.state === "suspended") {
      try { await audioManager.audioContext.resume(); } catch (_) {}
    }
    activeFFmpeg = null;
    setExporting(false);
    exportCancelRequested = false;
    backgroundVisibilityCancel = false;
  }
}
function friendlyError(error) {
  const message = error && error.message ? error.message : String(error);
  const lower = message.toLowerCase();
  if (lower.includes("memory")) return "메모리가 부족합니다. 파일 수나 영상 길이, 해상도를 줄여 다시 시도해주세요.";
  if (lower.includes("worker") || lower.includes("wasm") || lower.includes("ffmpeg") || lower.includes("fetch") || lower.includes("import")) return "MP4 변환 엔진을 불러오지 못했습니다. 인터넷 연결과 CDN (network, firewall, ad-block settings) 접근을 확인해주세요. ("+message+")";
  if (lower.includes("notallowederror")) return "브라우저가 미디어 재생을 차단했습니다. 미리보기 또는 변환 버튼을 다시 눌러주세요.";
  if (lower.includes("decode") || lower.includes("demux")) return "영상 또는 오디오 디코딩에 실패했습니다. 파일 손상 여부와 브라우저 코덱 지원을 확인해주세요.";
  if (lower.includes("timeout") || lower.includes("시간이 초과") || lower.includes("완료되지 않았습니다")) return "미디어 처리 시간이 초과되었습니다. 파일 크기나 영상 길이를 줄인 뒤 다시 시도해주세요. (" + message + ")";
  if (lower.includes("quota") || lower.includes("canvas")) return "브라우저가 요청한 영상 화면을 처리하지 못했습니다. 해상도나 파일 크기를 낮춰주세요. (" + message + ")";
  return message;
}
videoInput.addEventListener("change",event=>{ addFiles("videos",event.target.files); event.target.value=""; });
imageInput.addEventListener("change",event=>{ addFiles("images",event.target.files); event.target.value=""; });
audioInput.addEventListener("change",event=>{
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (previewBusy() || exporting || pendingImageImports > 0 || !hasExpectedFileType(file,"audio")) {
    audioInput.value = "";
    setStatus("지원하는 오디오 파일을 선택해주세요.","error");
    return;
  }
  if (file.size > MAX_AUDIO_BYTES) {
    audioInput.value = "";
    setStatus("배경음악 파일은 256MB 이하만 사용할 수 있습니다.","error");
    return;
  }
  const retainedMediaBytes = [...videoItems,...imageItems].reduce(
    (sum,item) => sum + (Number(item.file && item.file.size) || 0),
    0
  );
  if (retainedMediaBytes + file.size > MAX_INPUT_BYTES) {
    audioInput.value = "";
    setStatus("프로그램에 추가한 동영상·이미지와 배경음악의 합산 입력 용량은 1GB를 초과할 수 없습니다.","error");
    return;
  }
  const nextUrl = URL.createObjectURL(file);
  audioLoading = true;
  updateButtons();
  (async()=>{
    try {
      const metadata = await validateAudioFile(nextUrl,file.name);
      if (metadata.duration > MAX_AUDIO_DURATION_SECONDS) throw new Error("배경음악 길이는 최대 4시간까지 지원합니다.");
      if (previewBusy() || exporting) throw new Error("현재 작업 중에는 배경음악을 변경할 수 없습니다.");
      const previousUrl = audioUrl;
      bgAudio.pause();
      audioUrl = nextUrl;
      audioFile = file;
      audioDuration = metadata.duration;
      bgAudio.src = audioUrl;
      bgAudio.load();
      revokeUrl(previousUrl);
      updateAudioFileInfo();
      markOutputStale();
      setStatus("배경음악을 확인하고 추가했습니다: "+file.name);
    } catch(error) {
      revokeUrl(nextUrl);
      setStatus(error && error.message ? error.message : "오디오 파일을 읽지 못했습니다.","error");
    } finally {
      audioLoading = false;
      audioInput.value = "";
      updateButtons();
    }
  })();
});
$("removeAudioBtn").addEventListener("click",()=>{
  if (audioLoading || previewBusy() || exporting || pendingImageImports > 0 || !audioFile) return;
  bgAudio.pause();
  bgAudio.removeAttribute("src");
  bgAudio.load();
  const previousUrl = audioUrl;
  audioUrl = "";
  audioFile = null;
  audioDuration = 0;
  audioInput.value = "";
  revokeUrl(previousUrl);
  updateAudioFileInfo();
  markOutputStale();
  updateButtons();
  setStatus("배경음악을 제거했습니다. MP4 제작 시 원본 동영상 소리를 사용할 수 있습니다.","success");
});

function activateBaseMode(mode) {
  $("sourceMode").value = mode;
  $("sourceMode").dispatchEvent(new Event("change",{bubbles:true}));
}
$("sourceMode").addEventListener("change",setModeUI);
$("previewBtn").addEventListener("click",startPreview);
$("stopBtn").addEventListener("click",()=>{stopPreview();setStatus("미리보기를 정지했습니다.");});
$("exportBtn").addEventListener("click",exportVideo);
$("cancelExportBtn").addEventListener("click",cancelExport);
$("audioVolume").addEventListener("input",()=>{
  $("audioVolumeValue").textContent=$("audioVolume").value+"%";
  if (!exporting) bgAudio.volume=Number($("audioVolume").value)/100;
  markOutputStale();
});
$("fitMode").addEventListener("change",()=>{markOutputStale();if(previewRunning)setStatus("화면 맞춤 설정은 다음 미리보기부터 적용됩니다.");});
["resolution","slideDuration","muteSource"].forEach(id => $(id).addEventListener("change",markOutputStale));
window.addEventListener("resize",()=>updatePreviewStageSize());
document.addEventListener("visibilitychange",()=>{
  if (!document.hidden) return;
  if (exporting) {
    backgroundVisibilityCancel = true;
    cancelExport();
    setStatus("브라우저 탭이 백그라운드로 이동하여 MP4 제작을 중단했습니다. 인코딩 중 프레임 누락을 방지하려면 탭을 활성화한 상태로 작업해주세요.","error");
  } else if (previewBusy()) {
    stopPreview();
    setStatus("브라우저 탭이 백그라운드로 이동하여 미리보기를 중지했습니다.","error");
  }
});
window.addEventListener("beforeunload",event=>{
  const hasWork = videoItems.length > 0 || imageItems.length > 0 || Boolean(audioFile) ||
    Boolean(outputUrl) || exporting || previewBusy() || pendingImageImports > 0 || audioLoading;
  if (!hasWork) return;
  event.preventDefault();
  event.returnValue = "";
});
window.addEventListener("pagehide",event=>{
  if (event.persisted) return;
  stopPreview();
  videoPlayer.cancelMetadataProbe();
  stopMediaPlayback();
  stopStreamTracks(audioManager.audioDestination && audioManager.audioDestination.stream);
  videoItems.forEach(item=>revokeUrl(item.url));
  imageItems.forEach(item=>revokeUrl(item.url));
  revokeUrl(audioUrl); revokeUrl(outputUrl);
});
registerEditorMode("videos",{activate:()=>activateBaseMode("videos")});
registerEditorMode("images",{activate:()=>activateBaseMode("images")});
initializeEditorModeManager($("sourceMode").value);
renderList("videos"); renderList("images"); syncModeNavigation(); updateButtons();
