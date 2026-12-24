const integerFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })

export function formatNumber(value: number) {
  return integerFormat.format(value)
}
