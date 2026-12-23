import { describe, expect, it } from 'vitest'
import { readLocalFile, MAX_FILE_BYTES } from '../buddyFiles'

const file = (bytes: number[] | string, name: string, pad = 0) => new File([typeof bytes === 'string' ? bytes : new Uint8Array([...bytes, ...new Array(pad).fill(0)])], name)

describe('buddy files in the browser', () => {
  it('reads a PNG, a PDF and an xlsx by their first bytes', async () => {
    expect((await readLocalFile(file([0x89, 0x50, 0x4e, 0x47, 1], 'a.png'))).mime).toBe('image/png')
    expect((await readLocalFile(file([0x25, 0x50, 0x44, 0x46, 1], 'a.pdf'))).mime).toBe('application/pdf')
    expect((await readLocalFile(file([0x50, 0x4b, 0x03, 0x04, 1], 'a.xlsx'))).name).toBe('a.xlsx')
  })
  it('refuses other types, a name that lies about the content and oversize files', async () => {
    await expect(readLocalFile(file('hi', 'a.txt'))).rejects.toThrow(/use a PDF/)
    await expect(readLocalFile(file('not a picture', 'a.png'))).rejects.toThrow(/does not match/)
    await expect(readLocalFile(file([0x89, 0x50, 0x4e, 0x47], 'big.png', MAX_FILE_BYTES))).rejects.toThrow(/up to 3 MB/)
  })
})
