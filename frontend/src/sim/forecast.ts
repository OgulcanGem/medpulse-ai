/** Python'da eğitilen XGBoost ağaçlarını tarayıcıda çalıştırır (bkz. backend/app/train.py). */
type Tree = number | [number, number, Tree, Tree]
export interface Model { features: string[]; horizons: number[]; models: Tree[][]; rows: number; test_rows: number; metrics: { h: number; mae: number; naive: number; p90: number }[]; importance: number[][] }
let model: Model | null = null
export const setModel = (m: Model) => { model = m }
export const getModel = () => model
const f32 = Math.fround
function walk(t: Tree, x: number[]): number { while (typeof t !== 'number') t = f32(x[t[0]]) < t[1] ? t[2] : t[3]; return t }
export function predict(x: number[]): { h: number; d: number; e: number }[] {
  if (!model) return []
  return model.horizons.map((h, i) => ({ h, d: model!.models[i].reduce<number>((s, t) => s + walk(t, x), 0), e: model!.metrics[i].p90 / 100 }))
}
