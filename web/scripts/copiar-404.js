// scripts/copiar-404.js
// GitHub Pages no sabe que /lodepanky/admin es una pantalla de la pagina: al
// entrar directo (o recargar) busca ese archivo, no lo encuentra y muestra
// 404.html. Copiando index.html como 404.html, ese "error" carga el sitio
// igual y el sitio abre la pantalla que corresponde.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
fs.copyFileSync(path.join(dist, 'index.html'), path.join(dist, '404.html'))
// Sin este archivo, GitHub Pages ignora las carpetas que empiezan con "_".
fs.writeFileSync(path.join(dist, '.nojekyll'), '')
console.log('404.html y .nojekyll listos')
