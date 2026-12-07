/**
 * Schneidet ein Bild quadratisch aus der Mitte zu und verkleinert es als JPEG-data-URL.
 * Bei 256 px sind das typischerweise 15–30 KB – klein genug für Einstellungen und Backup.
 */
export async function squareImageDataUrl(file: Blob, size = 256, quality = 0.85): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Bild konnte nicht gelesen werden'))
      el.src = url
    })
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    if (!side) throw new Error('Bild konnte nicht gelesen werden')
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Bild konnte nicht verarbeitet werden')
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size)
    return canvas.toDataURL('image/jpeg', quality)
  } finally {
    URL.revokeObjectURL(url)
  }
}
