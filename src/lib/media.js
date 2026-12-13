const MAX_BYTES = 6.5 * 1024 * 1024

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

export async function compressImage(file) {
  const raw = await fileToDataUrl(file)
  if (file.type === 'image/gif') return raw
  const img = await loadImage(raw)
  const max = 1280
  let { width, height } = img
  if (width > max || height > max) {
    const scale = Math.min(max / width, max / height)
    width = Math.round(width * scale)
    height = Math.round(height * scale)
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, width, height)
  let quality = 0.78
  let out = canvas.toDataURL('image/jpeg', quality)
  while (out.length > MAX_BYTES * 1.37 && quality > 0.4) {
    quality -= 0.08
    out = canvas.toDataURL('image/jpeg', quality)
  }
  return out
}

export async function encodeMedia(file) {
  if (file.size > MAX_BYTES && !file.type.startsWith('image/')) {
    throw new Error('File is too large (max ~6.5 MB). Try a shorter clip or smaller file.')
  }
  if (file.type.startsWith('image/')) {
    return { type: 'image', content: await compressImage(file), name: file.name }
  }
  const content = await fileToDataUrl(file)
  if (content.length > MAX_BYTES * 1.4) {
    throw new Error('File is too large to send over this server.')
  }
  if (file.type.startsWith('video/')) {
    return { type: 'video', content, name: file.name }
  }
  if (file.type.startsWith('audio/')) {
    return { type: 'audio', content, name: file.name }
  }
  throw new Error('Only images, audio, and video are supported.')
}

export function blobToFile(blob, name, type) {
  return new File([blob], name, { type: type || blob.type })
}
