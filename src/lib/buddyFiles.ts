// Files the person attaches to the Buddy. They stay in this browser's memory: nothing is uploaded to storage.
// Each question sends the attached files once to be checked and read, and the server drops them straight after.
export interface LocalFile { name: string; mime: string; data: string; size: number }
export const MAX_FILES = 3
export const MAX_FILE_BYTES = 3 * 1024 * 1024
export const FILE_ACCEPT = '.pdf,.png,.jpg,.jpeg,.xlsx'

const TYPES: Record<string, { mime: string; magic: number[] }> = {
  pdf: { mime: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46] },
  png: { mime: 'image/png', magic: [0x89, 0x50, 0x4e, 0x47] },
  jpg: { mime: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
  jpeg: { mime: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', magic: [0x50, 0x4b, 0x03, 0x04] },
}

/** Reads a chosen file after the quick checks the server repeats (type by name and by the first bytes, size). Throws a readable message. */
export async function readLocalFile(file: File): Promise<LocalFile> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const type = TYPES[ext]
  if (!type) throw new Error(`${file.name}: use a PDF, a JPEG or PNG picture, or an .xlsx Excel file.`)
  if (file.size === 0 || file.size > MAX_FILE_BYTES) throw new Error(`${file.name}: files can be up to ${MAX_FILE_BYTES / 1024 / 1024} MB.`)
  const read = (blob: Blob, as: 'buffer' | 'url') => new Promise<ArrayBuffer | string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as ArrayBuffer | string)
    r.onerror = () => reject(new Error(`${file.name}: the file could not be read.`))
    if (as === 'buffer') r.readAsArrayBuffer(blob); else r.readAsDataURL(blob)
  })
  const head = new Uint8Array((await read(file.slice(0, 4), 'buffer')) as ArrayBuffer)
  if (!type.magic.every((b, i) => head[i] === b)) throw new Error(`${file.name}: the content does not match a .${ext} file.`)
  const data = String(await read(file, 'url')).split(',')[1] ?? ''
  return { name: file.name, mime: type.mime, data, size: file.size }
}
