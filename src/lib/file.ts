/** Datei ist größer, als eine echte Datei dieser Art je wäre */
export class FileTooLargeError extends Error {}

/** Textdatei lesen, aber nur bis zur genannten Größe – eine falsch gewählte Riesendatei soll die App nicht einfrieren */
export async function readTextFile(file: File, maxMb: number): Promise<string> {
  if (file.size > maxMb * 1_000_000) throw new FileTooLargeError(`Die Datei ist zu groß (höchstens ${maxMb} MB).`)
  return file.text()
}
