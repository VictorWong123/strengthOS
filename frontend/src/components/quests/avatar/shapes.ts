// Cross sections run from the ground up. A dip in the front edge forms the neckline.
import {
  BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
  SphereGeometry, TubeGeometry, Vector3,
} from 'three'

type Ring = [height: number, width: number, depth: number, forward?: number, dip?: number]
type Point = [number, number, number]

export function shapes(group: Group) {
  function mesh(geometry: BufferGeometry, color: string) {
    const part = new Mesh(geometry, new MeshStandardMaterial({ color }))
    group.add(part)
    return part
  }

  function oval(color: string, center: Point, scale: Point, tilt = 0) {
    const part = mesh(new SphereGeometry(1, 24, 16), color)
    part.scale.set(...scale)
    part.position.set(...center)
    part.rotation.z = tilt
    return part
  }

  function line(color: string, radius: number, ...points: Point[]) {
    const path = new CatmullRomCurve3(points.map((point) => new Vector3(...point)))
    return mesh(new TubeGeometry(path, 16, radius, 8), color)
  }

  function loft(color: string, ...rings: Ring[]) {
    const sides = 48
    const vertices: number[] = []
    const triangles: number[] = []
    rings.forEach(([height, width, depth, forward = 0, dip = 0], row) => {
      for (let i = 0; i < sides; i++) {
        const angle = 2 * Math.PI * i / sides
        const x = Math.sin(angle)
        const z = Math.cos(angle)
        const collar = Math.max(0, 1 - (x / 0.62) ** 2) * (z > 0 ? 1 : 0.26)
        vertices.push(x * width, height - dip * collar, forward + z * depth)
        if (row === 0) continue
        const a = (row - 1) * sides + i
        const b = (row - 1) * sides + (i + 1) % sides
        triangles.push(a, b, a + sides, b, b + sides, a + sides)
      }
    })
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
    geometry.setIndex(triangles)
    geometry.computeVertexNormals()
    return mesh(geometry, color)
  }

  return { oval, line, loft }
}
