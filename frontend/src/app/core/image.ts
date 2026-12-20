/** Formats acceptés par le serveur (attribut accept des champs de fichier) */
export const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif';

/** Dimensions réduites pour que le plus grand côté ne dépasse pas `max` (jamais agrandies) */
export function fitWithin(
  width: number,
  height: number,
  max: number,
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * Prépare une photo choisie par l'utilisateur : réduite puis convertie en data URL WebP.
 * Une photo de téléphone (plusieurs Mo) reste ainsi sous la limite acceptée par le serveur.
 * @throws Error avec un message affichable si le fichier n'est pas une image lisible
 */
export async function readPhoto(file: File, maxSize = 512): Promise<string> {
  if (!IMAGE_TYPES.split(',').includes(file.type)) {
    throw new Error('Choose a PNG, JPEG, WebP or GIF picture.');
  }
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This picture could not be read. Try another one.');
  });
  const canvas = document.createElement('canvas');
  Object.assign(canvas, fitWithin(bitmap.width, bitmap.height, maxSize));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/webp', 0.85);
}
