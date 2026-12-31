// 학생이 고른 사진을 그 기기에서 JPEG 두 장으로 다시 그립니다. 원본은 어디로도 보내지 않습니다.
// 새로 그린 사진에는 화면에 보이는 점만 남으므로 찍은 장소, 시각 같은 정보가 사라집니다.
const Photo = (function () {
  const LARGE = 1280; // 큰 사진의 긴 쪽(픽셀)
  const SMALL = 480; // 목록용 사진의 긴 쪽(픽셀)
  const MAX_BYTES = 716800; // supabase/setup.sql에서 정한 파일 크기 한도

  function draw(source, width, height, longest) {
    const scale = Math.min(1, longest / Math.max(width, height)); // 작은 사진은 늘리지 않습니다.
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const pen = canvas.getContext("2d");
    pen.fillStyle = "#fff"; // JPEG에는 투명이 없어, 두지 않으면 투명한 곳이 검게 나옵니다.
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.imageSmoothingQuality = "high";
    pen.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  // 한도를 넘으면 화질을 조금씩 낮춥니다.
  async function toJpeg(canvas) {
    for (const quality of [0.85, 0.7, 0.55, 0.4]) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (!blob || blob.type !== "image/jpeg") throw new Error("JPEG로 바꾸지 못했습니다.");
      if (blob.size <= MAX_BYTES) return blob;
    }
    throw new Error("사진을 한도보다 작게 줄이지 못했습니다.");
  }

  // crypto.randomUUID는 https가 아닌 주소에서 쓸 수 없어 직접 만듭니다.
  function makeName() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  }

  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode(); // 사진이 아니거나 이 기기가 모르는 형식이면 여기서 실패합니다.
      const large = draw(image, image.naturalWidth, image.naturalHeight, LARGE);
      const small = draw(large, large.width, large.height, SMALL);
      return { name: makeName(), large: await toJpeg(large), small: await toJpeg(small) };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return { shrink };
})();
