// Flat shop illustrations match the cut and colors of the wearable meshes.
import type { ItemId } from '../../lib/quests'

export function Garment({ item }: { item: ItemId }) {
  return (
    <svg viewBox="0 0 48 48" className="h-8 w-8 shrink-0 min-[375px]:h-10 min-[375px]:w-10" aria-hidden="true" strokeLinejoin="round" strokeWidth="1.5">
      {item === 'tank' ? (
        <g stroke="#a8b9d3" fill="#fff">
          <path d="M12 6 19 4C19 17 29 17 29 4L36 6Q34 15 39 19L38 42Q24 46 10 42L9 19Q14 15 12 6Z" />
          <path d="M15 6Q15 17 10 21M33 6Q33 17 38 21M11 39Q24 42 37 39" fill="none" stroke="#dce5f4" />
          <path d="m28 22 3-3m0 3 3-3" stroke="#244ff2" />
        </g>
      ) : item === 'tee' ? (
        <g stroke="#1d42ce">
          <path d="M17 5Q24 13 31 5L39 8 46 19 38 24 36 21V42Q24 45 12 42V21L10 24 2 19 9 8Z" fill="#315fff" />
          <path d="M17 5Q24 16 31 5M5 16L12 20M43 16L36 20" stroke="#bcdcff" fill="none" strokeWidth="2.5" />
          <path d="m27 20 3-3m0 3 3-3" stroke="white" />
        </g>
      ) : (
        <g fill={item === 'jeans' ? '#507cba' : '#31374b'} stroke={item === 'jeans' ? '#315687' : '#1d2334'}>
          <path d="M11 5Q24 7 37 5L40 42 28 43 24 22 20 43 8 42Z" />
          <path d="M11 10Q24 12 37 10M24 11V20" fill="none" />
          {item === 'jeans' ? (
            <path d="M18 11Q17 17 10 17M30 11Q31 17 38 17M8 39L20 40M28 40L40 39" stroke="#aac7e9" fill="none" />
          ) : (
            <path d="m13 11-2 28m24-28 2 28M24 11l-3 6m3-6 3 6" stroke="#dbe5fc" />
          )}
        </g>
      )}
    </svg>
  )
}
