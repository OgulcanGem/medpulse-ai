import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CFG, DEPTS, dname, type Plan } from '../config'
import { getState, setDept } from '../store'
import { level, pct } from '../level'

/** Blender kat modelleri (blender/hospital_twin.py) + canlı insan akışı.
 *  Odalardaki figürler ölçülen sayılardır; koridordakiler hareket kayıtlarından tahmin edilir ve saydam çizilir. */
const MAX = 900, WALK = 90
const SHORT: Record<string, string> = { goz: 'Göz', servis: 'Yatan servis', cocuk: 'Çocuk', kayit: 'Kayıt', acil: 'Acil' }
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s) }
/** Bir kat planındaki oturma ve yatak noktaları. */
function layout(plan: Plan) {
  const R = plan.rooms, keys = Object.keys(DEPTS).filter(k => R[k]), seats: Record<string, [number, number][]> = {}, beds: Record<string, [number, number][]> = {}
  for (const [ki, k] of keys.entries()) {
    const [x0, y0, x1, y1] = R[k].room, up = y0 > 0, c0 = up ? y0 : y1, s = up ? 1 : -1, w = x1 - x0, far = c0 + s * 6, door = (x0 + x1) / 2, S: [number, number][] = [], B: [number, number][] = []
    if (k !== 'servis' && k !== 'ybu' && k !== 'ameliyathane') for (const o of [.95, 1.75]) for (let i = 0; i < Math.floor((w - 1.6) / .46); i++) { const x = x0 + .8 + i * .46; if (Math.abs(x - door) >= .75 && i % 7 !== 6) S.push([x, c0 + s * o]) }
    S.sort((a, b) => hash(a[0], ki) - hash(b[0], ki)); for (let i = 0; i < 70; i++) S.push([x0 + .5 + hash(i, ki) * (w - 1), c0 + s * (.4 + hash(i, ki + 9) * 2.5)])
    if (k === 'servis') { const m = Math.floor((w - 1) / 1.35); for (let i = 0; i < m; i++) { const x = x0 + .95 + i * (w - 1.9) / (m - 1); B.push([x, far - s]); if (Math.abs(x - door) > 1) B.push([x, c0 + s * 1.2]) } }
    else for (let i = 0; i < 60; i++) B.push([x0 + .7 + hash(i, ki + 3) * (w - 1.4), c0 + s * (3.5 + hash(i, ki + 5) * 1.9)])
    seats[k] = S; beds[k] = B
  }
  const doorOf = (k: string): [number, number, number] => k === 'giris' || !R[k] ? [plan.entry[0], plan.entry[1], 0] : [(R[k].room[0] + R[k].room[2]) / 2, R[k].room[1] > 0 ? 1.6 : -1.6, R[k].floor]
  return { R, keys, seats, beds, doorOf }
}
interface Walker { from: string; to: string; p: number; v: number; lane: number }

export default function Twin({ plan, floor, flat }: { plan: Plan; floor: number | null; flat: boolean }) {
  const box = useRef<HTMLDivElement>(null), lab = useRef<HTMLDivElement>(null), view = useRef({ floor, flat }), [prog, setProg] = useState(0)
  view.current = { floor, flat }
  useEffect(() => {
    const el = box.current!, still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const { R, keys, seats, beds, doorOf } = layout(plan), F = plan.floors.map((_, i) => i), rows = Math.ceil(F.length / plan.cols), gap = plan.cols > 1 ? 17.5 : 16, [hx, hy] = plan.hub, zero = () => F.map(() => 0)
    let r: THREE.WebGLRenderer
    try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true }) } catch { setProg(-1); return }
    r.setPixelRatio(Math.min(devicePixelRatio, 1.75)); el.prepend(r.domElement)
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, .5, 320); sc.add(new THREE.HemisphereLight('#ffffff', '#9cc9c0', 2.4)); const sun = new THREE.DirectionalLight('#fff', 1.8); sun.position.set(-10, 20, 12); sc.add(sun)
    const oc = new OrbitControls(cam, r.domElement); oc.enableDamping = true; oc.maxPolarAngle = 1.35; oc.minDistance = 9; oc.maxDistance = 130; oc.enablePan = true; oc.zoomSpeed = .6; r.domElement.style.touchAction = 'pan-y'
    oc.enableZoom = false; const wheel = (e: WheelEvent) => { oc.enableZoom = e.ctrlKey || e.metaKey || document.fullscreenElement !== null }; el.addEventListener('wheel', wheel, { capture: true, passive: true })
    const floors = F.map(() => new THREE.Group()); floors.forEach(g => sc.add(g))
    const tiles: Record<string, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>> = {}
    for (const k of keys) { const [x0, y0, x1, y1] = R[k].room, m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - .16, y1 - y0 - .16), new THREE.MeshBasicMaterial({ transparent: true, opacity: .5, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, .03, -(y0 + y1) / 2); m.userData.k = k; tiles[k] = m; floors[R[k].floor].add(m) }
    const halls = floors.map(g => { const m = new THREE.Mesh(new THREE.PlaneGeometry(plan.half * 2 - .2, 1.8), new THREE.MeshBasicMaterial({ transparent: true, opacity: .35, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .035; g.add(m); return m })
    const body = mergeGeometries([new THREE.CapsuleGeometry(.105, .26, 3, 8).translate(0, .28, 0), new THREE.SphereGeometry(.095, 10, 8).translate(0, .62, 0)])!
    const mk = (n: number, mat: THREE.Material) => { const m = new THREE.InstancedMesh(body, mat, n); m.frustumCulled = false; m.count = 0; return m }
    const ppl = floors.map(g => { const m = mk(MAX / 3, new THREE.MeshStandardMaterial({ roughness: .7 })); g.add(m); return m })
    const wlk = floors.map(g => { const m = mk(WALK, new THREE.MeshStandardMaterial({ color: '#3346d6', transparent: true, opacity: .42, roughness: .6 })); g.add(m); return m })
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), lie = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), cW = new THREE.Color('#3346d6'), cS = new THREE.Color('#ffffff'), up = new THREE.Vector3(0, 1, 0)
    const walkers: Walker[] = [], labels: Record<string, HTMLButtonElement> = {}, widths: Record<string, number> = {}
    for (const k of keys) { const b = document.createElement('button'); b.type = 'button'; b.className = 'tag'; b.onclick = () => setDept(k); lab.current!.append(b); labels[k] = b }
    let raf = 0, dead = false, snapRef: unknown = null, seen = '', tPrev = 0, ready = false
    const goal = { p: new THREE.Vector3(0, 40, 52), t: new THREE.Vector3(0, 0, -8) }, show = F.map(() => 1); let fly = 1
    new GLTFLoader().load(plan.glb, g => { if (dead) return; g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { const map = (m.material as THREE.MeshStandardMaterial).map!; map.anisotropy = 8; m.material = new THREE.MeshBasicMaterial({ map }) } }); for (const f of F) { const o = g.scene.getObjectByName('Kat_' + f); if (o) floors[f].add(o) } ready = true; setProg(1) }, e => setProg(Math.min(.98, e.loaded / Math.max(e.total, e.loaded, 4e6))), () => setProg(-1))
    function update() {
      for (const k in widths) widths[k] = 0
      const s = getState(), h = s.snap?.hospitals[s.hosp]; if (!h) return
      const n = zero(), tr = zero()
      for (const k of keys) {
        const d = h.depts[k], f = R[k].floor, t = tiles[k], im = ppl[f]
        t.material.color.set(d ? level(d.occ).color : '#9fb3af'); t.material.opacity = d ? (s.dept === k ? .72 : .3 + Math.min(1, d.occ) * .24) : .55; labels[k].innerHTML = ''
        const a = document.createElement('span'), b = document.createElement('b'); a.textContent = view.current.floor === null ? SHORT[k] ?? dname(k) : dname(k); b.textContent = d ? pct(d.occ) : 'yok'; if (d) labels[k].style.setProperty('--c', level(d.occ).color); else labels[k].style.setProperty('--c', '#9fb3af'); labels[k].append(a, b); labels[k].classList.toggle('on', s.dept === k); labels[k].disabled = !d
        if (!d) continue
        const seat = seats[k], bed = beds[k], inB = k === 'servis' || k === 'ybu', wn = Math.min(seat.length, d.waiting), bn = Math.min(bed.length, inB ? Math.round(bed.length * Math.min(1, d.occ)) : d.inService)
        for (let i = 0; i < wn && n[f] < MAX / 3; i++) { M.compose(V.set(seat[i][0], .04, -seat[i][1]), Q.setFromAxisAngle(up, hash(i, f) * 6), one); im.setMatrixAt(n[f], M); im.setColorAt(n[f]++, cW) }
        for (let i = 0; i < bn && n[f] < MAX / 3; i++) { if (k === 'servis') M.compose(V.set(bed[i][0], .45, -bed[i][1]), lie, one); else M.compose(V.set(bed[i][0], .04, -bed[i][1]), Q.identity(), one); im.setMatrixAt(n[f], M); im.setColorAt(n[f]++, cS) }
      }
      ppl.forEach((m, f) => { m.count = n[f]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true })
      // koridor: yürüyen hastalar (tahmini). Vatandaş görünümünde akış verisi gelmediği için genel yoğunluktan örneklenir.
      const target: Record<string, number> = {}; if (h.transit.length) for (const x of h.transit) target[x.from + '>' + x.to] = x.n; else for (const s2 in CFG.routing) for (const t2 in CFG.routing[s2]) if (h.depts[s2] && h.depts[t2]) { const q = Math.round(h.depts[s2].inService / DEPTS[s2].service * CFG.routing[s2][t2] * 4); if (q) target[s2 + '>' + t2] = q }
      if (seen !== s.hosp) { walkers.length = 0; seen = s.hosp }
      const have: Record<string, number> = {}; for (const w of walkers) have[w.from + '>' + w.to] = (have[w.from + '>' + w.to] ?? 0) + 1
      for (const k in target) for (let i = have[k] ?? 0; i < target[k] && walkers.length < 80; i++) { const [from, to] = k.split('>'); walkers.push({ from, to, p: Math.random() * .5, v: .7 + Math.random() * .5, lane: (Math.random() - .5) * 1.1 }) }
      for (const k in target) { tr[doorOf(k.split('>')[0])[2]] += target[k]; tr[doorOf(k.split('>')[1])[2]] += target[k] }
      halls.forEach((m, f) => { const v = Math.min(1.1, tr[f] / (h.capacity > 700 ? 26 : 9)); m.material.color.set(level(v).color); m.material.opacity = .16 + v * .25 })
    }
    function walk(dt: number) {
      const c = zero()
      for (let i = walkers.length - 1; i >= 0; i--) {
        const w = walkers[i], a = doorOf(w.from), b = doorOf(w.to), same = a[2] === b[2], pts: [number, number, number][] = [a, [a[0], w.lane, a[2]]]
        if (!same) pts.push([hx, w.lane, a[2]], [hx, hy, a[2]], [hx, hy, b[2]], [hx, w.lane, b[2]]); pts.push([b[0], w.lane, b[2]], b)
        let L = 0; const seg: number[] = []; for (let j = 1; j < pts.length; j++) { const l = pts[j][2] !== pts[j - 1][2] ? .01 : Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]); seg.push(l); L += l }
        w.p += dt * w.v * 1.5 / L; if (w.p >= 1) { walkers.splice(i, 1); continue }
        let d = w.p * L, j = 0; while (j < seg.length - 1 && d > seg[j]) d -= seg[j++]
        const A = pts[j], B = pts[j + 1], q = seg[j] ? d / seg[j] : 0, f = q > .5 ? B[2] : A[2]; if (c[f] >= WALK) continue
        M.compose(V.set(A[0] + (B[0] - A[0]) * q, .04 + Math.abs(Math.sin(d * 9)) * .03, -(A[1] + (B[1] - A[1]) * q)), Q.identity(), one); wlk[f].setMatrixAt(c[f]++, M)
      }
      wlk.forEach((m, f) => { m.count = c[f]; m.instanceMatrix.needsUpdate = true })
    }
    let last = ''
    function frame(dt: number) {
      const { floor: fl, flat: ft } = view.current, key = fl + '|' + ft + '|' + (cam.aspect < 1.1)
      if (key !== last) { last = key; fly = 1; snapRef = null; const z = Math.max(1, 1.55 / cam.aspect); if (fl === null) {
        const c = cam.aspect < 1.1, n = c ? F.length : rows, g = c ? 16 : gap, wide = c ? plan.ext : plan.cols * 26, tz = -(n - 1) * g / 2 + (c ? 0 : 2.3); goal.t.set(0, 0, tz)
        if (c) { const y = Math.max(96 * ((n - 1) * 16 + 14.5) / 62.5, wide * 1.75 / cam.aspect); goal.p.set(0, y, tz + (ft ? .1 : y * .52)) }
        else { const q = Math.max(wide / 52 * z, ((n - 1) * g + 14.5) / (plan.cols > 1 ? 32 : 39)); goal.p.set(0, (ft ? 62 : 47) * q, tz + (ft ? .1 : 38.4 * q)) }
      } else { const q = z * plan.ext / 25; goal.t.set(0, 0, 1.8); goal.p.set(0, (ft ? 30 : 22) * q, ft ? 1.9 : 1.8 + 18.2 * q) } }
      if (fly > 0) { fly -= dt * .8; const k = still ? 1 : 1 - Math.exp(-dt * 5); cam.position.lerp(goal.p, k); oc.target.lerp(goal.t, k); if (still) fly = 0 }
      floors.forEach((g, f) => { const on = fl === null || fl === f ? 1 : 0; show[f] += (on - show[f]) * (still ? 1 : Math.min(1, dt * 6)); const col = cam.aspect < 1.1, x = fl === null && !col && plan.cols > 1 ? (f % 2 ? 13 : -13) : 0, y = fl === null ? 0 : f === fl ? 0 : (f - fl) * 9, z = fl === null ? (col ? -f * 16 : -Math.floor(f / plan.cols) * gap) : 0; const kk = still ? 1 : Math.min(1, dt * 5); g.position.x += (x - g.position.x) * kk; g.position.y += (y - g.position.y) * kk; g.position.z += (z - g.position.z) * kk; g.visible = show[f] > .06; g.scale.setScalar(Math.max(.001, show[f])) })
      const s = getState(); if (s.snap !== snapRef || s.dept !== (frame as { d?: string | null }).d) { snapRef = s.snap; (frame as { d?: string | null }).d = s.dept; update() }
      const a = performance.now() / 1000, h = s.snap?.hospitals[s.hosp]; for (const k of keys) { const d = h?.depts[k]; if (d && d.occ >= .85 && s.dept !== k && !still) tiles[k].material.opacity = .52 + Math.sin(a * 3 + R[k].floor) * .12 }
      if (!still && !s.snap?.paused) walk(dt); oc.update(); r.render(sc, cam)
      const W = el.clientWidth, H = el.clientHeight, compact = W < 700
      const put: [number, number, number][] = []
      for (const k of keys) { const f = R[k].floor, l = labels[k], vis = show[f] > .8 && ready && !(l.disabled && fl === null) && !(compact && fl === null && W / H < 1.1); if (!vis) { l.style.display = 'none'; continue } const [x0, y0, x1, y1] = R[k].room; V.set((x0 + x1) / 2, 1.5, -((y0 + y1) / 2 + (y0 > 0 ? 1.6 : -1.2))); floors[f].localToWorld(V); V.project(cam); l.style.display = ''
        const px = (V.x + 1) / 2 * W, w2 = (widths[k] ||= l.offsetWidth) / 2 + 2; let py = (1 - V.y) / 2 * H; for (const q of put) if (Math.abs(q[0] - px) < q[2] + w2 && Math.abs(q[1] - py) < 27) py = q[1] + 28     // çakışan etiket bir satır aşağı iner
        put.push([px, py, w2]); l.style.transform = `translate(-50%,-50%) translate(${px.toFixed(1)}px,${py.toFixed(1)}px)` }
    }
    cam.position.set(0, 60, 70); oc.target.copy(goal.t)
    const loop = (t: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(.1, (t - tPrev) / 1000); tPrev = t; if (!document.hidden && el.getBoundingClientRect().bottom > 0) frame(dt) }
    const ro = new ResizeObserver(() => { r.setSize(el.clientWidth, el.clientHeight); cam.aspect = el.clientWidth / el.clientHeight; cam.updateProjectionMatrix() }); ro.observe(el); raf = requestAnimationFrame(loop)
    const ray = new THREE.Raycaster(), pt = new THREE.Vector2(); let dn = [0, 0]
    const hit = (e: PointerEvent) => { const b = r.domElement.getBoundingClientRect(); pt.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(pt, cam); const f = view.current.floor; return ray.intersectObjects(Object.values(tiles).filter(t => f === null || R[t.userData.k].floor === f), false)[0]?.object.userData.k as string | undefined }
    const down = (e: PointerEvent) => { dn = [e.clientX, e.clientY]; fly = 0 }, upv = (e: PointerEvent) => { if (Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) < 6) { const k = hit(e), s = getState(); if (k && s.snap?.hospitals[s.hosp].depts[k]) setDept(k) } }, move = (e: PointerEvent) => { if (!e.buttons) r.domElement.style.cursor = hit(e) ? 'pointer' : 'grab' }
    r.domElement.addEventListener('pointerdown', down); r.domElement.addEventListener('pointerup', upv); r.domElement.addEventListener('pointermove', move)
    const zoom = (e: Event) => { const k = (e as CustomEvent).detail as number; cam.position.sub(oc.target).multiplyScalar(k).add(oc.target); fly = 0 }; el.addEventListener('zoom', zoom)
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); oc.dispose(); r.dispose(); r.domElement.remove(); el.removeEventListener('zoom', zoom); el.removeEventListener('wheel', wheel, true); if (lab.current) lab.current.innerHTML = '' }
  }, [plan])
  const z = (k: number) => box.current?.dispatchEvent(new CustomEvent('zoom', { detail: k }))
  return <div className="twin" ref={box}><div className="tags" ref={lab} />{prog >= 0 && prog < 1 && <p className="load">Kat modelleri yükleniyor, {pct(prog)}</p>}{prog < 0 && <p className="load">3D görünüm bu cihazda açılamadı. Bölüm verileri yandaki listede.</p>}<div className="zoom"><button onClick={() => z(.8)} aria-label="Yakınlaştır">+</button><button onClick={() => z(1.25)} aria-label="Uzaklaştır">−</button></div></div>
}
