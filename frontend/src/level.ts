export const LEVELS = [
  { max: .5, key: 'low', name: 'Rahat', color: '#1f9d61' }, { max: .65, key: 'mid', name: 'Orta', color: '#e3b008' },
  { max: .85, key: 'high', name: 'Yoğun', color: '#ee7b1c' }, { max: 9, key: 'full', name: 'Çok yoğun', color: '#d8303c' }]
export const level = (v: number) => LEVELS.find(l => v < l.max) ?? LEVELS[3]
export const pct = (v: number) => '%' + Math.round(v * 100)
export const num = (v: number) => Math.round(v).toLocaleString('tr-TR')
export const clock = (t: number) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
