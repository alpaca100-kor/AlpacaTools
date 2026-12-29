import {formatBytes,hasExpectedFileType} from "./media-utils.js";
import {registerEditorMode} from "./mode-manager.js";

const $ = id => document.getElementById(id);
const workarea = document.querySelector(".ve-workarea");
const settingsGrid = workarea && workarea.querySelector(".ve-settings-grid");
const modeList = document.querySelector(".ve-mode-list");
const mobileMode = $("mobileSourceMode");
const sourceMode = $("sourceMode");
const bottomFrame = document.querySelector(".ve-bottom-frame");
const modeHeading = $("modeHeading");
const modeDescription = $("modeDescription");
const headerDescription = document.querySelector(".ve-head p");

if (!workarea || !settingsGrid || !modeList || !mobileMode || !sourceMode || !bottomFrame) {
  console.error("동영상 크기 변경 기능을 초기화할 수 없습니다: 편집기 화면 구조를 확인해주세요.");
} else {
  const style = document.createElement("style");
  style.textContent =
    ".ve-resize-grid{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(300px,.95fr);gap:16px;align-items:start}\n" +
    ".ve-resize-preview{display:block;width:100%;max-height:420px;aspect-ratio:16/9;object-fit:contain;background:#111;border-radius:8px;margin-top:13px}\n" +
    ".ve-resize-info{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:13px}\n" +
    ".ve-resize-info div{min-width:0;padding:9px 10px;border:1px solid var(--ve-border);border-radius:7px;background:var(--ve-card-soft)}\n" +
    ".ve-resize-info span{display:block;font-size:10.5px;color:var(--ve-muted);margin-bottom:4px}\n" +
    ".ve-resize-info strong{display:block;min-width:0;font-size:12px;line-height:1.4;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}\n" +
    ".ve-resize-dimensions{display:grid;grid-template-columns:1fr 1fr;gap:10px}\n" +
    ".ve-resize-inline{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n" +
    ".ve-resize-inline input[type=checkbox]{width:16px;height:16px;accent-color:var(--ve-accent)}\n" +
    ".ve-resize-inline label{font-size:12px}\n" +
    ".ve-resize-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:17px}\n" +
    ".ve-resize-actions .ve-btn{flex:1 1 130px}\n" +
    ".ve-resize-help{padding:10px 11px;margin-top:13px;border-radius:7px;background:var(--ve-card-soft);color:var(--ve-muted);font-size:11.5px;line-height:1.6}\n" +
    ".ve-resize-output{margin-top:15px}\n" +
    ".ve-resize-output .ve-status{margin-top:0}\n" +
    ".ve-resize-download{display:none;margin-top:10px;padding:11px 12px;border-radius:7px;background:var(--ve-accent-soft)}\n" +
    ".ve-resize-download a{color:var(--ve-accent);font-size:13px;font-weight:700;text-decoration:none}\n" +
    ".ve-resize-download a:hover{text-decoration:underline}\n" +
    ".ve-resize-progress{display:block;width:100%;height:8px;margin-top:10px;accent-color:var(--ve-accent)}\n" +
    ".ve-resize-mode-active .ve-settings-grid{display:none!important}\n" +
    ".ve-resize-mode-active .ve-resize-panel{display:block}\n" +
    "@media(max-width:1100px){.ve-resize-grid{grid-template-columns:1fr}}\n" +
    "@media(max-width:640px){.ve-resize-grid{grid-template-columns:1fr}.ve-resize-info{gap:6px}.ve-resize-info div{padding:8px}.ve-resize-dimensions{gap:8px}}\n";
  document.head.appendChild(style);

  const resizeButton = document.createElement("button");
  resizeButton.className = "ve-mode-button";
  resizeButton.type = "button";
  resizeButton.dataset.mode = "resize";
  resizeButton.setAttribute("aria-pressed","false");
  resizeButton.innerHTML = '<span class="ve-mode-icon" aria-hidden="true">↔</span><span class="ve-mode-label">동영상 크기 변경</span>';
  modeList.appendChild(resizeButton);

  const mobileOption = document.createElement("option");
  mobileOption.value = "resize";
  mobileOption.textContent = "동영상 크기 변경";
  mobileMode.appendChild(mobileOption);

  const panel = document.createElement("section");
  panel.id = "resizeModePanel";
  panel.className = "ve-resize-panel ve-hidden";
  panel.innerHTML =
    '<div class="ve-resize-grid">' +
      '<section class="ve-panel">' +
        '<h3>원본 동영상</h3>' +
        '<div class="ve-field"><label for="resizeFileInput">동영상 파일 선택</label><input id="resizeFileInput" type="file" accept="video/*,.mkv,.avi,.mov,.mts,.m2ts,.ts"></div>' +
        '<video id="resizePreview" class="ve-resize-preview" controls playsinline preload="metadata"></video>' +
        '<div class="ve-resize-info" id="resizeInfo">' +
          '<div><span>파일 이름</span><strong id="resizeInfoName">파일을 선택하세요.</strong></div>' +
          '<div><span>원본 해상도</span><strong id="resizeInfoDimensions">-</strong></div>' +
          '<div><span>원본 FPS</span><strong id="resizeInfoFps">-</strong></div>' +
          '<div><span>영상 길이</span><strong id="resizeInfoDuration">-</strong></div>' +
          '<div><span>파일 크기</span><strong id="resizeInfoSize">-</strong></div>' +
          '<div><span>코덱 및 오디오</span><strong id="resizeInfoCodec">-</strong></div>' +
        '</div>' +
        '<p class="ve-note">영상 정보는 브라우저 내부의 FFmpeg 분석 결과를 기준으로 표시합니다. 원본 파일은 서버로 전송되지 않습니다.</p>' +
      '</section>' +
      '<section class="ve-panel">' +
        '<h3>변환 설정</h3>' +
        '<div class="ve-field"><label for="resizePreset">출력 해상도</label><select id="resizePreset">' +
          '<option value="source">원본 해상도 유지</option><option value="360">360p</option><option value="480">480p</option>' +
          '<option value="720" selected>HD (720p)</option><option value="1080">Full HD (1080p)</option><option value="1440">QHD (1440p)</option><option value="custom">사용자 지정</option>' +
        '</select></div>' +
        '<div class="ve-field"><label>사용자 지정 크기 (픽셀)</label><div class="ve-resize-dimensions">' +
          '<div><label for="resizeWidth">가로</label><input id="resizeWidth" type="number" min="2" max="4096" step="2" value="1280"></div>' +
          '<div><label for="resizeHeight">세로</label><input id="resizeHeight" type="number" min="2" max="4096" step="2" value="720"></div>' +
        '</div><div class="ve-resize-inline" style="margin-top:9px"><input id="resizeKeepRatio" type="checkbox" checked><label for="resizeKeepRatio">원본 화면 비율 유지</label></div>' +
        '<p class="ve-note">가로와 세로는 짝수 픽셀 기준으로 처리합니다. 비율을 유지하면 한쪽 값을 변경할 때 다른 값이 자동 조정됩니다.</p></div>' +
        '<div class="ve-field"><label for="resizeFit">화면 맞춤</label><select id="resizeFit"><option value="contain" selected>비율 유지 (여백 추가)</option><option value="cover">화면 채우기 (가장자리 자르기)</option><option value="stretch">화면 비율 무시 (늘리기)</option></select></div>' +
        '<div class="ve-field"><label for="resizeFps">출력 초당 프레임 (FPS)</label><select id="resizeFps">' +
          '<option value="source" selected>원본 유지</option><option value="15">15 FPS</option><option value="23.976">23.976 FPS</option><option value="24">24 FPS</option>' +
          '<option value="25">25 FPS</option><option value="29.97">29.97 FPS</option><option value="30">30 FPS</option><option value="50">50 FPS</option><option value="59.94">59.94 FPS</option><option value="60">60 FPS</option><option value="custom">사용자 지정 FPS</option>' +
        '</select><div id="resizeCustomFpsWrap" class="ve-hidden" style="margin-top:8px"><label for="resizeCustomFps">사용자 지정 FPS (1~120)</label><input id="resizeCustomFps" type="number" min="1" max="120" step="0.01" value="30"></div><p class="ve-note">원본 유지를 선택하면 입력 영상의 프레임 타임스탬프를 유지합니다.</p></div>' +
        '<div class="ve-field"><label for="resizeQuality">화질 및 파일 크기</label><select id="resizeQuality"><option value="18">고화질 (파일 크기 큼)</option><option value="23" selected>균형 (권장)</option><option value="28">용량 우선 (파일 크기 작음)</option></select></div>' +
        '<div class="ve-resize-actions"><button class="ve-btn primary" id="resizeStartButton" type="button" disabled>MP4 변환 시작</button><button class="ve-btn danger ve-hidden" id="resizeCancelButton" type="button">작업 중단</button></div>' +
        '<div class="ve-resize-help">출력 영상은 H.264 비디오와 AAC 오디오를 사용하는 MP4 파일입니다. 입력 해상도보다 큰 크기를 선택하면 영상이 확대될 수 있습니다. 변환 중에는 브라우저 탭을 활성화해 주세요.</div>' +
      '</section>' +
    '</div>' +
    '<section class="ve-panel ve-resize-output">' +
      '<h3>변환 진행 및 저장</h3>' +
      '<div class="ve-status" id="resizeStatus" role="status" aria-live="polite">동영상 파일을 선택하면 원본 정보를 확인합니다.</div>' +
      '<progress class="ve-resize-progress ve-hidden" id="resizeProgress" max="100" value="0"></progress>' +
      '<div class="ve-resize-download" id="resizeDownloadArea"><a id="resizeDownloadLink" href="#" download="alpaca-resized.mp4">변환된 MP4 다운로드</a></div>' +
    '</section>';

  settingsGrid.insertAdjacentElement("afterend",panel);

  const fileInput = $("resizeFileInput");
  const preview = $("resizePreview");
  const presetInput = $("resizePreset");
  const widthInput = $("resizeWidth");
  const heightInput = $("resizeHeight");
  const ratioInput = $("resizeKeepRatio");
  const fitInput = $("resizeFit");
  const fpsInput = $("resizeFps");
  const customFpsWrap = $("resizeCustomFpsWrap");
  const customFpsInput = $("resizeCustomFps");
  const qualityInput = $("resizeQuality");
  const startButton = $("resizeStartButton");
  const cancelButton = $("resizeCancelButton");
  const status = $("resizeStatus");
  const progress = $("resizeProgress");
  const downloadArea = $("resizeDownloadArea");
  const downloadLink = $("resizeDownloadLink");
  let resizeModeActive = false;
  let resizeBusy = false;
  let resizeReady = false;
  let resizeGeneration = 0;
  let resizeFile = null;
  let resizePreviewUrl = "";
  let resizeOutputUrl = "";
  let resizeEngine = null;
  let sourceInfo = null;

  function setResizeStatus(message,type) {
    status.textContent = String(message || "");
    status.className = "ve-status" + (type ? " " + type : "");
  }
  function formatDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return "확인 불가";
    const total = Math.floor(seconds);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    return (hours ? String(hours).padStart(2,"0") + ":" : "") +
      String(minutes).padStart(2,"0") + ":" + String(secs).padStart(2,"0");
  }
  function setBusy(value) {
    resizeBusy = Boolean(value);
    fileInput.disabled = resizeBusy;
    startButton.disabled = resizeBusy || !resizeReady;
    cancelButton.classList.toggle("ve-hidden",!resizeBusy);
    cancelButton.disabled = !resizeBusy;
    document.querySelectorAll(".ve-mode-button, #mobileSourceMode").forEach(control => {
      control.disabled = resizeBusy;
    });
    [presetInput,widthInput,heightInput,ratioInput,fitInput,fpsInput,customFpsInput,qualityInput].forEach(control => {
      control.disabled = resizeBusy;
    });
  }
  function clearOutput() {
    if (resizeOutputUrl) URL.revokeObjectURL(resizeOutputUrl);
    resizeOutputUrl = "";
    downloadLink.removeAttribute("href");
    downloadArea.style.display = "none";
  }
  function clearSource() {
    if (resizeEngine) {
      resizeEngine.dispose();
      resizeEngine = null;
    }
    if (resizePreviewUrl) URL.revokeObjectURL(resizePreviewUrl);
    resizePreviewUrl = "";
    preview.pause();
    preview.removeAttribute("src");
    preview.load();
    resizeFile = null;
    sourceInfo = null;
    resizeReady = false;
    $("resizeInfoName").textContent = "파일을 선택하세요.";
    $("resizeInfoDimensions").textContent = "-";
    $("resizeInfoFps").textContent = "-";
    $("resizeInfoDuration").textContent = "-";
    $("resizeInfoSize").textContent = "-";
    $("resizeInfoCodec").textContent = "-";
    startButton.disabled = true;
  }
  function clearAll() {
    resizeGeneration++;
    clearSource();
    clearOutput();
    fileInput.value = "";
    progress.value = 0;
    progress.classList.add("ve-hidden");
    setBusy(false);
  }
  function showSourceInfo(file,info) {
    $("resizeInfoName").textContent = file.name;
    $("resizeInfoDimensions").textContent = info.width + " × " + info.height;
    $("resizeInfoFps").textContent = info.fps ? info.fps.toFixed(2).replace(/\.00$/,"") + " FPS" : "확인 불가";
    $("resizeInfoDuration").textContent = formatDuration(info.duration);
    $("resizeInfoSize").textContent = formatBytes(file.size);
    $("resizeInfoCodec").textContent = info.videoCodec + (info.audioCodec ? " / " + info.audioCodec : " / 오디오 없음");
  }
  function evenDimension(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return 2;
    return Math.max(2,Math.min(4096,Math.floor(number / 2) * 2));
  }
  function setDimensions(width,height) {
    widthInput.value = String(evenDimension(width));
    heightInput.value = String(evenDimension(height));
  }
  function nearestEvenDimension(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return 2;
    return Math.max(2,Math.min(4096,Math.round(number / 2) * 2));
  }
  function applyPreset() {
    if (!sourceInfo) return;
    const portrait = sourceInfo.height > sourceInfo.width;
    if (ratioInput.checked && presetInput.value !== "source" && presetInput.value !== "custom") {
      const shortSide = Number(presetInput.value);
      const ratio = sourceInfo.width / sourceInfo.height;
      const width = portrait ? shortSide : nearestEvenDimension(shortSide * ratio);
      const height = portrait ? nearestEvenDimension(shortSide / ratio) : shortSide;
      setDimensions(width,height);
      return;
    }
    const values = {
      "360":portrait ? [360,640] : [640,360],
      "480":portrait ? [480,854] : [854,480],
      "720":portrait ? [720,1280] : [1280,720],
      "1080":portrait ? [1080,1920] : [1920,1080],
      "1440":portrait ? [1440,2560] : [2560,1440],
      "source":[sourceInfo.width,sourceInfo.height]
    };
    if (values[presetInput.value]) setDimensions(values[presetInput.value][0],values[presetInput.value][1]);
  }
  function updateCustomDimension(changed) {
    if (!sourceInfo || !ratioInput.checked) return;
    const ratio = sourceInfo.width / sourceInfo.height;
    const editedValue = Number(changed === "width" ? widthInput.value : heightInput.value);
    // Do not rewrite the field currently being typed into. Only update its paired dimension.
    if (!Number.isFinite(editedValue) || editedValue <= 0) return;
    if (changed === "width") {
      heightInput.value = String(evenDimension(Math.round(editedValue / ratio)));
    } else {
      widthInput.value = String(evenDimension(Math.round(editedValue * ratio)));
    }
  }
  function normalizeCustomDimensions(changed) {
    if (!sourceInfo) return;
    const width = Number(widthInput.value);
    const height = Number(heightInput.value);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
    if (ratioInput.checked) {
      const ratio = sourceInfo.width / sourceInfo.height;
      if (changed === "width") {
        const normalizedWidth = evenDimension(width);
        setDimensions(normalizedWidth,Math.round(normalizedWidth / ratio));
      } else {
        const normalizedHeight = evenDimension(height);
        setDimensions(Math.round(normalizedHeight * ratio),normalizedHeight);
      }
    } else {
      setDimensions(width,height);
    }
  }
  function getOutputDimensions() {
    const width = evenDimension(widthInput.value);
    const height = evenDimension(heightInput.value);
    if (width !== Number(widthInput.value) || height !== Number(heightInput.value)) {
      setDimensions(width,height);
    }
    return {width,height};
  }
  function activateResizeMode() {
    if (resizeBusy || resizeModeActive) return;
    resizeModeActive = true;
    workarea.classList.add("ve-resize-mode-active");
    panel.classList.remove("ve-hidden");
    bottomFrame.classList.add("ve-hidden");
    modeHeading.textContent = "동영상 크기 변경";
    modeDescription.textContent = "원본 동영상의 해상도와 FPS를 확인하고 원하는 크기와 프레임으로 MP4 파일을 변환합니다.";
    headerDescription.textContent = "동영상 해상도와 초당 프레임을 조정하여 MP4 파일로 저장할 수 있습니다.";
    if (!resizeFile) setResizeStatus("동영상 파일을 선택하면 원본 정보를 확인합니다.");
  }
  function deactivateResizeMode() {
    if (!resizeModeActive || resizeBusy) return;
    resizeModeActive = false;
    clearAll();
    panel.classList.add("ve-hidden");
    workarea.classList.remove("ve-resize-mode-active");
    bottomFrame.classList.remove("ve-hidden");
    headerDescription.textContent = "동영상 이어붙이기와 이미지 슬라이드쇼를 한 화면에서 간편하게 제작할 수 있습니다.";
  }

  fileInput.addEventListener("change",async event => {
    const file = event.target.files && event.target.files[0];
    fileInput.value = "";
    if (!file) return;
    if (!hasExpectedFileType(file,"videos")) {
      setResizeStatus("지원하는 동영상 파일을 선택해주세요.","error");
      return;
    }
    if (file.size > 512 * 1024 * 1024) {
      setResizeStatus("브라우저 메모리 보호를 위해 512MB 이하의 동영상 파일만 처리할 수 있습니다.","error");
      return;
    }
    if (resizeBusy) return;
    clearSource();
    clearOutput();
    resizeFile = file;
    resizeReady = false;
    resizeGeneration++;
    const taskId = resizeGeneration;
    resizePreviewUrl = URL.createObjectURL(file);
    preview.src = resizePreviewUrl;
    preview.load();
    $("resizeInfoName").textContent = file.name;
    $("resizeInfoSize").textContent = formatBytes(file.size);
    progress.value = 0;
    progress.classList.remove("ve-hidden");
    setBusy(true);
    setResizeStatus("FFmpeg 변환 엔진을 불러오고 원본 동영상 정보를 분석하고 있습니다. 파일 크기에 따라 시간이 걸릴 수 있습니다.");
    resizeEngine = createVideoResizer();
    try {
      sourceInfo = await resizeEngine.load(file,value => {
        if (taskId !== resizeGeneration) return;
        progress.value = Math.max(0,Math.min(100,Math.round(value * 100)));
      });
      if (taskId !== resizeGeneration) return;
      showSourceInfo(file,sourceInfo);
      presetInput.value = "720";
      applyPreset();
      resizeReady = true;
      progress.classList.add("ve-hidden");
      setResizeStatus("원본 정보 확인이 완료되었습니다. 출력 해상도와 FPS를 선택한 뒤 MP4 변환을 시작하세요.","success");
    } catch (error) {
      if (taskId !== resizeGeneration) return;
      console.error("동영상 정보 확인 실패:",error);
      if (resizeEngine) resizeEngine.dispose();
      resizeEngine = null;
      resizeReady = false;
      progress.classList.add("ve-hidden");
      const message = error && error.message ? error.message : String(error);
      const lowerMessage = message.toLowerCase();
      setResizeStatus(lowerMessage.includes("ffmpeg") || lowerMessage.includes("worker") || lowerMessage.includes("wasm") || lowerMessage.includes("fetch") || lowerMessage.includes("import")
        ? "변환 엔진을 불러오지 못했습니다. 인터넷 연결과 CDN (network, firewall, ad-block settings) 접근을 확인해주세요. (" + message + ")"
        : "동영상 정보를 읽지 못했습니다. 파일 손상 여부와 지원 형식을 확인해주세요. (" + message + ")","error");
    } finally {
      if (taskId === resizeGeneration) setBusy(false);
    }
  });

  fpsInput.addEventListener("change",() => customFpsWrap.classList.toggle("ve-hidden",fpsInput.value !== "custom"));
  presetInput.addEventListener("change",applyPreset);
  widthInput.addEventListener("input",() => {
    presetInput.value = "custom";
    updateCustomDimension("width");
  });
  heightInput.addEventListener("input",() => {
    presetInput.value = "custom";
    updateCustomDimension("height");
  });
  widthInput.addEventListener("change",() => normalizeCustomDimensions("width"));
  heightInput.addEventListener("change",() => normalizeCustomDimensions("height"));
  ratioInput.addEventListener("change",() => {
    if (presetInput.value === "custom") {
      if (ratioInput.checked) normalizeCustomDimensions("width");
    } else {
      applyPreset();
    }
  });
  startButton.addEventListener("click",async() => {
    if (!resizeReady || !resizeEngine || !resizeFile || resizeBusy) return;
    const requestedWidth = Number(widthInput.value);
    const requestedHeight = Number(heightInput.value);
    if (!Number.isFinite(requestedWidth) || !Number.isFinite(requestedHeight) || requestedWidth < 2 || requestedHeight < 2 || requestedWidth > 4096 || requestedHeight > 4096) {
      setResizeStatus("출력 가로·세로 크기는 2~4096픽셀 범위에서 입력해주세요.","error");
      return;
    }
    const dimensions = getOutputDimensions();
    let outputFps = fpsInput.value;
    if (outputFps === "custom") {
      outputFps = Number(customFpsInput.value);
      if (!Number.isFinite(outputFps) || outputFps < 1 || outputFps > 120) {
        setResizeStatus("사용자 지정 FPS는 1~120 범위에서 입력해주세요.","error");
        return;
      }
    }
    clearOutput();
    const taskId = resizeGeneration;
    preview.pause();
    setBusy(true);
    progress.value = 0;
    progress.classList.remove("ve-hidden");
    setResizeStatus("MP4 인코딩을 시작합니다.");
    try {
      const blob = await resizeEngine.convert({
        width:dimensions.width,height:dimensions.height,
        fit:fitInput.value,fps:outputFps,crf:Number(qualityInput.value)
      },value => {
        if (taskId !== resizeGeneration) return;
        const percent = Math.max(0,Math.min(100,Math.round(value * 100)));
        progress.value = percent;
        setResizeStatus("MP4 인코딩 중: " + percent + "%");
      });
      if (taskId !== resizeGeneration) return;
      if (!blob || !blob.size) throw new Error("변환된 MP4 파일이 비어 있습니다.");
      resizeOutputUrl = URL.createObjectURL(blob);
      downloadLink.href = resizeOutputUrl;
      const baseName = resizeFile.name.replace(/\.[^.]+$/,"").replace(/[\\/:*?"<>|]/g,"_").slice(0,80) || "video";
      downloadLink.download = baseName + "-resized.mp4";
      downloadArea.style.display = "block";
      progress.value = 100;
      setResizeStatus("MP4 변환이 완료되었습니다. 결과 파일 크기: " + formatBytes(blob.size) + ". 아래 링크에서 다운로드할 수 있습니다.","success");
    } catch (error) {
      if (taskId !== resizeGeneration) return;
      console.error("MP4 변환 실패:",error);
      const message = error && error.message ? error.message : String(error);
      if (message.includes("초과")) {
        if (resizeEngine) resizeEngine.dispose();
        resizeEngine = null;
        resizeReady = false;
        setResizeStatus("처리 시간이 초과되어 변환 엔진을 정리했습니다. 원본 동영상을 다시 선택한 뒤 재시도해주세요. (" + message + ")","error");
      } else {
        setResizeStatus("MP4 변환에 실패했습니다. 메모리 부족 또는 지원하지 않는 코덱일 수 있습니다. (" + message + ")","error");
      }
    } finally {
      if (taskId === resizeGeneration) setBusy(false);
    }
  });

  cancelButton.addEventListener("click",() => {
    if (!resizeBusy) return;
    resizeGeneration++;
    if (resizeEngine) resizeEngine.cancel();
    resizeEngine = null;
    resizeReady = false;
    resizeBusy = false;
    clearSource();
    clearOutput();
    progress.classList.add("ve-hidden");
    setBusy(false);
    setResizeStatus("작업을 중단했습니다. 다시 변환하려면 동영상 파일을 선택해주세요.");
  });

  function createVideoResizer() {
    let ffmpeg = null;
    let inputName = "";
    let operation = 0;
    let logLines = [];
    let progressCallback = null;
    function ensureActive(token) {
      if (token !== operation) {
        const error = new Error("작업이 중단되었습니다.");
        error.name = "AbortError";
        throw error;
      }
    }
    function withTimeout(promise,timeoutMs,message) {
      let timer;
      return Promise.race([
        promise,
        new Promise((_,reject) => { timer = setTimeout(() => {
          operation++;
          progressCallback = null;
          if (ffmpeg) { try { ffmpeg.terminate(); } catch (error) { console.warn("FFmpeg timeout termination failed:",error); } }
          ffmpeg = null;
          inputName = "";
          reject(new Error(message));
        },timeoutMs); })
      ]).finally(() => clearTimeout(timer));
    }
    // FFmpeg 스트림 로그의 "Video: h264 (High) (avc1 / 0x31637661)," 같은 원문에서
    // 괄호 설명과 16진수 태그를 빼고 코덱 이름(h264)만 남깁니다.
    // 코덱 이름을 읽지 못하면 빈 문자열을 반환해 호출부에서 대체 문구를 쓰게 합니다.
    function extractCodecName(line,kind) {
      const match = line && line.match(new RegExp(kind + ":\\s*([^,\\n]+)","i"));
      if (!match) return "";
      const name = match[1].trim().split(/[\s(]/)[0];
      return /^[a-z0-9_.+-]+$/i.test(name) ? name.toLowerCase() : "";
    }
    async function load(file,onProgress) {
      const token = ++operation;
      const {FFmpeg} = await import("https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js");
      const {toBlobURL} = await import("https://cdn.jsdelivr.net/npm/@ffmpeg/util@0.12.1/dist/esm/index.js");
      ensureActive(token);
      ffmpeg = new FFmpeg();
      ffmpeg.on("log",({message}) => logLines.push(String(message || "")));
      progressCallback = onProgress;
      ffmpeg.on("progress",({progress:value}) => {
        if (token === operation && Number.isFinite(value) && progressCallback) progressCallback(value);
      });
      const base = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm";
      const [coreURL,wasmURL] = await withTimeout(Promise.all([
        toBlobURL(base + "/ffmpeg-core.js","text/javascript"),
        toBlobURL(base + "/ffmpeg-core.wasm","application/wasm")
      ]),120000,"CDN request timed out. Check network, firewall, and ad-block settings.");
      await withTimeout(ffmpeg.load({
        coreURL,wasmURL,
        classWorkerURL:new URL("../ffmpeg-worker.js",import.meta.url).href
      }),120000,"FFmpeg 변환 엔진을 2분 안에 불러오지 못했습니다.");
      ensureActive(token);
      inputName = "source-video." + ((file.name.match(/\.([a-z0-9]{1,8})$/i) || [,"mp4"])[1].toLowerCase());
      let buffer = await withTimeout(file.arrayBuffer(),120000,"원본 동영상을 읽는 시간이 초과되었습니다.");
      let data = new Uint8Array(buffer);
      await withTimeout(ffmpeg.writeFile(inputName,data),120000,"원본 동영상을 변환 엔진에 전달하는 시간이 초과되었습니다.");
      data = null;
      buffer = null;
      ensureActive(token);
      logLines = [];
      // FFmpeg의 -i 단독 분석은 출력 파일이 없다는 이유로 종료 코드 1을
      // 반환할 수 있습니다. 스트림 정보가 기록되었는지 별도로 확인합니다.
      const probeExitCode = await withTimeout(
        ffmpeg.exec(["-hide_banner","-i",inputName]),
        120000,
        "동영상 정보 분석 시간이 2분을 초과했습니다."
      );
      ensureActive(token);
      if (probeExitCode !== 0 && probeExitCode !== 1) {
        throw new Error("FFmpeg 동영상 정보 분석이 종료 코드 " + probeExitCode + "(으)로 실패했습니다.");
      }
      const videoLine = logLines.find(line => /Video:/i.test(line)) || "";
      const probeText = logLines.join("\n");
      if (/Invalid data found|Error opening input|No such file or directory|Permission denied/i.test(probeText)) {
        throw new Error("FFmpeg가 원본 동영상 스트림을 읽지 못했습니다. 파일 손상 또는 코덱을 확인해주세요.");
      }
      const sizeMatch = videoLine.match(/(\d{2,5})x(\d{2,5})(?=[\s,\[])/);
      if (!sizeMatch) {
        throw new Error("동영상 해상도를 확인할 수 없습니다. 파일 형식 또는 코덱을 확인해주세요.");
      }
      if (probeExitCode === 1 && !videoLine) {
        throw new Error("FFmpeg가 영상 스트림 정보를 확인하지 못했습니다.");
      }
      let width = Number(sizeMatch[1]);
      let height = Number(sizeMatch[2]);
      const rotationMatch = logLines.join(" ").match(/rotation of\s*(-?[\d.]+)\s*degrees/i);
      if (rotationMatch && Math.round(Math.abs(Number(rotationMatch[1]))) % 180 === 90) {
        const originalWidth = width;
        width = height;
        height = originalWidth;
      }
      const fpsMatch = videoLine.match(/([\d.]+)\s+fps(?:[, ]|$)/i) || videoLine.match(/([\d.]+)\s+tbr(?:[, ]|$)/i);
      const durationMatch = logLines.join(" ").match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/i);
      const duration = durationMatch
        ? Number(durationMatch[1]) * 3600 + Number(durationMatch[2]) * 60 + Number(durationMatch[3])
        : 0;
      const audioLine = logLines.find(line => /Audio:/i.test(line)) || "";
      const videoCodec = extractCodecName(videoLine,"Video");
      const audioCodec = extractCodecName(audioLine,"Audio");
      return {
        width,height,
        fps:fpsMatch ? Number(fpsMatch[1]) : 0,
        duration,
        videoCodec:videoCodec || "확인 불가",
        audioCodec:audioLine ? (audioCodec || "확인 불가") : ""
      };
    }
    async function convert(options,onProgress) {
      if (!ffmpeg || !inputName) throw new Error("원본 동영상 분석을 먼저 완료해주세요.");
      const token = operation;
      ensureActive(token);
      const width = Math.max(2,Math.min(4096,Math.floor(Number(options.width) / 2) * 2));
      const height = Math.max(2,Math.min(4096,Math.floor(Number(options.height) / 2) * 2));
      let filters = "";
      if (options.fit === "cover") {
        filters = "scale=" + width + ":" + height + ":force_original_aspect_ratio=increase,crop=" + width + ":" + height;
      } else if (options.fit === "stretch") {
        filters = "scale=" + width + ":" + height;
      } else {
        filters = "scale=" + width + ":" + height + ":force_original_aspect_ratio=decrease,pad=" + width + ":" + height + ":(ow-iw)/2:(oh-ih)/2:black";
      }
      filters += ",setsar=1";
      if (options.fps !== "source") filters += ",fps=" + Number(options.fps);
      progressCallback = onProgress;
      const args = [
        "-y","-hide_banner","-i",inputName,
        "-map","0:v:0","-map","0:a?",
        "-vf",filters,
        "-c:v","libx264","-preset","veryfast","-crf",String(options.crf),
        "-pix_fmt","yuv420p","-threads","2",
        "-c:a","aac","-b:a","192k",
        "-map_metadata","0","-movflags","+faststart",
        "-max_muxing_queue_size","2048"
      ];
      if (options.fps === "source") args.push("-fps_mode","passthrough");
      else args.push("-fps_mode","cfr");
      args.push("-fs","536870912","-f","mp4","resized-output.mp4");
      const exitCode = await withTimeout(ffmpeg.exec(args),30 * 60 * 1000,"MP4 인코딩 시간이 30분을 초과했습니다.");
      ensureActive(token);
      if (exitCode !== 0) throw new Error("FFmpeg가 오류 코드 " + exitCode + "(으)로 종료되었습니다.");
      try {
        const result = await withTimeout(ffmpeg.readFile("resized-output.mp4"),120000,"변환 결과 파일을 읽는 시간이 초과되었습니다.");
        ensureActive(token);
        if (!result || !result.byteLength) throw new Error("MP4 변환 결과가 비어 있습니다.");
        if (result.byteLength > 512 * 1024 * 1024) {
          throw new Error("변환된 MP4 파일이 512MiB를 초과하여 브라우저 메모리 보호를 위해 저장을 중단했습니다.");
        }
        const blob = new Blob([result],{type:"video/mp4"});
        if (!blob.size) throw new Error("MP4 변환 결과가 비어 있습니다.");
        return blob;
      } finally {
        try { await ffmpeg.deleteFile("resized-output.mp4"); } catch (_) {}
      }
    }
    function cancel() {
      operation++;
      progressCallback = null;
      if (ffmpeg) {
        try { ffmpeg.terminate(); } catch (error) { console.warn("FFmpeg 중단 실패:",error); }
      }
      ffmpeg = null;
      inputName = "";
    }
    function dispose() { cancel(); }
    return {load,convert,cancel,dispose};
  }

  registerEditorMode("resize",{
    isBusy:()=>resizeBusy,
    activate:()=>activateResizeMode(),
    deactivate:()=>deactivateResizeMode()
  });

  document.addEventListener("visibilitychange",() => {
    if (document.hidden && resizeBusy) {
      if (resizeEngine) resizeEngine.cancel();
      resizeGeneration++;
      resizeEngine = null;
      resizeBusy = false;
      resizeReady = false;
      clearSource();
      clearOutput();
      progress.classList.add("ve-hidden");
      setBusy(false);
      setResizeStatus("브라우저 탭이 백그라운드로 이동하여 작업을 중단했습니다. 탭을 활성화한 상태에서 파일을 다시 선택해주세요.","error");
    }
  });
  window.addEventListener("beforeunload",event => {
    if (!resizeFile && !resizeBusy && !resizeOutputUrl) return;
    event.preventDefault();
    event.returnValue = "";
  });
  window.addEventListener("pagehide",event => {
    if (event.persisted) return;
    if (resizeEngine) resizeEngine.dispose();
    if (resizePreviewUrl) URL.revokeObjectURL(resizePreviewUrl);
    if (resizeOutputUrl) URL.revokeObjectURL(resizeOutputUrl);
  });
}
