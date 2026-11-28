// Garment measurement names, as SSENSE reports them (flat, in cm). Browser-safe.

export const METRICS = ["waist", "rise", "inseam", "leg_opening", "chest", "shoulder", "length", "sleeve_length"] as const
export type Metric = (typeof METRICS)[number]
export type Measures = Partial<Record<Metric, number>>
