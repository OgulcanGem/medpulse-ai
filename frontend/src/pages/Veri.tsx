import { Stage } from '../ui/bits'
import { CFG } from '../config'
import { useStore } from '../store'
const SRC = [['Hastane Bilgi Yönetim Sistemi (HBYS)', 'Hasta kayıtları ve işlem durumları', 'Ölçülen'], ['Randevu sistemi', 'Beklenen hasta sayısı', 'Ölçülen'], ['Sıramatik sistemi', 'Bekleyen hasta sayısı', 'Ölçülen'], ['Personel sistemi', 'Aktif personel kapasitesi', 'Ölçülen'], ['QR kod geçişleri', 'Bölümler arası hareketler', 'Ölçülen'], ['Yatak yönetim sistemi', 'Boş ve dolu yataklar', 'Ölçülen'], ['Hava durumu API’si', 'Tahmin değişkenleri', 'Ölçülen'], ['Koridor yoğunluğu', 'İki işlem arasındaki yürüyüş', 'Tahmini']]
const ROLE: [string, boolean][] = [['Hastaneleri karşılaştırma', true], ['Bölüm yoğunlukları', true], ['Acil servis genel doluluğu', true], ['Kat planı', true], ['Yoğunluk tahmini', true], ['Saat saat tahmin', true], ['Sağlık asistanı', true], ['Personel dağılımı', false], ['Detaylı yatak kapasitesi', false], ['Hasta hareketlilik analizi', false], ['Kapasite simülasyonu', false], ['Hastane ekleme', false], ['Operasyonel uyarılar', false]]
const FLOW: [string, string][] = [['Toplama', 'HBYS, randevu, sıramatik ve QR kayıtları kimliksiz olarak alınır'], ['Kayıt', 'FastAPI ölçümleri PostgreSQL’e yazar'], ['Tahmin', 'XGBoost 30, 60, 120 ve 180 dakika sonrasını hesaplar'], ['Simülasyon', 'SimPy hasta akışını ve kapasite senaryolarını çalıştırır'], ['Yayın', 'WebSocket her saniye bu ekranları günceller']]
export default function Veri() {
  const mode = useStore(s => s.mode)
  return <>
    <Stage title="Veri nereden geliyor?" text={`Bu bir prototip: ${CFG.hospitals.length} sanal hastane, on beşe kadar bölüm ve binlerce sanal hasta. Gerçek kurum verisi kullanılmıyor.`} />
    <section className="card"><h2>Veri hattı</h2><ol className="pipe">{FLOW.map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ol><p className="muted">{mode === 'sunucu' ? 'Şu an Python sunucusuna WebSocket ile bağlısın.' : 'Bu bağlantıda sunucu yok: aynı simülasyon kuralları ve eğitilmiş XGBoost modeli doğrudan tarayıcında çalışıyor.'}</p></section>
    <div className="grid2 wide">
      <section className="card"><h2>Kaynaklar</h2><table><thead><tr><th>Veri kaynağı</th><th>Toplanan bilgi</th><th>Tür</th></tr></thead><tbody>{SRC.map(r => <tr key={r[0]}><td>{r[0]}</td><td>{r[1]}</td><td><span className={'kind ' + (r[2] === 'Tahmini' ? 'est' : '')}>{r[2]}</span></td></tr>)}</tbody></table><p className="muted">Kayıtlar hastanın hangi işlem aşamasında olduğunu gösterir, hangi koridorda olduğunu kesin göstermez. Bu yüzden ölçülen ve tahmin edilen konumlar dijital ikizde farklı çizilir. Prototipte bütün kaynaklar simüledir.</p></section>
      <section className="card"><h2>Kim neyi görür</h2><table className="roles"><thead><tr><th>Özellik</th><th>Vatandaş</th><th>Yönetim</th></tr></thead><tbody>{ROLE.map(([n, v]) => <tr key={n}><td>{n}</td><td className={v ? 'yes' : 'no'}>{v ? 'Görür' : 'Görmez'}</td><td className="yes">Görür</td></tr>)}</tbody></table></section>
    </div>
    <section className="card three"><div><h3>Mahremiyet</h3><p>Kişisel hasta bilgisi ve bireysel konum hiçbir ekranda yer almaz. Bölüm geçişleri yalnızca toplam sayı olarak tutulur.</p></div><div><h3>Tıbbi sınır</h3><p>Yoğunluk bilgisi tedavi kararı vermez. Acil hastalar tıbbi triyaj önceliğine göre alınır, sistem erteleme önermez.</p></div><div><h3>Sonraki adım</h3><p>Mevcut kameralardan yüz tanıma kullanmadan anonim kişi sayımı eklenebilir. Bunun için kurum izni ve mahremiyet önlemi gerekir.</p></div></section>
  </>
}
