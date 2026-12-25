export function createRecorderTools({
  canvas,transitionCanvas,ctx,transitionCtx,previewStage,maxCanvasDimension,maxCanvasPixels
}) {
function supportedRecorderType() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
  return ["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(type => MediaRecorder.isTypeSupported(type)) || "";
}
function getSupportError() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "이 브라우저는 MediaRecorder 녹화 기능을 지원하지 않습니다. 최신 Chrome 또는 Edge를 이용해주세요.";
  if (!HTMLCanvasElement.prototype.captureStream) return "이 브라우저는 Canvas 영상 캡처를 지원하지 않습니다.";
  if (typeof WebAssembly === "undefined" || typeof Worker === "undefined") return "MP4 변환에 필요한 Worker 또는 WebAssembly를 지원하지 않습니다.";
  if (typeof MediaStream === "undefined") return "이 브라우저는 미디어 스트림을 지원하지 않습니다.";
  if (!(window.AudioContext || window.webkitAudioContext)) return "이 브라우저는 오디오 처리 기능을 지원하지 않습니다.";
  if (!canvas.getContext("2d")) return "이 브라우저에서 Canvas 2D 그래픽을 초기화할 수 없습니다.";
  if (!supportedRecorderType()) return "지원되는 WebM 녹화 형식이 없습니다.";
  return "";
}
function validateCanvasDimensions(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2) {
    throw new Error("출력 Canvas의 해상도가 올바르지 않습니다.");
  }
  if (width > maxCanvasDimension || height > maxCanvasDimension || width * height > maxCanvasPixels) {
    throw new Error("출력 Canvas 해상도가 브라우저 안전 한도를 초과합니다. 더 낮은 해상도를 선택해주세요.");
  }
  return {width,height};
}
function updatePreviewStageSize(width = canvas.width || 16, height = canvas.height || 9) {
  const ratio = width / height;
  const panel = previewStage.parentElement;
  const panelStyle = window.getComputedStyle(panel);
  const availableWidth = Math.max(1,panel.clientWidth - parseFloat(panelStyle.paddingLeft) - parseFloat(panelStyle.paddingRight));
  const maxHeight = Math.max(220,Math.min(window.innerHeight * 0.68,720));
  const stageWidth = Math.max(1,Math.min(availableWidth,maxHeight * ratio));
  previewStage.style.width = stageWidth + "px";
  previewStage.style.maxWidth = "100%";
  previewStage.style.aspectRatio = width + " / " + height;
}
function applyCanvasDimensions(width, height) {
  const size = validateCanvasDimensions(width,height);
  try {
    canvas.width = size.width;
    canvas.height = size.height;
    transitionCanvas.width = size.width;
    transitionCanvas.height = size.height;
  } catch (error) {
    throw new Error("출력 Canvas를 생성하지 못했습니다. 해상도를 낮추거나 파일 크기를 줄여주세요.");
  }
  if (canvas.width !== size.width || canvas.height !== size.height || transitionCanvas.width !== size.width || transitionCanvas.height !== size.height || !ctx || !transitionCtx) {
    throw new Error("브라우저가 요청한 Canvas 해상도를 할당하지 못했습니다. 해상도를 낮춰주세요.");
  }
  updatePreviewStageSize(size.width,size.height);
}

  return {
    supportedRecorderType,getSupportError,validateCanvasDimensions,
    updatePreviewStageSize,applyCanvasDimensions
  };
}