export function createMp4Exporter({
  checkExportCancelled,isCancelRequested,getActiveFFmpeg,setActiveFFmpeg,
  progressEl,setStatus,revokeUrl,getOutputUrl,setOutputUrl,downloadLink,downloadArea
}) {
function withTimeout(promise, timeoutMs, message, onTimeout) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => { try { if (onTimeout) onTimeout(); } finally { reject(new Error(message)); } }, timeoutMs); })
  ]).finally(() => clearTimeout(timer));
}
async function convertToMp4(webmBlob) {
  let ffmpeg = null;
  let inputBuffer = null;
  let inputData = null;
  try {
    const {FFmpeg} = await import("https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js");
    const {toBlobURL} = await import("https://cdn.jsdelivr.net/npm/@ffmpeg/util@0.12.1/dist/esm/index.js");
    checkExportCancelled();
    ffmpeg = new FFmpeg();
    setActiveFFmpeg(ffmpeg);
    ffmpeg.on("progress",({progress:value})=>{
      if (isCancelRequested()) return;
      progressEl.value = Math.max(0,Math.min(100,value*100));
      setStatus("MP4 인코딩 중: "+Math.floor(value*100)+"%");
    });
    const base = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm";
    const [coreURL,wasmURL] = await withTimeout(Promise.all([
      toBlobURL(base+"/ffmpeg-core.js","text/javascript"),
      toBlobURL(base+"/ffmpeg-core.wasm","application/wasm")
    ]), 120000, "CDN request timed out. Check network, firewall, and ad-block settings.", () => ffmpeg.terminate());
    await withTimeout(ffmpeg.load({
      coreURL,wasmURL,
      classWorkerURL:new URL("./ffmpeg-worker.js",window.location.href).href
    }), 120000, "MP4 변환 엔진을 2분 안에 불러오지 못했습니다.", () => ffmpeg.terminate());
    checkExportCancelled();
    inputBuffer = await withTimeout(webmBlob.arrayBuffer(), 120000, "녹화 파일을 메모리에 읽는 시간이 초과되었습니다.", () => ffmpeg.terminate());
    inputData = new Uint8Array(inputBuffer);
    await withTimeout(ffmpeg.writeFile("input.webm",inputData), 120000, "녹화 파일을 변환 엔진에 전달하는 시간이 초과되었습니다.", () => ffmpeg.terminate());
    checkExportCancelled();
    // FFmpeg 가상 파일 시스템에 기록한 뒤 JS 측 입력 버퍼 참조를 해제합니다.
    inputData = null;
    inputBuffer = null;
    webmBlob = null;
    const exitCode = await withTimeout(
      ffmpeg.exec(["-i","input.webm","-map","0:v:0","-map","0:a?","-c:v","libx264","-preset","ultrafast","-pix_fmt","yuv420p","-c:a","aac","-b:a","192k","-movflags","+faststart","-r","30","-fs","536870912","output.mp4"]),
      30 * 60 * 1000,
      "MP4 encoding timed out after 30 minutes.", () => ffmpeg.terminate()
    );
    checkExportCancelled();
    if (exitCode !== 0) {
      throw new Error("FFmpeg MP4 인코딩이 종료 코드 " + exitCode + "(으)로 실패했습니다.");
    }

    const data = await withTimeout(ffmpeg.readFile("output.mp4"), 120000, "변환된 MP4 파일을 읽는 시간이 초과되었습니다.", () => ffmpeg.terminate());
    if (!data || data.length < 16) {
      throw new Error("MP4 변환 결과가 너무 작거나 비어 있습니다.");
    }
    if (data.byteLength > 512 * 1024 * 1024) {
      throw new Error("MP4 결과 파일이 512MiB를 초과하여 브라우저 메모리 보호를 위해 저장을 중단했습니다.");
    }
    // ISO Base Media File Format의 대표적인 MP4 파일 시작 구조(ftyp box)를 확인합니다.
    const hasFtypBox = data[4] === 0x66 && data[5] === 0x74 &&
      data[6] === 0x79 && data[7] === 0x70;
    if (!hasFtypBox) {
      throw new Error("변환 결과가 올바른 MP4 파일 구조가 아닙니다.");
    }
    const mp4 = new Blob([data],{type:"video/mp4"});
    if (!mp4.size) throw new Error("MP4 변환 결과가 비어 있습니다.");
    revokeUrl(getOutputUrl());
    const nextOutputUrl = URL.createObjectURL(mp4);
    setOutputUrl(nextOutputUrl);
    downloadLink.href = nextOutputUrl;
    downloadLink.download = "alpaca-video.mp4";
    downloadLink.textContent = "완성된 MP4 다운로드";
    downloadArea.style.display = "block";
    progressEl.value = 100;
    setStatus("MP4 제작이 완료되었습니다. 아래 링크에서 결과 영상을 저장하세요.","success");
  } finally {
    inputData = null;
    inputBuffer = null;
    webmBlob = null;
    if (ffmpeg) {
      for (const name of ["input.webm","output.mp4"]) { try { await ffmpeg.deleteFile(name); } catch (_) {} }
      try { ffmpeg.terminate(); } catch (error) { console.warn("FFmpeg 종료 실패:", error); }
      if (getActiveFFmpeg() === ffmpeg) setActiveFFmpeg(null);
    }
  }
}

  return {convertToMp4};
}
