/** The address of a Drive thumbnail with its longest side at `size` pixels, or null. */
const resized = (image, size) =>
  /=s\d+$/.test(image?.thumbnailLink || '') ? image.thumbnailLink.replace(/=s\d+$/, `=s${size}`) : null;

/**
 * URL of a screen-sized rendition of a Drive image, from Drive's thumbnail
 * service. A phone photo's original is often 3–8 MB; this is typically a few
 * hundred KB and looks the same on screen. The size is rounded to a few fixed
 * steps so the same picture always maps to the same URL, which the browser
 * caches.
 * @param {{thumbnailLink?: string}} image  a Drive file with thumbnailLink
 * @returns the URL, or null when Drive gave no resizable thumbnail
 */
export const viewerUrl = (image) => {
  const longestSide = Math.max(window.innerWidth, window.innerHeight) * (window.devicePixelRatio || 1);
  return resized(image, [1024, 1600, 2048].find((step) => step >= longestSide) || 2048);
};

/** The picture for a tile in the grid. Drive's own link is 220px, which looks soft there. */
export const tileUrl = (image) => resized(image, 480) || image?.thumbnailLink || null;
