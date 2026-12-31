# Light Path

Juego de puzles de luz en 3D, relajante, para el navegador: gira y desliza espejos, cristales y prismas para llevar un rayo hasta el loto. Al llegar, el jardín despierta y amanece. Publicado en **https://fr1day.es/light-path/**.

- **15 jardines** en 3 mundos (arena, musgo, hielo), de un solo espejo a rutas con varios colores. Cada nivel tiene 3 semillas de luz opcionales.
- **Piezas**: espejos, divisores, prismas, filtros de color, portales, campanas, puertas y raíles.
- **Control**: tocar un espejo abre su aro; al girarlo con el dedo, el espejo y el rayo giran a la vez y encajan en 8 posiciones. Las piezas con raíl se arrastran. El movimiento se calcula por fotograma, no por evento táctil (`src/input.js`), para que sea suave en cualquier móvil.
- **Todo procedural**: modelos, texturas, sombreadores, música y efectos se generan por código. Cada pieza que toca la luz suena con una nota de la misma escala.
- Ratón, táctil y teclado; español e inglés; progreso guardado en el navegador; funciona sin conexión tras la primera visita.
- El botón de Android aparece como «Próximamente».

## Desarrollo
```bash
npm install
npm run dev                       # http://localhost:5180
npm test                          # los 15 niveles tienen solución, y la guardada recoge las 3 semillas
npm run build                     # dist/
npx vite preview --port 5181      # sirve dist/ para las herramientas siguientes
node tools/play.mjs 1 15          # partida completa con ratón real (añade la URL y «t» para pantalla de móvil)
node tools/touch.mjs              # gestos táctiles: precisión y suavidad del aro, raíl, dedo apoyado y pellizco
node tools/audio-check.mjs        # niveles de la música y los efectos
node tools/icons.mjs              # regenera los iconos desde public/icon.svg
```

## Estructura
| Carpeta | Contenido |
|---|---|
| `src/input.js` | gestos con dedo y ratón |
| `src/core` | óptica (8 direcciones, color por bits), resolución automática y niveles |
| `src/gfx` | render: isla, piezas, haces, agua, cielo y posproceso |
| `src/audio` | música generativa y efectos (WebAudio) |
| `src/ui` | pantallas, textos y estilos |
| `tools` | búsqueda de niveles, capturas y comprobaciones |

## Prototipo de giro libre (sin publicar en la web)
En estudio, solo en el nivel 4: cada espejo se queda en el ángulo exacto en que se suelta y la luz sale en su ángulo real (`src/core/free.js`). El juego normal no cambia.
```bash
npm run build:libre                                 # dist-libre/
npx vite preview --outDir dist-libre --port 5183
node tools/free.mjs                                 # el espejo no se mueve solo, ángulo exacto, raíl, pulso
python3 tools/solo.py salida.html                   # un único HTML para compartirlo
```

## Publicar en Hostinger
Destino: carpeta `light-path` dentro de `public_html` de `fr1day.es`. No se toca ninguna otra carpeta.
1. `npm run build`.
2. Credenciales temporales y script de subida: igual que en [`../eclipse/docs/DEPLOY.md`](../eclipse/docs/DEPLOY.md). Nunca se guardan en el repositorio.
3. Sube `dist/` completo con `../eclipse/tools/hst-upload.sh`, con `OVERRIDE=true` si ya existe: primero `assets/`, al final `sw.js` e `index.html`.
4. Compara el `sha256` de los ficheros publicados con los locales y ejecuta `node tools/play.mjs 1 15 https://fr1day.es/light-path/`.
