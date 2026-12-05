// Number formatting for the interface (Brazilian Portuguese: "8,5 m", "15.800").

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const twoDecimals = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 15800 -> "15.800" */
export const formatInteger = (value: number) => integer.format(value)
/** 8.5 -> "8,5 m" */
export const formatMeters = (value: number) => `${oneDecimal.format(value)} m`
/** 0.85 -> "0,85 m" */
export const formatMetersPrecise = (value: number) => `${twoDecimals.format(value)} m`
/** 0.45 -> "45 cm" */
export const formatCentimeters = (value: number) => `${integer.format(value * 100)} cm`
