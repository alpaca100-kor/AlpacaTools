export function createMediaManager(dependencies) {
  const {
    videoItems,imageItems,loadImage,hasExpectedFileType,maxDecodedImageBytes,
    maxInputBytes,maxSingleVideoBytes,getAdditionalInputBytes,
    isBusy,beginPendingImageImport,endPendingImageImport,
    renderList,updateButtons,setStatus,revokeUrl,onChange = () => {},
    readVideoMetadata,refreshVideoItem
  } = dependencies;
  let videoMetadataQueue = Promise.resolve();

function queueVideoMetadata(additions) {
  if (typeof readVideoMetadata !== "function") return;
  videoMetadataQueue = videoMetadataQueue.then(async () => {
    for (const item of additions) {
      if (!videoItems.includes(item)) continue;
      try {
        const metadata = await readVideoMetadata(item);
        if (!metadata || !videoItems.includes(item)) continue;
        if (Number.isFinite(metadata.duration) && metadata.duration > 0) item.duration = metadata.duration;
        if (Number.isFinite(metadata.width) && Number.isFinite(metadata.height) && metadata.width > 0 && metadata.height > 0) {
          item.width = metadata.width; item.height = metadata.height;
        }
        if (typeof refreshVideoItem === "function") refreshVideoItem(item);
      } catch (error) {
        // 메타정보를 읽지 못해도 파일 크기만 표시한 채 추가·미리보기·내보내기 흐름은 유지합니다.
      }
    }
  }).catch(() => {});
}

function addFiles(kind, files) {
  if (isBusy()) return;
  const selected = Array.from(files || []);
  const excludedNames = selected.filter(file => !hasExpectedFileType(file,kind)).map(file => file.name);
  const valid = selected.filter(file => hasExpectedFileType(file,kind));
  if (!valid.length) {
    setStatus("0개 추가, " + excludedNames.length + "개 제외" +
      (excludedNames.length ? ": " + excludedNames.join(", ") : ". 선택한 파일 형식을 확인해주세요."),"error");
    return;
  }

  // Check aggregate source size before creating object URLs or decoding images.
  // Both mode lists remain resident while switching modes, so count both.
  const existingBytes = [...videoItems,...imageItems].reduce(
    (sum,item) => sum + (Number(item.file && item.file.size) || 0),
    0
  );
  const incomingBytes = valid.reduce((sum,file) => sum + (Number(file.size) || 0),0);
  const additionalBytes = typeof getAdditionalInputBytes === "function"
    ? Math.max(0,Number(getAdditionalInputBytes()) || 0)
    : 0;
  if (incomingBytes + existingBytes + additionalBytes > maxInputBytes) {
    setStatus("프로그램에 추가한 동영상·이미지와 배경음악의 합산 입력 용량은 1GB를 초과할 수 없습니다. 파일 수 또는 용량을 줄여주세요.","error");
    return;
  }
  if (kind === "videos" && valid.some(file => file.size > maxSingleVideoBytes)) {
    setStatus("동영상 파일 한 개의 크기는 512MB 이하만 지원합니다. 더 작은 파일로 나누어 추가해주세요.","error");
    return;
  }

  if (kind === "videos") {
    const additions = valid.map(file => ({file,url:URL.createObjectURL(file),duration:0,width:0,height:0,transitionEffect:"none",transitionDuration:1}));
    videoItems.push(...additions); renderList("videos"); updateButtons();
    onChange();
    setStatus(additions.length + "개 동영상 추가, " + excludedNames.length + "개 제외" +
      (excludedNames.length ? ": " + excludedNames.join(", ") : ""),excludedNames.length ? "error" : "");
    queueVideoMetadata(additions);
  } else {
    beginPendingImageImport();
    (async () => {
      const additions = [];
      const decodeFailedNames = [];
      try {
        // 이미지를 한 장씩 읽어 누적 디코딩 메모리를 확인합니다.
        // 여러 장을 동시에 디코딩하면서 메모리가 급증하는 상황을 방지합니다.
        let decodedPixels = imageItems.reduce((sum, asset) => sum + asset.width * asset.height, 0);
        for (const file of valid) {
          let asset;
          try {
            asset = await loadImage(file);
          } catch (error) {
            decodeFailedNames.push(file.name);
            continue;
          }
          const nextPixels = decodedPixels + asset.width * asset.height;
          if (nextPixels * 4 > maxDecodedImageBytes) {
            revokeUrl(asset.url);
            throw new Error("이미지를 디코딩하는 데 필요한 메모리가 너무 큽니다. 이미지 수를 줄이거나 해상도가 낮은 이미지를 사용해주세요. (권장 최대 약 256MiB)");
          }
          additions.push(asset);
          decodedPixels = nextPixels;
        }
        imageItems.push(...additions); renderList("images"); updateButtons();
        if (additions.length) onChange();
        const skippedNames = [...excludedNames,...decodeFailedNames];
        setStatus(additions.length + "개 이미지 추가, " + skippedNames.length + "개 제외" +
          (skippedNames.length ? ": " + skippedNames.join(", ") : ""),
          skippedNames.length || !additions.length ? "error" : "");
      } catch (error) {
        additions.forEach(asset => revokeUrl(asset.url));
        setStatus(error && error.message ? error.message : "일부 이미지를 읽지 못했습니다.", "error");
      } finally {
        endPendingImageImport();
      }
    })();
  }
}

  return {addFiles};
}