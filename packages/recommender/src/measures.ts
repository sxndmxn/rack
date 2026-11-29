// Garment measurement names, as SSENSE reports them (flat, in cm). Browser-safe.

const METRICS = ["waist", "rise", "inseam", "leg_opening", "chest", "shoulder", "length", "sleeve_length"] as const
type Metric = (typeof METRICS)[number]
type Measures = Partial<Record<Metric, number>>

export { METRICS, type Metric, type Measures }
