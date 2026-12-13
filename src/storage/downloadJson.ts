export function downloadJson(text: string): void {
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `leitner-${new Date().toISOString().slice(0, 10)}.json`
  try {
    document.body.append(link)
    link.click()
  } finally {
    link.remove()
    // Let the browser consume the download before releasing the object URL.
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
