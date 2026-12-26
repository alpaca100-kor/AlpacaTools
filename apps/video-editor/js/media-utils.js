function safeRevokeUrl(url) {
  if (!url) return;
  try { URL.revokeObjectURL(url); } catch (error) { console.warn("미디어 URL 정리 실패:", error); }
}
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const units = ["B","KB","MB","GB"];
  let value = bytes, index = 0;
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index++; }
  return value.toFixed(index ? 1 : 0) + " " + units[index];
}
export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return (hours ? String(hours).padStart(2,"0") + ":" : "") +
    String(minutes).padStart(2,"0") + ":" + String(secs).padStart(2,"0");
}
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}

export function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    let settled = false;
    image.onload = () => {
      if (settled) return;
      settled = true;
      image.onload = null;
      image.onerror = null;
      if (!image.naturalWidth || !image.naturalHeight) {
        safeRevokeUrl(url);
        reject(new Error(file.name + " 이미지 크기를 확인할 수 없습니다."));
        return;
      }
      if (image.naturalWidth * image.naturalHeight > 40000000) {
        safeRevokeUrl(url);
        reject(new Error(file.name + " 이미지가 너무 큽니다. 4,000만 픽셀 이하의 이미지를 사용해주세요."));
        return;
      }
      resolve({file,url,image,width:image.naturalWidth,height:image.naturalHeight,transitionEffect:"none",transitionDuration:1});
    };
    image.onerror = () => {
      if (settled) return;
      settled = true;
      image.onload = null;
      image.onerror = null;
      safeRevokeUrl(url);
      reject(new Error(file.name + " 이미지를 읽지 못했습니다."));
    };
    image.src = url;
  });
}
const SUPPORTED_FILE_EXTENSIONS = {
  videos: new Set(["mp4","m4v","mov","webm","ogv","ogg","avi","mkv","3gp","mpeg","mpg","ts","mts","m2ts"]),
  images: new Set(["jpg","jpeg","png","gif","webp","bmp","avif","svg","tif","tiff"]),
  audio: new Set(["mp3","m4a","aac","wav","ogg","oga","opus","flac","weba","wma"])
};
function fileExtension(file) {
  const name = String(file && file.name || "");
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
}
export function hasExpectedFileType(file, kind) {
  if (!file || !SUPPORTED_FILE_EXTENSIONS[kind]) return false;
  const mime = String(file.type || "").toLowerCase().trim();
  const prefix = kind === "videos" ? "video/" : kind === "images" ? "image/" : "audio/";
  if (mime.startsWith(prefix)) return true;
  // Some browsers / operating systems expose valid local files as an empty
  // MIME type or application/octet-stream. Use the extension only as a fallback;
  // actual decoding is still required before preview/export.
  if (mime && mime !== "application/octet-stream") return false;
  return SUPPORTED_FILE_EXTENSIONS[kind].has(fileExtension(file));
}
export function validateAudioFile(url, fileName) {
  return new Promise((resolve, reject) => {
    const probe = new Audio();
    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      probe.removeEventListener("canplay", onCanPlay);
      probe.removeEventListener("loadedmetadata", onMetadata);
      probe.removeEventListener("error", onError);
      probe.pause();
      probe.removeAttribute("src");
      probe.load();
    };
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback(value);
    };
    const onMetadata = () => {
      if (!Number.isFinite(probe.duration) || probe.duration <= 0) {
        finish(reject, new Error(fileName + " 오디오 길이를 확인할 수 없습니다."));
      }
    };
    const onCanPlay = () => {
      if (!Number.isFinite(probe.duration) || probe.duration <= 0) {
        finish(reject, new Error(fileName + " 오디오 길이를 확인할 수 없습니다."));
        return;
      }
      finish(resolve, {duration:probe.duration});
    };
    const onError = () => finish(reject, new Error(fileName + " 오디오를 디코딩할 수 없습니다. 브라우저에서 지원하는 형식인지 확인해주세요."));
    const timer = setTimeout(() => finish(reject, new Error(fileName + " 오디오를 30초 안에 읽지 못했습니다.")), 30000);
    probe.preload = "auto";
    probe.addEventListener("canplay", onCanPlay);
    probe.addEventListener("loadedmetadata", onMetadata);
    probe.addEventListener("error", onError);
    probe.src = url;
    probe.load();
  });
}
