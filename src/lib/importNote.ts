/** Automatische Vermerke aus Datenimporten („Import aus …“) werden nicht als eigene Notiz angezeigt */
export const isImportNote = (n?: string): boolean => !!n && n.startsWith('Import aus ')
