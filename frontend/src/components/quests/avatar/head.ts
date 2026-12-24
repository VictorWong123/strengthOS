// Sculpted faces, hair and accessories for the three profile options.
import { Group } from 'three'
import type { Gender } from '../../../lib/quests'
import { shapes } from './shapes'

export const skin = '#eda578'
const hair = '#372535'
const fringe = '#482d34'
const ink = '#281c2a'

export function addHead(model: Group, gender: Gender) {
  const head = new Group()
  head.position.y = 4
  model.add(head)
  const { oval, line, loft } = shapes(head)
  const female = gender === 'female'
  const male = gender === 'male'

  loft(skin,
    [-0.65, 0, 0, 0.1], [-0.63, 0.19, 0.27, 0.11], [-0.57, male ? 0.43 : 0.37, 0.46, 0.08],
    [-0.44, male ? 0.61 : 0.55, 0.58, 0.04], [-0.29, 0.68, 0.66, 0.02],
    [-0.12, 0.718, 0.71], [0.12, 0.716, 0.72], [0.35, 0.685, 0.67],
    [0.56, 0.55, 0.56], [0.7, 0.32, 0.34], [0.77, 0, 0],
  )
  for (const side of [-1, 1]) {
    oval(skin, [0.716 * side, -0.12, 0], [0.135, 0.185, 0.101], -side * 0.22)
    oval('#d57a58', [0.769 * side, -0.122, 0.075], [0.049, 0.088, 0.023], -side * 0.22)
    if (female) oval('#ffcb51', [0.76 * side, -0.26, 0.072], [0.056, 0.056, 0.056])

    const eye = oval(ink, [0.288 * side, -0.071, 0.653], [0.086, female ? 0.132 : 0.118, 0.049])
    eye.rotation.y = side * 0.36
    oval('#fffdf6', [0.288 * side - 0.018, -0.025, 0.698 + side * 0.006], [0.026, 0.028, 0.013])
    const brow = male ? 0.042 : 0.032
    line(hair, brow, [0.167 * side, 0.145, 0.703], [0.29 * side, 0.186, 0.652], [0.43 * side, 0.144, 0.568])
    oval('#ef8a72', [0.449 * side, -0.245, 0.516], [0.104, 0.051, 0.019]).rotation.y = side * 0.69
  }

  oval('#e99564', [0, -0.196, 0.688], [0.072, 0.059, 0.065])
  line('#732f32', 0.024, [-0.154, -0.333, 0.646], [-0.076, -0.377, 0.636],
    [0, -0.389, 0.633], [0.076, -0.377, 0.636], [0.154, -0.333, 0.646])

  oval(hair, [0, 0.14, -0.21], [0.789, 0.767, 0.65])
  oval(hair, [0, 0.457, -0.01], [0.77, 0.498, 0.74])
  for (const side of [-1, 1]) {
    oval(hair, [0.655 * side, 0.26, 0.128], [0.118, 0.36, 0.292], side * 0.14)
  }

  if (female) {
    oval(hair, [0, 0.45, -1.02], [0.466, 0.432, 0.359])
    oval(fringe, [0, 0.047, -1.153], [0.426, 0.748, 0.362]).rotation.x = -0.13
    oval('#315fff', [0, 0.545, -0.761], [0.305, 0.291, 0.186])
    oval(fringe, [-0.285, 0.502, 0.469], [0.574, 0.238, 0.311], 0.544)
    oval(hair, [0.432, 0.461, 0.414], [0.428, 0.238, 0.297], -0.778)
    for (const side of [-1, 1]) {
      oval(fringe, [0.671 * side, 0.088, 0.294], [0.085, 0.377, 0.123], 0.083 * side)
    }
  } else if (male) {
    oval(fringe, [-0.104, 0.627, 0.378], [0.725, 0.348, 0.45], 0.199)
    oval('#523239', [0.138, 0.68, 0.464], [0.566, 0.274, 0.33], 0.364)
    oval(hair, [0.545, 0.415, 0.327], [0.221, 0.293, 0.257], 0.38)
  } else {
    for (let i = -2; i <= 2; i++) {
      oval(i % 2 ? hair : fringe, [i * 0.257, 0.628 - i * i * 0.046, 0.533 - i * i * 0.042],
        [0.282, 0.293, 0.254], i * 0.2)
    }
  }
}
