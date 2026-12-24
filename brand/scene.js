// A photo that has stepped back, and a thick sheet of glass rising in front of it. Drawn with three.js.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

function rounded(w, h, r) {
  const shape = new THREE.Shape();
  const [x, y] = [-w / 2, -h / 2];
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  shape.lineTo(x + w, y + h - r);
  shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  shape.lineTo(x + r, y + h);
  shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(x, y + r);
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return shape;
}
/** A slab with soft edges, lying around z = 0. */
function slab(w, h, r, depth, bevel) {
  const geometry = new THREE.ExtrudeGeometry(rounded(w - bevel * 2, h - bevel * 2, r - bevel), {
    depth: depth - bevel * 2,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 14,
    curveSegments: 40,
  });
  geometry.translate(0, 0, -depth / 2 + bevel);
  return geometry;
}
const load = async (url) => {
  const map = await new THREE.TextureLoader().loadAsync(url);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
};

export async function draw({ width, height, photo, turn, view, look, fov, cards, passes = 32 }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.transmissionResolutionScale = 1;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.55;

  for (const card of cards) {
    const { w, h, r = 0.34, x = 0, y = 0, z = 0, rise, bite = [0, 0, 1, 1] } = card;
    const group = new THREE.Group();
    const map = await load(card.photo ?? photo);
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    // The picture on the front, cut to the card.
    const face = new THREE.ShapeGeometry(rounded(w, h, r), 40);
    const { position, uv } = face.attributes;
    for (let i = 0; i < position.count; i++)
      uv.setXY(i, bite[0] + (position.getX(i) / w + 0.5) * bite[2], bite[1] + (position.getY(i) / h + 0.5) * bite[3]);
    const print = new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map, roughness: 0.6, envMapIntensity: 0.3 }));
    print.position.z = 0.051;
    print.receiveShadow = true;
    const back = new THREE.Mesh(
      slab(w, h, r, 0.1, 0.03),
      new THREE.MeshStandardMaterial({ color: '#dfe9f5', roughness: 0.6 }),
    );
    back.castShadow = true;
    group.add(back, print);

    // The sheet: it covers the lower part and is a little wider than the page behind it.
    const glass = new THREE.Mesh(
      slab(w * 1.1, h * rise, r * 1.12, 0.28, 0.11),
      new THREE.MeshPhysicalMaterial({
        color: '#f3f8ff',
        transmission: 1,
        roughness: 0.2,
        thickness: 0.55,
        ior: 1.42,
        dispersion: 1.5,
        attenuationColor: '#cfe2ff',
        attenuationDistance: 3.2,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        specularIntensity: 1,
        envMapIntensity: 1.5,
      }),
    );
    glass.position.set(0, -h / 2 + (h * rise) / 2 - h * 0.1, 0.42);
    glass.castShadow = false;
    const grabber = new THREE.Mesh(
      slab(w * 0.24, 0.078, 0.039, 0.05, 0.015),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.35,
        emissive: '#ffffff',
        emissiveIntensity: 0.25,
      }),
    );
    grabber.position.set(0, glass.position.y + (h * rise) / 2 - 0.2, 0.57);
    group.add(glass, grabber);
    // Its shadow on the page. Glass itself would throw a black one.
    const dark = document.createElement('canvas');
    dark.width = dark.height = 256;
    const pen = dark.getContext('2d');
    const fade = pen.createLinearGradient(0, 0, 0, 256);
    fade.addColorStop(0, 'rgba(6,20,46,0)');
    fade.addColorStop(1, 'rgba(6,20,46,.5)');
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 256, 256);
    const shade = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 0.7),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dark), transparent: true, depthWrite: false }),
    );
    shade.position.set(0, glass.position.y + (h * rise) / 2 + 0.24, 0.056);
    group.add(shade);
    group.position.set(x, y, z);
    group.rotation.set(...(card.turn ?? turn));
    scene.add(group);
  }

  // The sky is part of the scene, so the glass bends it too.
  const paint = document.createElement('canvas');
  Object.assign(paint, { width: 1024, height: Math.round((1024 * height) / width) });
  const brush = paint.getContext('2d');
  const glow = brush.createRadialGradient(
    paint.width * 0.24,
    0,
    0,
    paint.width * 0.24,
    0,
    Math.hypot(paint.width, paint.height),
  );
  for (const [at, color] of [
    [0, '#79b8f8'],
    [0.36, '#2d73da'],
    [0.75, '#0e3885'],
    [1, '#08225a'],
  ])
    glow.addColorStop(at, color);
  brush.fillStyle = glow;
  brush.fillRect(0, 0, paint.width, paint.height);
  const heaven = new THREE.CanvasTexture(paint);
  heaven.colorSpace = THREE.SRGBColorSpace;
  const depth = view[2] + 1.6;
  const tall = 2 * depth * Math.tan((fov * Math.PI) / 360) * 1.06;
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry((tall * width) / height, tall),
    new THREE.MeshBasicMaterial({ map: heaven, toneMapped: false }),
  );
  sky.position.set(view[0], view[1], -1.6);
  scene.add(sky);

  const lamp = new THREE.DirectionalLight('#fff6e8', 1.35);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  Object.assign(lamp.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.1, far: 30 });
  scene.add(lamp);
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.ShadowMaterial({ color: '#03102a', opacity: 0.42 }),
  );
  wall.position.z = -1.1;
  wall.receiveShadow = true;
  scene.add(wall);
  const rim = new THREE.DirectionalLight('#bcd8ff', 1.1);
  rim.position.set(4, 5, 3);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 60);
  camera.position.set(...view);
  camera.lookAt(...look);
  const sum = new Float32Array(width * height * 4);
  const bytes = new Uint8Array(width * height * 4);
  const gl = renderer.getContext();
  for (let i = 0; i < passes; i++) {
    const angle = i * 2.39996;
    const far = Math.sqrt((i + 0.5) / passes) * 1.6;
    lamp.position.set(-3 + Math.cos(angle) * far, 6 + Math.sin(angle) * far, 7);
    camera.setViewOffset(width, height, ((i * 0.7549) % 1) - 0.5, ((i * 0.5698) % 1) - 0.5, width, height);
    renderer.render(scene, camera);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    for (let p = 0; p < sum.length; p++) sum[p] += bytes[p];
  }
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d');
  const out = pen.createImageData(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const from = ((height - 1 - y) * width + x) * 4;
      const to = (y * width + x) * 4;
      const alpha = sum[from + 3] / passes;
      for (let c = 0; c < 3; c++)
        out.data[to + c] = alpha ? Math.min(255, (sum[from + c] / passes) * (255 / alpha)) : 0;
      out.data[to + 3] = alpha;
    }
  pen.putImageData(out, 0, 0);
  return canvas;
}
window.draw = draw;
