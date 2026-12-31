/** Paletas y ambiente de cada mundo: `night` es el jardín dormido; `dawn`, cuando la luz llega a su destino. */
import * as THREE from 'three';
const c = (h) => new THREE.Color(h);
export const WORLDS = [
  { // Jardín de arena
    ground: 0, tree: 'sakura', rock: 'moss',
    C: ['#dccbb0', '#3f5a2c', '#7d9447', '#8a8078'],
    leaf: ['#ff9db4', '#ffd0d8', '#e8688c'], blade: ['#4d6b2f', '#9bb052'], bloom: ['#fff3f0', '#ffc2cf', '#ffe08a'],
    water: ['#0d2a3d', '#2f8a8c'],
    night: { top: '#121738', mid: '#463a6e', hor: '#c9747a', ground: '#1b1c33', sun: '#ff9a62', sunI: 1.7, sunDir: [-0.55, 0.045, -0.82], key: '#ffb794', keyI: 1.75, keyDir: [-0.62, 0.72, -0.38], hemi: '#a49ae6', hemiG: '#5a4052', hemiI: 1.45, env: 0.95, fog: '#6f5078', den: 0.012, stars: 0.8, aurora: 0, cloud: 0.55, cloudCol: '#e08c92', disc: 0.0009 },
    dawn: { top: '#3f97f0', mid: '#ffd6cf', hor: '#ffc98c', ground: '#7a86a0', sun: '#ffcf86', sunI: 2.6, sunDir: [-0.55, 0.062, -0.82], key: '#ffe0b0', keyI: 3.4, keyDir: [-0.6, 0.66, -0.45], hemi: '#cfe4ff', hemiG: '#b08a68', hemiI: 1.15, env: 0.85, fog: '#ffcfae', den: 0.0075, stars: 0, aurora: 0, cloud: 0.7, cloudCol: '#ffe6cc', disc: 0.0012 },
  },
  { // Estanque de luna
    ground: 1, tree: 'bamboo', rock: 'lantern',
    C: ['#8c9a9c', '#2a5a3e', '#5f9a58', '#66757a'],
    leaf: ['#6fae5c', '#a8d077', '#3f8a55'], blade: ['#1f5a42', '#6fb56c'], bloom: ['#f2fbff', '#b8e6ff', '#fff1a8'],
    water: ['#063040', '#2aa79c'],
    night: { top: '#050d22', mid: '#0f3550', hor: '#3a8288', ground: '#06161f', sun: '#cfeaff', sunI: 1.5, sunDir: [0.42, 0.1, -0.86], key: '#b9dcff', keyI: 2.9, keyDir: [0.5, 0.8, -0.34], hemi: '#7fc0e2', hemiG: '#24504a', hemiI: 1.9, env: 1.15, fog: '#1d5560', den: 0.013, stars: 1.2, aurora: 0, cloud: 0.35, cloudCol: '#6fb0bd', disc: 0.0022 },
    dawn: { top: '#2c94dc', mid: '#c2ecf2', hor: '#ffe6ae', ground: '#4f7f78', sun: '#fff0b8', sunI: 2.2, sunDir: [0.42, 0.062, -0.86], key: '#fff3cf', keyI: 3.2, keyDir: [0.5, 0.74, -0.42], hemi: '#c4f2ff', hemiG: '#6d8a5a', hemiI: 1.15, env: 0.85, fog: '#d2f0ee', den: 0.0065, stars: 0, aurora: 0, cloud: 0.6, cloudCol: '#fffbe8', disc: 0.0012 },
  },
  { // Santuario de la aurora
    ground: 2, tree: 'pine', rock: 'ice',
    C: ['#2c4672', '#9db4d8', '#e4ecfb', '#5d6489'],
    leaf: ['#4a6f86', '#d6e6f5', '#2c4d68'], blade: ['#c4d6f2', '#f4f8ff'], bloom: ['#f6f0ff', '#c9b0ff', '#a8f5e0'],
    water: ['#0a1236', '#3a5cb0'],
    night: { top: '#07061e', mid: '#1f1a55', hor: '#6448a0', ground: '#0d0c28', sun: '#c9a8ff', sunI: 1.0, sunDir: [-0.3, 0.07, -0.93], key: '#c4c6ff', keyI: 2.2, keyDir: [-0.45, 0.82, -0.34], hemi: '#7f78e0', hemiG: '#443a78', hemiI: 1.35, env: 1.0, fog: '#3b3078', den: 0.012, stars: 1.6, aurora: 1.0, cloud: 0.15, cloudCol: '#7a62c0', disc: 0.0006 },
    dawn: { top: '#4f6fe0', mid: '#f0b6dc', hor: '#ffd2b6', ground: '#8a86b8', sun: '#ffd6c0', sunI: 2.2, sunDir: [-0.3, 0.06, -0.93], key: '#ffe2d6', keyI: 2.9, keyDir: [-0.5, 0.7, -0.45], hemi: '#d6d4ff', hemiG: '#a890b8', hemiI: 1.1, env: 0.85, fog: '#f8cfe0', den: 0.0075, stars: 0.15, aurora: 0.35, cloud: 0.5, cloudCol: '#fff0f4', disc: 0.0012 },
  },
];
for (const w of WORLDS) {
  w.Cc = w.C.map(c);
  for (const k of ['night', 'dawn']) { const p = w[k]; for (const f of ['top', 'mid', 'hor', 'ground', 'sun', 'key', 'hemi', 'hemiG', 'fog', 'cloudCol']) p[f] = c(p[f]); if (k === 'dawn') for (const f of ['top', 'mid', 'hor', 'fog', 'cloudCol']) p[f].multiplyScalar(1.55); p.sunDir = new THREE.Vector3(...p.sunDir).normalize(); p.keyDir = new THREE.Vector3(...p.keyDir).normalize(); }
}
/** colores de la luz (lineales, para emisión) por máscara: 1 coral · 2 jade · 4 azul */
export const LIGHT = { 1: [1.0, 0.16, 0.13], 2: [0.12, 0.95, 0.38], 3: [1.0, 0.66, 0.1], 4: [0.12, 0.42, 1.0], 5: [0.95, 0.2, 0.85], 6: [0.1, 0.85, 0.95], 7: [1.0, 0.83, 0.52] };
export const lightColor = (m) => new THREE.Color(...LIGHT[m]);
