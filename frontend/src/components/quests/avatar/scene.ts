// Lazy-loaded on Home. Only redraw when the pose, clothing or size changes.
import {
  DirectionalLight, Group, HemisphereLight, Mesh, OrthographicCamera, Scene, WebGLRenderer,
} from 'three'
import type { Gender, Outfit } from '../../../lib/quests'
import { avatarModel } from './model'

function disposeModel(model: Group) {
  model.removeFromParent()
  model.traverse((part) => {
    if (part instanceof Mesh) {
      part.geometry.dispose()
      part.material.dispose()
    }
  })
}

export function createAvatarScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio * 1.5, 3))
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 2.78, -2.78, 0.1, 50)
  camera.position.set(0, 3.6, 13)
  camera.lookAt(0, 2.47, 0)
  const key = new DirectionalLight('#fff5eb', 2.07)
  key.position.set(-3, 5, 4)
  const rim = new DirectionalLight('#d8e4ff', 2.55)
  rim.position.set(2, 3, -3)
  scene.add(new HemisphereLight('#fffaff', '#c8cdf5', 1.78), key, rim)

  let model = new Group()
  let frame = 0
  let angle = 0.13
  function draw() {
    model.rotation.y = angle
    renderer.render(scene, camera)
  }
  const observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    const scale = Math.max(2.78, 1.16 * height / width)
    camera.top = scale
    camera.bottom = -scale
    camera.right = scale * width / height
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    draw()
  })
  observer.observe(canvas)

  return {
    update(gender: Gender, outfit: Outfit) {
      disposeModel(model)
      model = avatarModel(gender, outfit)
      scene.add(model)
      draw()
    },
    rotate(delta: number, animate = false) {
      cancelAnimationFrame(frame)
      if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        angle += delta
        draw()
        return
      }
      const from = angle
      const start = performance.now()
      function step(now: number) {
        const t = Math.min(1, (now - start) / 330)
        angle = from + delta * (1 - (1 - t) ** 3)
        draw()
        if (t < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    },
    dispose() {
      observer.disconnect()
      cancelAnimationFrame(frame)
      disposeModel(model)
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
