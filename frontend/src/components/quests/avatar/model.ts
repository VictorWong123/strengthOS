// Original collectible-style figure. Build each outfit around the same pose.
import { Group } from 'three'
import type { Gender, Outfit } from '../../../lib/quests'
import { addHead, skin } from './head'
import { shapes } from './shapes'

const white = '#f8fbff'
const blue = '#325ef6'
const navy = '#263456'

export function avatarModel(gender: Gender, { top, bottom }: Outfit) {
  const model = new Group()
  const { loft, line } = shapes(model)
  const shoulders = gender === 'male' ? 0.63 : gender === 'female' ? 0.513 : 0.565
  const waist = gender === 'male' ? 0.53 : gender === 'female' ? 0.435 : 0.485
  const tee = top === 'tee'
  const fabric = tee ? blue : white
  const dip = tee ? 0.104 : 0.316

  // The shirt and neck share a curved rim, so the neckline stays closed in profile.
  loft(fabric,
    [1.91, 0.584, 0.386], [1.959, 0.603, 0.398], [2.04, 0.572, 0.38],
    [2.305, waist, 0.329], [2.5, waist + 0.018, 0.34], [2.73, shoulders, 0.4],
    [3.048, shoulders, 0.366, 0, dip * 0.47], [3.187, shoulders - 0.085, 0.34, 0, dip],
  )
  loft(tee ? '#a6d2ff' : '#d2e0f9',
    [3.187, shoulders - 0.085, 0.34, 0, dip], [3.22, shoulders - 0.114, 0.326, 0, dip],
  )
  loft(skin,
    [3.22, shoulders - 0.114, 0.326, 0, dip], [3.258, 0.279, 0.249, 0, dip * 0.12],
    [3.336, 0.238, 0.219], [3.57, 0.241, 0.228],
  )
  for (const x of [0.195, 0.267]) {
    const front = (offset: number) => 0.4 * Math.sqrt(1 - (offset / shoulders) ** 2)
    line(tee ? white : blue, 0.021, [x, 2.71, front(x)], [x + 0.069, 2.80, front(x + 0.069) - 0.011])
  }
  const joggers = bottom === 'joggers'
  const material = joggers ? '#30374c' : '#456da7'
  loft(material, [1.61, 0.011, 0.025], [1.684, 0.41, 0.294], [1.82, 0.575, 0.37], [1.97, 0.558, 0.354])

  for (const side of [-1, 1]) {
    const arm = new Group()
    arm.position.set(shoulders * side, 3, 0)
    arm.rotation.z = side * 0.152
    model.add(arm)
    addArm(arm, tee, side, gender === 'male' ? 1.1 : 0.94)

    const leg = new Group()
    leg.position.set(0.399 * side, 0, 0)
    leg.rotation.z = 0.061 * side
    leg.rotation.y = 0.13 * side
    model.add(leg)
    addLeg(leg, side, material, joggers)
  }
  addHead(model, gender)
  return model
}

function addArm(arm: Group, tee: boolean, side: number, width: number) {
  const { oval, loft } = shapes(arm)
  arm.scale.set(width, 1, width)
  loft(skin,
    [-1.2, 0.111, 0.125, 0.116], [-1.075, 0.124, 0.139, 0.089],
    [-0.804, 0.166, 0.188, 0.038], [-0.615, 0.143, 0.158],
    [-0.351, 0.193, 0.203, 0.026], [-0.185, 0.18, 0.206], [-0.024, 0.205, 0.221],
    [0.085, 0.185, 0.205], [0.17, 0.115, 0.13], [0.201, 0, 0],
  )
  oval(skin, [0, -1.293, 0.16], [0.151, 0.213, 0.174])
  oval(skin, [-side * 0.079, -1.249, 0.28], [0.072, 0.114, 0.083], -side * 0.38)
  if (tee) {
    loft(blue,
      [-0.406, 0.229, 0.244, 0.022], [-0.154, 0.232, 0.265],
      [0.038, 0.229, 0.243], [0.172, 0.167, 0.191], [0.228, 0.08, 0.095], [0.23, 0, 0],
    )
    loft('#abd7ff', [-0.35, 0.232, 0.252, 0.02], [-0.292, 0.234, 0.258, 0.01])
  }
}

function addLeg(leg: Group, side: number, fabric: string, joggers: boolean) {
  const { line, loft } = shapes(leg)
  loft(fabric,
    [0.251, 0.201, 0.204], [0.483, 0.221, 0.231], [0.742, 0.237, 0.242], [0.907, 0.23, 0.25, 0.034],
    [1.01, 0.254, 0.267, 0.034], [1.206, 0.263, 0.274], [1.66, 0.297, 0.328],
    [1.806, 0.293, 0.32], [1.939, 0.248, 0.253],
  )
  loft(joggers ? '#202639' : '#7397c2',
    [0.263, 0.205, 0.213], [0.309, 0.232, 0.234], [0.421, 0.235, 0.246], [0.429, 0.21, 0.219],
  )
  line(joggers ? '#c5d7ff' : '#335480', joggers ? 0.029 : 0.012,
    [side * 0.22, 0.427, 0], [side * 0.244, 1.01, 0.028], [side * 0.294, 1.692, 0], [side * 0.26, 1.882, 0])
  if (!joggers) {
    line('#d4aa75', 0.012,
      [-0.14, 1.731, -0.295], [-0.104, 1.534, -0.301], [0, 1.49, -0.319],
      [0.104, 1.534, -0.301], [0.14, 1.731, -0.295])
  }
  // Rubber soles, heel tabs and two raised laces.
  loft(navy, [0.003, 0, 0, 0.133], [0.021, 0.245, 0.407, 0.133], [0.067, 0.26, 0.432, 0.133])
  loft(white,
    [0.067, 0.26, 0.432, 0.133], [0.13, 0.266, 0.435, 0.133], [0.213, 0.255, 0.393, 0.125],
    [0.26, 0.243, 0.316, 0.063], [0.35, 0.21, 0.249, 0],
  )
  loft(blue, [0.148, 0.268, 0.436, 0.133], [0.184, 0.261, 0.416, 0.133])
  for (const z of [0.286, 0.37]) {
    const y = z > 0.3 ? 0.259 : 0.308
    line(white, 0.026, [-0.124, y - 0.032, z], [0, y + 0.01, z], [0.124, y - 0.032, z])
  }
}
