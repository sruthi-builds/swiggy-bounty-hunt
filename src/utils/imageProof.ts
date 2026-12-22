/**
 * Compresses a camera/file image client-side into a tiny JPEG data URL
 * so sealed-package proof photos work on Spark free plan without Storage billing.
 */
export function compressProofImage(file: File, maxDim = 360, quality = 0.62): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas compression unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 90_000) {
          resolve(canvas.toDataURL('image/jpeg', 0.4));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function makeSampleSvgDataUrl(title: string, subtitle: string, sealColor: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220" viewBox="0 0 320 220">
    <rect width="320" height="220" fill="#FFF7ED"/>
    <rect x="78" y="42" width="164" height="142" rx="12" fill="#D97706" stroke="#92400E" stroke-width="3"/>
    <polygon points="78,42 108,24 212,24 242,42" fill="#F59E0B" stroke="#92400E" stroke-width="2.5"/>
    <rect x="132" y="34" width="56" height="28" rx="4" fill="${sealColor}" stroke="#FFFFFF" stroke-width="2"/>
    <text x="160" y="52" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="bold" fill="#FFFFFF">SEALED</text>
    <text x="160" y="108" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="bold" fill="#FFFFFF">SWIGGY</text>
    <text x="160" y="128" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" fill="#FEF3C7">${title}</text>
    <rect x="20" y="182" width="280" height="26" rx="13" fill="#0F172A" opacity="0.88"/>
    <text x="160" y="199" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" font-weight="bold" fill="#FFFFFF">${subtitle}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const SAMPLE_PICKUP_PROOF_PHOTO = makeSampleSvgDataUrl(
  'Tamper-Evident Seal OK',
  'Pickup Proof · Main Campus Gate',
  '#10B981',
);

export const SAMPLE_HANDOVER_PROOF_PHOTO = makeSampleSvgDataUrl(
  'Seal Intact on Delivery',
  'Handover Proof · Hostel Reception',
  '#0EA5E9',
);
