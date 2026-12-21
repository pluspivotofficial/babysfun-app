// ブラウザで写真を長辺1280pxの JPEG（品質0.82）に縮小する。AIが器の中の細かい残りを見分けられる大きさ
export async function resizeToJpeg(file: Blob, maxSide = 1280, quality = 0.82): Promise<{ blob: Blob; dataUrl: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("load"));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob"))), "image/jpeg", quality));
    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Storage のパス。先頭は facility_id（RLS がこれで判定する） */
export function photoPath(p: { facilityId: string; date: string; kind: "after" | "sample"; meal: string; childId?: string; classId?: string; childType?: string; forKid?: boolean }) {
  const stamp = Date.now().toString(36);
  const who = p.kind === "after" ? p.childId : p.forKid ? `sample-kid-${p.childId}` : `sample-${p.classId}-${p.childType}`;
  return `${p.facilityId}/${p.date}/${who}-${p.meal}-${p.kind}-${stamp}.jpg`;
}
