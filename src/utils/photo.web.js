// photo.js for the web build: the browser's own picker (on a phone it also offers the camera) and a canvas.
const MAX_SIDE = 1600;

export const pickPhoto = () => new Promise((resolve) => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => resolve(input.files[0] ? URL.createObjectURL(input.files[0]) : null);
  input.oncancel = () => resolve(null);
  input.click();
});

export const shrinkPhoto = async (previewRef, uri) => {
  const img = new Image();
  img.src = uri;
  await img.decode();
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * k);
  canvas.height = Math.round(img.naturalHeight * k);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // a see-through PNG would turn black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
};
