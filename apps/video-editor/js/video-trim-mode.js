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
  console.error("동영상 자르기 기능을 초기화할 수 없습니다: 편집기 화면 구조를 확인해주세요.");
} else {
  const style = document.createElement("style");
  style.textContent =
    ".ve-trim-grid{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(280px,.8fr);gap:16px;align-items:start}\n" +
    ".ve-trim-preview{display:block;width:100%;max-height:460px;aspect-ratio:16/9;object-fit:contain;background:#111;border-radius:8px}\n" +
    ".ve-trim-timeline{margin-top:15px;padding:13px;border:1px solid var(--ve-border);border-radius:8px;background:var(--ve-card-soft)}\n" +
    ".ve-trim-time-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}\n" +
    ".ve-trim-time{padding:10px;border:1px solid var(--ve-border);border-radius:7px;background:var(--ve-card)}\n" +
    ".ve-trim-time span{display:block;font-size:10.5px;color:var(--ve-muted);margin-bottom:4px}\n" +
    ".ve-trim-time strong{font-size:15px;font-variant-numeric:tabular-nums}\n" +
    ".ve-trim-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:12px}\n" +
    ".ve-trim-actions .ve-btn{flex:1 1 150px}\n" +
    ".ve-trim-seek{width:100%;margin:12px 0 0;accent-color:var(--ve-accent)}\n" +
    ".ve-trim-help{padding:10px 11px;margin-top:13px;border-radius:7px;background:var(--ve-card-soft);color:var(--ve-muted);font-size:11.5px;line-height:1.6}\n" +
    ".ve-trim-panel .ve-status{margin-top:0}\n" +
    ".ve-trim-progress{display:block;width:100%;height:8px;margin-top:10px;accent-color:var(--ve-accent)}\n" +
    ".ve-trim-download{display:none;margin-top:10px;padding:11px 12px;border-radius:7px;background:var(--ve-accent-soft)}\n" +
    ".ve-trim-download a{color:var(--ve-accent);font-size:13px;font-weight:700;text-decoration:none}\n" +
    ".ve-trim-download a:hover{text-decoration:underline}\n" +
    ".ve-trim-mode-active .ve-settings-grid{display:none!important}\n" +
    ".ve-trim-mode-active .ve-trim-panel{display:block}\n" +
    "@media(max-width:1100px){.ve-trim-grid{grid-template-columns:1fr}}\n" +
    "@media(max-width:640px){.ve-trim-grid{grid-template-columns:1fr}.ve-trim-time strong{font-size:13px}}";
  document.head.appendChild(style);

  const trimButton = document.createElement("button");
  trimButton.className = "ve-mode-button";
  trimButton.type = "button";
  trimButton.dataset.mode = "trim";
  trimButton.setAttribute("aria-pressed","false");
  trimButton.innerHTML = '<span class="ve-mode-icon" aria-hidden="true">✂</span><span class="ve-mode-label">동영상 자르기</span>';
  modeList.appendChild(trimButton);

  const mobileOption = document.createElement("option");
  mobileOption.value = "trim";
  mobileOption.textContent = "동영상 자르기";
  mobileMode.appendChild(mobileOption);

  const panel = document.createElement("section");
  panel.id = "trimModePanel";
  panel.className = "ve-trim-panel ve-hidden";
  panel.innerHTML =
    '<div class="ve-trim-grid">' +
      '<section class="ve-panel">' +
        '<h3>원본 동영상 및 구간 선택</h3>' +
        '<div class="ve-field"><label for="trimFileInput">동영상 파일 선택</label><input id="trimFileInput" type="file" accept="video/*,.mkv,.avi,.mov,.mts,.m2ts,.ts"></div>' +
        '<video id="trimPreview" class="ve-trim-preview" controls playsinline preload="metadata"></video>' +
        '<div class="ve-trim-timeline">' +
          '<div class="ve-trim-time-row">' +
            '<div class="ve-trim-time"><span>자르기 시작 지점</span><strong id="trimStartDisplay">00:00:00.000</strong></div>' +
            '<div class="ve-trim-time"><span>자르기 종료 지점</span><strong id="trimEndDisplay">00:00:00.000</strong></div>' +
          '</div>' +
          '<input id="trimSeek" class="ve-trim-seek" type="range" min="0" max="0" step="0.001" value="0" aria-label="동영상 재생 위치 이동">' +
          '<div class="ve-trim-time-row"><span id="trimCurrentDisplay" class="ve-note">현재 위치: 00:00:00.000</span><span id="trimDurationDisplay" class="ve-note" style="text-align:right">전체 길이: -</span></div>' +
          '<div class="ve-trim-actions">' +
            '<button class="ve-btn" id="trimSetStart" type="button" disabled>현재 일시정지 위치를 시작 지점으로</button>' +
            '<button class="ve-btn" id="trimSetEnd" type="button" disabled>현재 일시정지 위치를 종료 지점으로</button>' +
          '</div>' +
          '<p class="ve-note">동영상을 일시정지한 뒤 미리보기 아래 재생 슬라이더를 이동하거나 동영상 자체의 재생 막대를 조절하세요. 현재 일시정지 위치를 시작 또는 종료 지점으로 가져올 수 있습니다.</p>' +
        '</div>' +
      '</section>' +
      '<section class="ve-panel">' +
        '<h3>자르기 및 출력 설정</h3>' +
        '<div class="ve-field"><label for="trimStartInput">시작 시간 (초)</label><input id="trimStartInput" type="number" min="0" step="0.001" value="0"></div>' +
        '<div class="ve-field"><label for="trimEndInput">종료 시간 (초)</label><input id="trimEndInput" type="number" min="0" step="0.001" value="0"></div>' +
        '<div class="ve-field"><label for="trimMethod">자르기 방식</label><select id="trimMethod"><option value="accurate" selected>정밀하게 자르기 (재인코딩)</option><option value="fast">빠른 자르기 (무손실, 키프레임 기준)</option></select><p class="ve-note" id="trimMethodNote">지정한 시점에 맞춰 영상과 음성을 재인코딩합니다. 처리 시간이 더 걸릴 수 있습니다.</p></div>' +
        '<div class="ve-field"><label for="trimQuality">정밀 자르기 화질</label><select id="trimQuality"><option value="18">고화질 (파일 크기 큼)</option><option value="23" selected>균형 (권장)</option><option value="28">용량 우선 (파일 크기 작음)</option></select></div>' +
        '<div class="ve-trim-actions"><button class="ve-btn primary" id="trimStartButton" type="button" disabled>동영상 자르기 시작</button><button class="ve-btn danger" id="trimCancelButton" type="button" disabled>작업 중단</button></div>' +
        '<div class="ve-trim-help">빠른 자르기는 MP4 컨테이너에서 복사할 수 있는 코덱에 한해 사용할 수 있으며, 키프레임 위치에 따라 실제 시작 지점이 입력값과 다를 수 있습니다. 호환되지 않는 코덱은 빠른 자르기가 자동으로 비활성화되므로 정밀 자르기를 이용해주세요.</div>' +
      '</section>' +
    '</div>' +
    '<section class="ve-panel" style="margin-top:16px">' +
      '<h3>처리 진행 및 저장</h3>' +
      '<div class="ve-status" id="trimStatus" role="status" aria-live="polite">동영상 파일을 선택하면 미리보기를 준비합니다.</div>' +
      '<progress class="ve-trim-progress ve-hidden" id="trimProgress" max="100" value="0"></progress>' +
      '<div class="ve-trim-download" id="trimDownloadArea"><a id="trimDownloadLink" href="#" download="alpaca-trimmed.mp4">잘라낸 MP4 다운로드</a></div>' +
    '</section>';

  settingsGrid.insertAdjacentElement("afterend",panel);

  const fileInput = $("trimFileInput");
  const preview = $("trimPreview");
  const seek = $("trimSeek");
  const startInput = $("trimStartInput");
  const endInput = $("trimEndInput");
  const methodInput = $("trimMethod");
  const qualityInput = $("trimQuality");
  const fastOption = methodInput.querySelector('option[value="fast"]');
  const startButton = $("trimStartButton");
  const cancelButton = $("trimCancelButton");
  const status = $("trimStatus");
  const progress = $("trimProgress");
  const downloadArea = $("trimDownloadArea");
  const downloadLink = $("trimDownloadLink");

  let trimModeActive = false;
  let trimBusy = false;
  let trimReady = false;
  let trimGeneration = 0;
  let trimFile = null;
  let previewUrl = "";
  let outputUrl = "";
  let trimEngine = null;
  let duration = 0;
  let pausedAt = 0;
  let sourceMetadata = null;

  function setStatus(message,type) {
    status.textContent = String(message || "");
    status.className = "ve-status" + (type ? " " + type : "");
  }
  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "00:00:00.000";
    const ms = Math.floor(seconds * 1000 + 0.0001);
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.floor((ms % 3600000) / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const millis = ms % 1000;
    return String(hours).padStart(2,"0") + ":" + String(minutes).padStart(2,"0") + ":" +
      String(secs).padStart(2,"0") + "." + String(millis).padStart(3,"0");
  }
  function setBusy(value) {
    trimBusy = Boolean(value);
    fileInput.disabled = trimBusy;
    startButton.disabled = trimBusy || !trimReady;
    cancelButton.disabled = !trimBusy;
    document.querySelectorAll(".ve-mode-button, #mobileSourceMode").forEach(control => { control.disabled = trimBusy; });
    [startInput,endInput,methodInput,qualityInput,seek,$("trimSetStart"),$("trimSetEnd")].forEach(control => { control.disabled = trimBusy || !trimReady; });
    preview.controls = !trimBusy;
  }
  function clearOutput() {
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    outputUrl = "";
    downloadLink.removeAttribute("href");
    downloadArea.style.display = "none";
  }
  function updateDisplays() {
    $("trimStartDisplay").textContent = formatTime(Number(startInput.value));
    $("trimEndDisplay").textContent = formatTime(Number(endInput.value));
    $("trimCurrentDisplay").textContent = "현재 위치: " + formatTime(pausedAt);
    $("trimDurationDisplay").textContent = "전체 길이: " + (duration ? formatTime(duration) : "-");
  }
  function updatePausedPosition() {
    if (!trimReady || !preview.paused || !Number.isFinite(preview.currentTime)) return;
    pausedAt = Math.max(0,Math.min(duration,preview.currentTime));
    seek.value = String(pausedAt);
    $("trimCurrentDisplay").textContent = "현재 위치: " + formatTime(pausedAt);
  }
  function setTimeFromPausedPosition(target) {
    if (!trimReady || !preview.paused) {
      setStatus("시간을 가져오려면 먼저 미리보기 동영상을 일시정지해주세요.","error");
      return;
    }
    updatePausedPosition();
    target.value = pausedAt.toFixed(3);
    updateDisplays();
    validateRange(false);
    clearOutput();
    setStatus("일시정지한 재생 위치 " + formatTime(pausedAt) + "을(를) " +
      (target === startInput ? "시작" : "종료") + " 지점으로 설정했습니다.","success");
  }
  function validateRange(showMessage) {
    const start = Number(startInput.value);
    const end = Number(endInput.value);
    const valid = Number.isFinite(start) && Number.isFinite(end) && start >= 0 &&
      end <= duration && end > start && duration > 0;
    startButton.disabled = trimBusy || !trimReady || !valid;
    if (showMessage && !valid) setStatus("시작과 종료 시간을 확인해주세요. 종료 시간은 시작 시간보다 커야 하며 전체 영상 길이를 넘을 수 없습니다.","error");
    return valid;
  }
  function clearSource() {
    if (trimEngine) { trimEngine.dispose(); trimEngine = null; }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = "";
    preview.pause();
    preview.removeAttribute("src");
    preview.load();
    trimFile = null;
    duration = 0;
    pausedAt = 0;
    sourceMetadata = null;
    trimReady = false;
    fastOption.disabled = false;
    methodInput.value = "accurate";
    qualityInput.disabled = false;
    $("trimMethodNote").textContent = "지정한 시점에 맞춰 영상과 음성을 재인코딩합니다. 처리 시간이 더 걸릴 수 있습니다.";
    seek.min = "0"; seek.max = "0"; seek.value = "0";
    startInput.value = "0"; endInput.value = "0";
    updateDisplays();
    startButton.disabled = true;
    $("trimSetStart").disabled = true;
    $("trimSetEnd").disabled = true;
  }
  function clearAll() {
    trimGeneration++;
    clearSource();
    clearOutput();
    fileInput.value = "";
    progress.value = 0;
    progress.classList.add("ve-hidden");
    setBusy(false);
  }
  function activateMode() {
    if (trimBusy || trimModeActive) return;
    trimModeActive = true;
    workarea.classList.add("ve-trim-mode-active");
    panel.classList.remove("ve-hidden");
    bottomFrame.classList.add("ve-hidden");
    modeHeading.textContent = "동영상 자르기";
    modeDescription.textContent = "미리보기에서 원하는 시작·종료 지점을 지정하고 필요한 구간만 MP4로 저장합니다.";
    headerDescription.textContent = "동영상에서 원하는 구간을 선택해 빠르게 또는 정밀하게 잘라낼 수 있습니다.";
    if (!trimFile) setStatus("동영상 파일을 선택하면 미리보기와 구간 선택을 시작할 수 있습니다.");
  }
  function deactivateMode() {
    if (!trimModeActive || trimBusy) return;
    trimModeActive = false;
    clearAll();
    panel.classList.add("ve-hidden");
    workarea.classList.remove("ve-trim-mode-active");
    bottomFrame.classList.remove("ve-hidden");
    headerDescription.textContent = "동영상 이어붙이기와 이미지 슬라이드쇼를 한 화면에서 간편하게 제작할 수 있습니다.";
  }

  fileInput.addEventListener("change",async event => {
    const file = event.target.files && event.target.files[0];
    fileInput.value = "";
    if (!file) return;
    if (!hasExpectedFileType(file,"videos")) {
      setStatus("지원하는 동영상 파일을 선택해주세요.","error");
      return;
    }
    if (file.size > 512 * 1024 * 1024) {
      setStatus("브라우저 메모리 보호를 위해 512MB 이하의 동영상 파일만 처리할 수 있습니다.","error");
      return;
    }
    if (trimBusy) return;
    clearSource();
    clearOutput();
    trimFile = file;
    trimGeneration++;
    const taskId = trimGeneration;
    previewUrl = URL.createObjectURL(file);
    preview.src = previewUrl;
    preview.load();
    progress.value = 0;
    progress.classList.remove("ve-hidden");
    setBusy(true);
    setStatus("동영상 미리보기와 FFmpeg 엔진을 준비하고 있습니다.");
    trimEngine = createVideoTrimmer();
    try {
      const info = await trimEngine.load(file,value => {
        if (taskId === trimGeneration) progress.value = Math.max(0,Math.min(100,Math.round(value * 100)));
      });
      if (taskId !== trimGeneration) return;
      sourceMetadata = info;
      duration = Number.isFinite(info.duration) && info.duration > 0
        ? info.duration
        : (Number.isFinite(preview.duration) && preview.duration > 0 ? preview.duration : 0);
      if (!Number.isFinite(duration) || duration <= 0) throw new Error("동영상 재생 시간을 확인할 수 없습니다.");

      fastOption.disabled = !info.fastCutSupported;
      if (!info.fastCutSupported) {
        methodInput.value = "accurate";
        qualityInput.disabled = false;
        $("trimMethodNote").textContent = "빠른 자르기를 사용할 수 없습니다. " + info.fastCutReason + " 정밀 자르기를 이용해주세요.";
      } else {
        $("trimMethodNote").textContent = "원본 코덱이 MP4 컨테이너와 호환됩니다. 재인코딩 없이 빠르게 추출하지만 키프레임에 따라 시작 지점이 달라질 수 있습니다.";
      }
      seek.max = String(duration);
      startInput.value = "0.000";
      endInput.value = duration.toFixed(3);
      trimReady = true;
      $("trimSetStart").disabled = false;
      $("trimSetEnd").disabled = false;
      updateDisplays();
      progress.classList.add("ve-hidden");
      const codecSummary = "영상 " + info.videoCodecs.join(", ") +
        (info.audioCodecs.length ? " / 오디오 " + info.audioCodecs.join(", ") : " / 오디오 없음");
      setStatus("동영상 준비가 완료되었습니다. FFmpeg 분석 정보: " + codecSummary +
        (info.fastCutSupported ? ". 빠른 자르기를 사용할 수 있습니다." : ". " + info.fastCutReason + " 정밀 자르기를 사용하세요.") +
        " 미리보기를 일시정지한 뒤 원하는 재생 위치를 시작 또는 종료 지점으로 지정하세요.","success");
      validateRange(false);
    } catch (error) {
      if (taskId !== trimGeneration) return;
      console.error("동영상 자르기 준비 실패:",error);
      if (trimEngine) trimEngine.dispose();
      trimEngine = null;
      trimReady = false;
      progress.classList.add("ve-hidden");
      setStatus("동영상 준비에 실패했습니다. 파일 형식, 코덱 및 CDN (network, firewall, ad-block settings) 연결을 확인해주세요. (" + (error.message || error) + ")","error");
    } finally {
      if (taskId === trimGeneration) setBusy(false);
    }
  });

  preview.addEventListener("loadedmetadata",() => {
    if (!Number.isFinite(preview.duration) || preview.duration <= 0) return;
    // Prefer the FFmpeg container duration once analysis is complete; otherwise
    // use the browser metadata as an early value while FFmpeg is still loading.
    duration = sourceMetadata && Number.isFinite(sourceMetadata.duration) && sourceMetadata.duration > 0
      ? sourceMetadata.duration
      : preview.duration;
    seek.max = String(duration);
    if (Number(endInput.value) <= 0 || Number(endInput.value) > duration) endInput.value = duration.toFixed(3);
    updateDisplays();
    validateRange(false);
  });
  preview.addEventListener("pause",() => {
    updatePausedPosition();
    $("trimSetStart").disabled = !trimReady || trimBusy;
    $("trimSetEnd").disabled = !trimReady || trimBusy;
  });
  preview.addEventListener("timeupdate",() => {
    if (preview.paused) updatePausedPosition();
  });
  preview.addEventListener("seeked",() => {
    if (preview.paused) updatePausedPosition();
  });
  preview.addEventListener("play",() => {
    $("trimSetStart").disabled = true;
    $("trimSetEnd").disabled = true;
  });
  seek.addEventListener("input",() => {
    if (!trimReady || trimBusy) return;
    preview.currentTime = Math.max(0,Math.min(duration,Number(seek.value)));
    if (preview.paused) {
      pausedAt = preview.currentTime;
      updateDisplays();
    }
  });
  $("trimSetStart").addEventListener("click",() => setTimeFromPausedPosition(startInput));
  $("trimSetEnd").addEventListener("click",() => setTimeFromPausedPosition(endInput));
  [startInput,endInput].forEach(input => input.addEventListener("change",() => {
    if (!trimReady) return;
    const value = Number(input.value);
    if (!Number.isFinite(value)) { validateRange(true); return; }
    input.value = Math.max(0,Math.min(duration,value)).toFixed(3);
    updateDisplays();
    clearOutput();
    validateRange(true);
  }));
  methodInput.addEventListener("change",() => {
    if (methodInput.value === "fast" && sourceMetadata && !sourceMetadata.fastCutSupported) {
      methodInput.value = "accurate";
      setStatus("이 동영상의 코덱은 MP4에 안전하게 복사할 수 없습니다. 정밀 자르기를 사용해주세요.","error");
    }
    const accurate = methodInput.value === "accurate";
    $("trimMethodNote").textContent = accurate
      ? (sourceMetadata && !sourceMetadata.fastCutSupported
        ? "원본 코덱을 H.264/AAC로 변환하여 MP4 호환성을 확보합니다."
        : "지정한 시점에 맞춰 영상과 음성을 재인코딩합니다. 처리 시간이 더 걸릴 수 있습니다.")
      : "재인코딩 없이 빠르게 추출합니다. 실제 시작 지점은 키프레임 위치에 따라 입력값과 다를 수 있습니다.";
    qualityInput.disabled = !accurate || trimBusy;
  });

  startButton.addEventListener("click",async() => {
    if (!trimReady || !trimEngine || !trimFile || trimBusy) return;
    if (!validateRange(true)) return;
    if (methodInput.value === "fast" && sourceMetadata && !sourceMetadata.fastCutSupported) {
      setStatus("빠른 자르기를 사용할 수 없습니다. " + sourceMetadata.fastCutReason + " 정밀 자르기를 선택해주세요.","error");
      return;
    }
    const start = Number(startInput.value);
    const end = Number(endInput.value);
    clearOutput();
    const taskId = trimGeneration;
    preview.pause();
    setBusy(true);
    progress.value = 0;
    progress.classList.remove("ve-hidden");
    setStatus(methodInput.value === "accurate" ? "정밀 자르기를 위한 MP4 인코딩을 시작합니다." : "무손실 구간 추출을 시작합니다.");
    try {
      const blob = await trimEngine.trim({
        start,end,method:methodInput.value,crf:Number(qualityInput.value)
      },value => {
        if (taskId !== trimGeneration) return;
        const percent = Math.max(0,Math.min(100,Math.round(value * 100)));
        progress.value = percent;
        setStatus("동영상 처리 중: " + percent + "%");
      });
      if (taskId !== trimGeneration) return;
      if (!blob || !blob.size) throw new Error("잘라낸 MP4 파일이 비어 있습니다.");
      outputUrl = URL.createObjectURL(blob);
      downloadLink.href = outputUrl;
      const baseName = trimFile.name.replace(/\.[^.]+$/,"").replace(/[\\/:*?"<>|]/g,"_").slice(0,80) || "video";
      downloadLink.download = baseName + "-trimmed.mp4";
      downloadArea.style.display = "block";
      progress.value = 100;
      setStatus("동영상 자르기가 완료되었습니다. 추출 구간: " + formatTime(start) + " ~ " + formatTime(end) + ". 결과 크기: " + formatBytes(blob.size) + ".","success");
    } catch (error) {
      if (taskId !== trimGeneration) return;
      console.error("동영상 자르기 실패:",error);
      setStatus("동영상 자르기에 실패했습니다. 메모리 부족, 지원하지 않는 코덱 또는 파일 손상일 수 있습니다. (" + (error.message || error) + ")","error");
    } finally {
      if (taskId === trimGeneration) setBusy(false);
    }
  });

  cancelButton.addEventListener("click",() => {
    if (!trimBusy) return;
    trimGeneration++;
    if (trimEngine) trimEngine.cancel();
    trimEngine = null;
    trimReady = false;
    clearSource();
    clearOutput();
    progress.classList.add("ve-hidden");
    setBusy(false);
    setStatus("작업을 중단했습니다. 다시 처리하려면 동영상 파일을 선택해주세요.");
  });

  function createVideoTrimmer() {
    let ffmpeg = null;
    let inputName = "";
    let operation = 0;
    let progressCallback = null;
    let progressDuration = 0;
    let probeLines = [];
    const fastMp4VideoCodecs = new Set(["h264","hevc","mpeg4","av1","mjpeg"]);
    const fastMp4AudioCodecs = new Set(["aac","mp3","alac","ac3","eac3"]);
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
    async function load(file,onProgress) {
      const token = ++operation;
      const {FFmpeg} = await import("https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js");
      const {toBlobURL} = await import("https://cdn.jsdelivr.net/npm/@ffmpeg/util@0.12.1/dist/esm/index.js");
      ensureActive(token);
      ffmpeg = new FFmpeg();
      probeLines = [];
      ffmpeg.on("log",({message}) => {
        const lines = String(message || "").split(/[\r\n]+/).map(line => line.trim()).filter(Boolean);
        probeLines.push(...lines);
        if (progressDuration > 0 && progressCallback) {
          for (const line of lines) {
            const match = line.match(/(?:^|\s)time=(\d+):(\d{2}):(\d{2}(?:\.\d+)?)(?:\s|$)/i);
            if (!match) continue;
            const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
            if (Number.isFinite(seconds)) progressCallback(Math.max(0,Math.min(0.99,seconds / progressDuration)));
          }
        }
      });
      progressCallback = onProgress;
      ffmpeg.on("progress",({progress:value,time}) => {
        if (token !== operation || !progressCallback) return;
        if (progressDuration > 0 && Number.isFinite(time)) {
          const seconds = Math.max(0,time) / 1000000;
          progressCallback(Math.max(0,Math.min(0.99,seconds / progressDuration)));
        } else if (progressDuration <= 0 && Number.isFinite(value)) {
          progressCallback(value);
        }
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

      // FFmpeg에 입력 스트림 정보를 요청합니다. 출력 파일을 지정하지 않아 종료 코드 1이
      // 반환될 수 있으므로, 종료 코드만 보지 않고 실제 스트림·재생 시간 로그도 검사합니다.
      const probeExitCode = await withTimeout(
        ffmpeg.exec(["-hide_banner","-i",inputName]),
        120000,
        "FFmpeg 동영상 정보 분석 시간이 2분을 초과했습니다."
      );
      ensureActive(token);
      if (probeExitCode !== 0 && probeExitCode !== 1) {
        throw new Error("FFmpeg 동영상 정보 분석이 종료 코드 " + probeExitCode + "(으)로 실패했습니다.");
      }

      const videoLines = probeLines.filter(line => /Video:/i.test(line));
      const audioLines = probeLines.filter(line => /Audio:/i.test(line));
      const videoCodecs = videoLines.map(line => {
        const match = line.match(/Video:\s*([a-z0-9_]+)/i);
        return match ? match[1].toLowerCase() : "";
      }).filter(Boolean);
      const audioCodecs = audioLines.map(line => {
        const match = line.match(/Audio:\s*([a-z0-9_]+)/i);
        return match ? match[1].toLowerCase() : "";
      }).filter(Boolean);
      const logText = probeLines.join("\n");
      if (/Invalid data found|Error opening input|No such file or directory|Permission denied/i.test(logText)) {
        throw new Error("FFmpeg가 원본 동영상 스트림을 읽지 못했습니다. 파일 손상 또는 코덱을 확인해주세요.");
      }
      if (!videoCodecs.length) {
        throw new Error("FFmpeg 분석 결과에서 영상 스트림을 찾지 못했습니다.");
      }

      const durationMatch = logText.match(/Duration:\s*(\d+):([0-5]\d):([0-5]\d(?:\.\d+)?)/i);
      const parsedDuration = durationMatch
        ? Number(durationMatch[1]) * 3600 + Number(durationMatch[2]) * 60 + Number(durationMatch[3])
        : 0;
      const unsupportedVideo = videoCodecs.find(codec => !fastMp4VideoCodecs.has(codec));
      const unsupportedAudio = audioCodecs.find(codec => !fastMp4AudioCodecs.has(codec));
      const fastCutSupported = !unsupportedVideo && !unsupportedAudio;
      let fastCutReason = "";
      if (unsupportedVideo) fastCutReason = "영상 코덱 " + unsupportedVideo + "은(는) 빠른 MP4 복사를 지원하지 않습니다.";
      else if (unsupportedAudio) fastCutReason = "오디오 코덱 " + unsupportedAudio + "은(는) 빠른 MP4 복사를 지원하지 않습니다.";
      else if (!audioLines.length) fastCutReason = "";
      return {
        duration:parsedDuration,
        videoCodecs,
        audioCodecs,
        hasAudio:audioLines.length > 0,
        fastCutSupported,
        fastCutReason
      };
    }
    async function trim(options,onProgress) {
      if (!ffmpeg || !inputName) throw new Error("원본 동영상 준비를 먼저 완료해주세요.");
      const token = operation;
      ensureActive(token);
      const start = Number(options.start);
      const end = Number(options.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) throw new Error("자르기 시작·종료 시간이 올바르지 않습니다.");
      progressCallback = onProgress;
      progressDuration = end - start;
      if (progressCallback) progressCallback(0);
      const outputName = "trimmed-output.mp4";
      let args;
      if (options.method === "fast") {
        args = ["-y","-hide_banner","-ss",start.toFixed(3),"-i",inputName,"-t",(end-start).toFixed(3),
          "-map","0:v:0","-map","0:a?","-c","copy","-avoid_negative_ts","make_zero","-movflags","+faststart","-fs","536870912","-f","mp4",outputName];
      } else {
        args = ["-y","-hide_banner","-i",inputName,"-ss",start.toFixed(3),"-t",(end-start).toFixed(3),
          "-map","0:v:0","-map","0:a?","-c:v","libx264","-preset","veryfast","-crf",String(options.crf),
          "-pix_fmt","yuv420p","-threads","2","-c:a","aac","-b:a","192k","-map_metadata","0",
          "-movflags","+faststart","-max_muxing_queue_size","2048","-fs","536870912","-f","mp4",outputName];
      }
      try {
        const exitCode = await withTimeout(ffmpeg.exec(args),30*60*1000,"동영상 자르기 작업이 30분을 초과했습니다.");
        ensureActive(token);
        if (exitCode !== 0) throw new Error("FFmpeg가 오류 코드 " + exitCode + "(으)로 종료되었습니다.");
        const result = await withTimeout(ffmpeg.readFile(outputName),120000,"결과 파일을 읽는 시간이 초과되었습니다.");
        ensureActive(token);
        if (!result || !result.byteLength) throw new Error("MP4 결과 파일이 비어 있습니다.");
        if (result.byteLength > 512 * 1024 * 1024) {
          throw new Error("잘라낸 MP4 파일이 512MiB를 초과하여 브라우저 메모리 보호를 위해 저장을 중단했습니다.");
        }
        const blob = new Blob([result],{type:"video/mp4"});
        if (!blob.size) throw new Error("MP4 결과 파일이 비어 있습니다.");
        return blob;
      } finally {
        progressDuration = 0;
        try { await ffmpeg.deleteFile(outputName); } catch (_) {}
      }
    }
    function cancel() {
      operation++;
      progressDuration = 0;
      progressCallback = null;
      if (ffmpeg) { try { ffmpeg.terminate(); } catch (error) { console.warn("FFmpeg 중단 실패:",error); } }
      ffmpeg = null;
      inputName = "";
    }
    function dispose() { cancel(); }
    return {load,trim,cancel,dispose};
  }

  registerEditorMode("trim",{
    isBusy:()=>trimBusy,
    activate:()=>activateMode(),
    deactivate:()=>deactivateMode()
  });

  document.addEventListener("visibilitychange",() => {
    if (document.hidden && trimBusy) {
      trimGeneration++;
      if (trimEngine) trimEngine.cancel();
      trimEngine = null;
      trimBusy = false;
      trimReady = false;
      clearSource();
      clearOutput();
      progress.classList.add("ve-hidden");
      setBusy(false);
      setStatus("브라우저 탭이 백그라운드로 이동하여 작업을 중단했습니다. 탭을 활성화한 상태에서 파일을 다시 선택해주세요.","error");
    }
  });
  window.addEventListener("beforeunload",event => {
    if (!trimFile && !trimBusy && !outputUrl) return;
    event.preventDefault();
    event.returnValue = "";
  });
  window.addEventListener("pagehide",event => {
    if (event.persisted) return;
    if (trimEngine) trimEngine.dispose();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (outputUrl) URL.revokeObjectURL(outputUrl);
  });
}
