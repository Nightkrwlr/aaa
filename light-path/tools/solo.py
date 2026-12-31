#!/usr/bin/env python3
"""Junta dist-libre en un único HTML para compartir el prototipo: python3 tools/solo.py salida.html"""
import base64, glob, os, re, sys
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist-libre', '')
b64 = lambda f: base64.b64encode(open(D + f, 'rb').read()).decode()
css = open(glob.glob(D + 'assets/*.css')[0]).read(); js = open(glob.glob(D + 'assets/index-*.js')[0]).read().replace('</script', '<\\/script')
css = re.sub(r'url\(["\']?\.?/?([^)"\']+\.woff2)["\']?\)', lambda m: 'url(data:font/woff2;base64,' + b64('assets/' + m[1].split('/')[-1]) + ')', css)
s = open(D + 'index.html').read()
s = re.sub(r'\s*<(meta property="og:[^>]*|meta name="twitter:[^>]*|link rel="(manifest|apple-touch-icon|modulepreload|stylesheet)"[^>]*)>|\s*<script type="module"[^>]*></script>', '', s)
s = re.sub(r'<title>.*?</title>', '<title>Light Path: prueba del giro libre</title>\n<meta name="claude:search" content="Prototipo jugable de un nivel de Light Path, un puzle 3D relajante de luz y espejos en un jardín japonés de noche. Se toca un espejo, aparece un aro luminoso y se gira con el dedo en cualquier ángulo; cada espejo se queda donde se suelta. Juego de reflejos y rayos láser.">', s)
s = s.replace('./icon.svg', 'data:image/svg+xml;base64,' + b64('icon.svg')).replace('</head>', '<style>' + css + '</style>\n</head>').replace('</body>', '<script type="module">' + js + '</script>\n</body>')
open(sys.argv[1], 'w').write(s); print(len(s), 'bytes; sin resolver:', re.findall(r'(?:src|href)="\./[^"]+"', s))
