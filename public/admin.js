// Subida de ficheros del panel admin: el fichero va como cuerpo de un PUT y el Worker
// lo pasa en streaming a Workers KV (sin parsear multipart, para no gastar CPU).
for (const form of document.querySelectorAll('form[data-upload]')) {
  form.addEventListener('submit', async (e) => {
    const input = form.querySelector('input[type=file]')
    const file = input && input.files[0]
    if (!file) return // sin fichero: envío normal del formulario (solo metadatos)
    e.preventDefault()
    const params = new URLSearchParams()
    for (const [k, v] of new FormData(form)) if (typeof v === 'string') params.set(k, v)
    params.set('filename', file.name)
    const btn = form.querySelector('button')
    const msg = form.querySelector('.upload-msg')
    const label = btn.textContent
    btn.disabled = true
    btn.textContent = form.dataset.busy || '…'
    try {
      const r = await fetch(form.dataset.upload + '?' + params, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
      })
      if (!r.ok) throw new Error(await r.text())
      location.reload()
    } catch (err) {
      btn.disabled = false
      btn.textContent = label
      if (msg) { msg.textContent = String(err.message || err); msg.classList.remove('hidden') }
    }
  })
}
