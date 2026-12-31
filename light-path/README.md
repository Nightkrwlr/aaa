# Light Path

Juego de puzles de luz en 3D, relajante, para el navegador: gira y desliza espejos, cristales y prismas para llevar un rayo hasta el loto. Al llegar, el jardín despierta y amanece. Publicado en **https://fr1day.es/light-path/**.

- **15 jardines** en 3 mundos (arena, musgo, hielo), de un solo espejo a rutas con varios colores. Cada nivel tiene 3 semillas de luz opcionales.
- **Piezas**: espejos, divisores, prismas, filtros de color, portales, campanas, puertas y raíles.
- **Control**: tocar un espejo abre su aro; al girarlo con el dedo, el espejo y el rayo giran a la vez. El giro es libre: al soltar, el espejo se queda exactamente donde está y la luz sale en su ángulo real (`src/core/free.js`); nada se coloca solo. Las piezas con raíl se arrastran y también se quedan donde se sueltan. Basta con que el rayo toque cualquier parte del loto o del espejo. El movimiento se calcula por fotograma, no por evento táctil (`src/input.js`), para que sea suave en cualquier móvil.
- **Todo procedural**: modelos, texturas, sombreadores, música y efectos se generan por código. Cada pieza que toca la luz suena con una nota de la misma escala.
- Ratón, táctil y teclado; español e inglés; progreso guardado en el navegador; funciona sin conexión tras la primera visita.
- El botón de Android aparece como «Próximamente».

## Desarrollo
```bash
npm install
npm run dev                       # http://localhost:5180
npm test                          # los 15 niveles: ruta perfecta, puntería cómoda y sin atajos
npm run build                     # dist/
npx vite preview --port 5181      # sirve dist/ para las herramientas siguientes
node tools/play.mjs 1 15          # partida completa con ratón real (añade la URL y «t» para pantalla de móvil)
node tools/touch.mjs              # gestos táctiles: suavidad del aro, dedo apoyado, pellizco y cámara
node tools/free.mjs               # nada se mueve sin el dedo: soltar, frenar, llegar a otro espejo o al loto
node tools/hint.mjs               # resuelve los 15 niveles solo con la bombilla, siguiendo la marca con el dedo
node tools/forge.mjs prism2 40    # busca niveles nuevos; «prism2~12» varía el 12 y «rocas:12» solo recoloca sus rocas
node tools/audio-check.mjs        # niveles de la música y los efectos
node tools/icons.mjs              # regenera los iconos desde public/icon.svg
```

## Estructura
| Carpeta | Contenido |
|---|---|
| `src/input.js` | gestos con dedo y ratón |
| `src/core` | óptica en cualquier ángulo (color por bits), buscador de atajos y niveles |
| `src/gfx` | render: isla, piezas, haces, agua, cielo y posproceso |
| `src/audio` | música generativa y efectos (WebAudio) |
| `src/ui` | pantallas, textos y estilos |
| `tools` | búsqueda de niveles, capturas y comprobaciones |

## Publicar en Hostinger
Destino: carpeta `light-path` dentro de `public_html` de `fr1day.es`. No se toca ninguna otra carpeta.
1. `npm run build`.
2. Credenciales temporales y script de subida: igual que en [`../eclipse/docs/DEPLOY.md`](../eclipse/docs/DEPLOY.md). Nunca se guardan en el repositorio.
3. Sube `dist/` completo con `../eclipse/tools/hst-upload.sh`, con `OVERRIDE=true` si ya existe: primero `assets/`, al final `sw.js` e `index.html`.
4. Compara el `sha256` de los ficheros publicados con los locales y ejecuta `node tools/play.mjs 1 15 https://fr1day.es/light-path/`.
