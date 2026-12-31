import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { planOf } from '../config'
import { getState } from '../store'
import { level } from '../level'

/** Blender'da hazırlanan canlı şehir (blender/city_background.py). Kamera açıları, araç ve helikopter animasyonları GLB'den gelir;
 *  renk, nabız hızı, saat ve hava durumu canlı veriye bağlıdır. */
const SKY = { day: new THREE.Color('#8fd3c8'), dusk: new THREE.Color('#c98f7c'), night: new THREE.Color('#0a3a3b') }
const TINT = { day: new THREE.Color(1, 1, 1), dusk: new THREE.Color(.95, .74, .66), night: new THREE.Color(.34, .46, .56) }
/** Hastaneyi başlığın ve panellerin arkasından boş alana kaydıran görüntü ofseti (genişlik, yükseklik oranı). */
const SHIFT: Record<string, [number, number]> = { harita: [-.27, .3], ikiz: [-.16, .16], acil: [-.14, .1], tahmin: [-.22, .16], akis: [-.12, .1], simulasyon: [-.1, .12], veri: [-.2, .06], saatler: [-.2, .14], asistan: [-.24, .06], hastaneler: [-.2, .14] }
/** GLB'de kamerası olmayan sayfaların açıları (konum, bakış noktası). */
const EXTRA: Record<string, [number, number, number, number, number, number]> = { saatler: [-44, 24, 34, -2, 4, 0], asistan: [27, 9, 36, 1, 6, 0], hastaneler: [50, 34, -30, 0, 3, 0] }
export default function Backdrop({ page, onReady }: { page: string; onReady: (p: number) => void }) {
  const box = useRef<HTMLDivElement>(null), pg = useRef(page); pg.current = page
  useEffect(() => {
    const el = box.current!, still = matchMedia('(prefers-reduced-motion: reduce)').matches, small = innerWidth < 760
    let r: THREE.WebGLRenderer
    try { r = new THREE.WebGLRenderer({ antialias: !small, powerPreference: 'high-performance' }) } catch { onReady(1); return }
    r.setPixelRatio(Math.min(devicePixelRatio, small ? 1.25 : 1.5)); el.appendChild(r.domElement)
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 1, .5, 260), sky = SKY.day.clone(); sc.background = sky; sc.fog = new THREE.Fog(sky, 60, 170)
    const hemi = new THREE.HemisphereLight('#e8fffa', '#2c7f77', 2.1), sun = new THREE.DirectionalLight('#fff1d8', 2.4); sun.position.set(-30, 50, 24); sc.add(hemi, sun)
    const clouds: { o: THREE.Object3D; m: THREE.Material }[] = [], baked: { m: THREE.MeshBasicMaterial; g: number }[] = [], tint = new THREE.Color(1, 1, 1), beacons: THREE.Mesh[] = []
    let mixer: THREE.AnimationMixer | null = null, pulse: THREE.ShaderMaterial | null = null, ring: THREE.MeshBasicMaterial | null = null, raf = 0, dead = false
    const pose: Record<string, { p: THREE.Vector3; t: THREE.Vector3 }> = Object.fromEntries(Object.entries(EXTRA).map(([k, v]) => [k, { p: new THREE.Vector3(v[0], v[1], v[2]), t: new THREE.Vector3(v[3], v[4], v[5]) }])), P = new THREE.Vector3(46, 27, 52), T = new THREE.Vector3(9, 3, -2)
    // Seçili hastanenin binası: ilk seçildiğinde yüklenir, eskisi yere iner, yenisi yükselir.
    const blds: Record<string, THREE.Object3D | 'yok'> = {}; let shown = 'ana', rise = 1, heli: THREE.Object3D | null = null
    function building(dt: number) {
      const want = planOf(getState().hosp).building ?? 'ana'; if (!blds.ana) return
      if (!blds[want]) { blds[want] = 'yok'; new GLTFLoader().load(want, g => { if (dead) return; g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { const map = (m.material as THREE.MeshStandardMaterial).map!; map.anisotropy = 8; const b = new THREE.MeshBasicMaterial({ map }); m.material = b; baked.push({ m: b, g: 1.5 }) } }); g.scene.visible = false; sc.add(g.scene); blds[want] = g.scene; if (still) frame(0) }, undefined, () => {}) }
      const go = blds[want] !== 'yok' ? want : shown, cur = blds[shown] as THREE.Object3D
      if (go !== shown) { rise -= still ? 1 : dt * 2.2; if (rise <= .02) { cur.visible = false; shown = go; rise = still ? 1 : .02 } } else rise = Math.min(1, rise + dt * 1.3)
      const o = blds[shown] as THREE.Object3D; o.visible = true; o.scale.y = Math.max(.02, 1 - (1 - rise) ** 3); if (heli) heli.visible = !shown.includes('ilce')
    }
    // yağış
    const N = small ? 500 : 1100, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - .5) * 90; pos[i * 3 + 1] = Math.random() * 45; pos[i * 3 + 2] = (Math.random() - .5) * 90 }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const dot = document.createElement('canvas'); dot.width = dot.height = 32; const dc = dot.getContext('2d')!; dc.fillStyle = '#fff'; dc.arc(16, 16, 15, 0, 7); dc.fill()
    const rm = new THREE.PointsMaterial({ color: '#ffffff', map: new THREE.CanvasTexture(dot), size: 4, sizeAttenuation: false, transparent: true, opacity: .75, depthWrite: false }), rain = new THREE.Points(rg, rm); rain.visible = false; rain.frustumCulled = false; sc.add(rain)
    new GLTFLoader().load('models/city.glb', g => {
      if (dead) return
      g.scene.updateMatrixWorld(true)
      g.scene.traverse(o => {
        if (o.name.startsWith('Kamera_')) { const k = o.name.slice(7); (pose[k] ??= { p: new THREE.Vector3(), t: new THREE.Vector3() }).p.setFromMatrixPosition(o.matrixWorld) }
        if (o.name.startsWith('Hedef_')) { const k = o.name.slice(6); (pose[k] ??= { p: new THREE.Vector3(), t: new THREE.Vector3() }).t.setFromMatrixPosition(o.matrixWorld) }
        if (o.name === 'Helikopter') heli = o
        const m = o as THREE.Mesh; if (!m.isMesh) return
        if (o.name === 'Hastane') blds.ana = o
        if (o.name === 'Sehir' || o.name === 'Hastane') { const map = (m.material as THREE.MeshStandardMaterial).map!; map.anisotropy = 8; const b = new THREE.MeshBasicMaterial({ map }); m.material = b; baked.push({ m: b, g: o.name === 'Hastane' ? 1.5 : 1.22 }) }
        else if (o.name.startsWith('Bulut')) { const c = (m.material as THREE.Material).clone(); c.transparent = true; m.material = c; clouds.push({ o, m: c }) }
        else if (o.name === 'Durum') m.material = ring = new THREE.MeshBasicMaterial({ color: '#fff' })
        else if (o.name === 'Nabiz') m.material = pulse = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color('#fff') } },
          vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader: 'varying vec2 u;uniform float t;uniform vec3 c;void main(){float k=fract(u.x*4.-t);float a=pow(k,5.);gl_FragColor=vec4(mix(c,vec3(1.),smoothstep(.93,1.,k)),.16+a*.84);}' })
        else if (o.name.startsWith('Tepe')) beacons.push(m)
      })
      sc.add(g.scene); mixer = new THREE.AnimationMixer(g.scene); g.animations.forEach(a => mixer!.clipAction(a).play()); mixer.setTime(3)
      const s = pose[pg.current] ?? pose.harita; P.copy(s.p); T.copy(s.t); onReady(1); if (still) frame(0)
    }, e => onReady(Math.min(.98, e.loaded / (e.total > e.loaded ? e.total : 6.4e6))), () => onReady(1))
    const size = () => { const w = el.clientWidth, h = el.clientHeight; r.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 66 : 48; cam.updateProjectionMatrix(); if (still) frame(0) }
    const mouse = { x: 0, y: 0 }, mv = (e: PointerEvent) => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5 }
    addEventListener('pointermove', mv, { passive: true })
    const ck = new THREE.Clock(), off = new THREE.Vector3(), look = new THREE.Vector3(), want = new THREE.Color(); let acc = 0, mx = 0, my = 0, sx = 0, sy = 0
    function frame(dt: number) {
      const s = getState(), h = s.snap?.hospitals[s.hosp], hr = s.snap ? new Date(s.snap.t).getHours() + new Date(s.snap.t).getMinutes() / 60 : 12, v = h?.occ ?? .5
      const g = pose[pg.current] ?? pose.harita, k = still ? 1 : 1 - Math.exp(-dt * 1.7); if (g) { P.lerp(g.p, k); T.lerp(g.t, k) }
      const sh = SHIFT[pg.current] ?? [0, 0], W = el.clientWidth, H = el.clientHeight; sx += ((W < 1080 ? 0 : sh[0]) - sx) * k; sy += ((W < 1080 ? .12 : sh[1]) - (shown.includes('sehir') ? .075 : 0) - sy) * k; cam.setViewOffset(W, H, sx * W, sy * H, W, H)
      mx += (mouse.x - mx) * Math.min(1, dt * 2); my += (mouse.y - my) * Math.min(1, dt * 2)
      const a = performance.now() / 1000, y = Math.min(1, scrollY / 1400); off.set(P.x - T.x, 0, P.z - T.z).normalize()
      cam.position.set(P.x - off.z * (mx * 5 + (still ? 0 : Math.sin(a * .11) * 2.4)), P.y - my * 2.5 + y * 9, P.z + off.x * (mx * 5 + (still ? 0 : Math.sin(a * .11) * 2.4))); look.copy(T); look.y -= y * 3; cam.lookAt(look)
      const ph = hr >= 7.5 && hr < 16 ? 'day' : (hr >= 16 && hr < 18) || (hr >= 6 && hr < 7.5) ? 'dusk' : 'night', kk = still ? 1 : Math.min(1, dt * .8)
      sky.lerp(SKY[ph], kk); (sc.fog as THREE.Fog).color.copy(sky); tint.lerp(TINT[ph], kk); baked.forEach(b => b.m.color.copy(tint).multiplyScalar(b.g)); clouds.forEach(c => { c.m.opacity = Math.max(0, Math.min(.95, (c.o.position.distanceTo(cam.position) - 34) / 14)); c.o.visible = c.m.opacity > 0 }); hemi.intensity += ((ph === 'night' ? .8 : 2.1) - hemi.intensity) * kk; sun.intensity += ((ph === 'night' ? .25 : ph === 'dusk' ? 1.4 : 2.4) - sun.intensity) * kk
      building(dt); want.set(level(v).color); ring?.color.lerp(want, kk * 2 > 1 ? 1 : kk * 2)
      if (pulse) { pulse.uniforms.t.value = (pulse.uniforms.t.value + dt * (.16 + v * .34)) % 1000; pulse.uniforms.c.value.set('#ffffff') }
      beacons.forEach((b, i) => (b.visible = still || Math.sin(a * 14 + i * 2) > -.1))
      mixer?.update(dt * (.7 + v * .5))
      const w = s.snap?.weather; rain.visible = !!w?.rain
      if (w?.rain) { const snow = w.temp <= 2, sp = (snow ? 3.4 : 30) * dt; rm.size = (snow ? 4 : 2) * r.getPixelRatio(); rain.position.set(cam.position.x, 0, cam.position.z); for (let i = 0; i < N; i++) { let q = pos[i * 3 + 1] - sp * (.7 + (i % 7) / 10); if (q < 0) q += 45; pos[i * 3 + 1] = q; if (snow) pos[i * 3] += Math.sin(a + i) * dt * .5 } rg.attributes.position.needsUpdate = true }
      r.render(sc, cam)
    }
    const loop = () => { raf = requestAnimationFrame(loop); if (document.hidden) { ck.getDelta(); return } acc += Math.min(.1, ck.getDelta()); const lim = document.querySelector('.twin canvas') ? 1 / 24 : 1 / 60; if (acc >= lim - .002) { frame(acc); acc = 0 } }
    const ro = new ResizeObserver(size); ro.observe(el); size(); if (!still) loop()
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('pointermove', mv); r.dispose(); r.domElement.remove() }
  }, [])
  return <div className="backdrop" ref={box} aria-hidden />
}
