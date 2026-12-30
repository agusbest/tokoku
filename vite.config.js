import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/*
 * Upload gambar saat development (`npm run dev`):
 * gambar dari form Barang / Biaya disimpan ke folder public/uploads/<folder>
 * lalu dipanggil lewat path /uploads/... (ikut ter-deploy bila di-commit).
 * Di Vercel (tanpa server) aplikasi otomatis menyimpan gambar di browser.
 */
function localUploadPlugin() {
  return {
    name: 'tokoku-local-upload',
    configureServer(server) {
      server.middlewares.use('/__upload', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          return res.end()
        }

        let body = ''
        req.on('data', (chunk) => {
          body += chunk
          if (body.length > 12 * 1024 * 1024) req.destroy()
        })
        req.on('end', () => {
          try {
            const { folder = 'produk', name = 'gambar', dataUrl = '' } = JSON.parse(body)
            const match = /^data:image\/(png|jpe?g|webp);base64,(.+)$/.exec(dataUrl)
            if (!match) throw new Error('Format gambar tidak didukung')

            const safeFolder = String(folder).replace(/[^a-z0-9-]/gi, '') || 'produk'
            const base = String(name)
              .replace(/\.[^.]+$/, '')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '')
              .slice(0, 40) || 'gambar'
            const ext = match[1] === 'jpeg' ? 'jpg' : match[1]
            const fileName = `${base}-${Date.now().toString(36)}.${ext}`
            const dir = path.resolve(process.cwd(), 'public', 'uploads', safeFolder)

            fs.mkdirSync(dir, { recursive: true })
            fs.writeFileSync(path.join(dir, fileName), Buffer.from(match[2], 'base64'))

            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ path: `/uploads/${safeFolder}/${fileName}` }))
          } catch (err) {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ message: err.message }))
          }
        })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), localUploadPlugin()],
})
