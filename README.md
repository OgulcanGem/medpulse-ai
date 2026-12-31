# MedPulse AI

**Hastanenin nabzını anlık takip et.** Canlı hastane yoğunluk ve kapasite yönetim sistemi prototipi.

> Bütün hasta, personel ve yoğunluk sayıları simülasyon verisidir. Gerçek hastanelerin durumunu göstermez. Acil durumda 112'yi arayın.

## Ekranlar

| Ekran | Vatandaş | Yönetim |
|---|---|---|
| Şehir haritası ve hastane karşılaştırma | ✓ | ✓ |
| Dijital ikiz (3B ve 2B kat planı) | ✓ | ✓ |
| Acil servis doluluğu | ✓ | ✓, yatak ve personelle |
| Yoğunluk tahmini (30 dk, 1, 2 ve 3 saat) | ✓ | ✓ |
| Hasta akışı ve 15 dakikalık erken uyarı | | ✓ |
| Kapasite simülasyonu ve "100 yeni hasta ekle" | | ✓ |
| Operasyonel uyarılar | | ✓ |

Sistem tedaviyi erteleme önerisi üretmez. Ölçülen konumlarla tahmin edilen konumlar dijital ikizde ayrı gösterilir.

## İki çalışma biçimi

1. **Tarayıcıda (GitHub Pages):** Simülasyon ve tahmin modeli tarayıcıda çalışır, sunucu gerekmez. Yönetim görünümü şifresiz açılır.
2. **Sunucuyla:** FastAPI ve SimPy simülasyonu çalıştırır, veriyi WebSocket ile gönderir, ölçümleri PostgreSQL'e yazar. Vatandaşa kapalı veriler sunucudan hiç çıkmaz. Yönetim görünümü şifre ister.

Hangi biçimin kullanılacağını `sunucu.json` belirler (kaynakta `frontend/public/`, derlenmiş sitede `frontend/dist/` içinde). Dosyayı değiştirmek için siteyi yeniden derlemek gerekmez.

| `kip` | Davranış |
|---|---|
| `otomatik` | Sunucu bulunursa bağlanır, bulunamazsa örnek veriyle çalışır |
| `sunucu` | Yalnızca sunucu verisini gösterir, bağlantı yoksa bekler ve yeniden dener |
| `ornek` | Sunucu aramaz, örnek veriyle çalışır (GitHub Pages bu ayarı kullanır) |

Site ile sunucu farklı adreslerdeyse `adres` alanına sunucuyu yazın ve sunucuyu sitenin adresine izin vererek başlatın:

```json
{ "kip": "sunucu", "adres": "https://sunucu-adresiniz.com" }
```

```bash
MEDPULSE_ORIGINS=https://site-adresiniz.com uvicorn app.main:app --host 0.0.0.0
```

Site HTTPS üzerinden açılıyorsa sunucu da HTTPS olmalıdır.

## Çalıştırma

Docker ile:

```bash
docker compose up --build
```

Ardından http://localhost:8000 adresini açın. Yönetim şifresi `medpulse-demo` olarak gelir. Değiştirmek için `MEDPULSE_ADMIN_PASSWORD` ortam değişkenini verin.

Docker olmadan (Python 3.12, Node.js 22). Zip dosyasında `frontend/dist` hazır derlenmiş gelir, ilk satırı atlayabilirsiniz:

```bash
cd frontend && npm ci && npm run build && cd ..
cd backend && pip install -r requirements.txt && uvicorn app.main:app
```

`DATABASE_URL` verilmezse kayıtlar yerel bir SQLite dosyasına yazılır.

Yalnızca arayüzü geliştirmek için `cd frontend && npm install && npm run dev`.

## Klasörler

| Klasör | İçerik |
|---|---|
| `frontend/` | React, TypeScript, Three.js, Leaflet, ECharts |
| `backend/` | FastAPI, SimPy, XGBoost, SQLAlchemy |
| `shared/` | Hastane ve bölüm ayarları, eğitilmiş modeller |
| `blender/` | 3B şehir ve hastane sahneleri ile onları üreten betikler |

3B modelleri yeniden üretmek için Blender'ın Python modülünü (`pip install bpy`) kurup `python blender/city_background.py` ve `python blender/hospital_twin.py` komutlarını çalıştırın. Hızlı deneme için `--hizli` ekleyin.

## Tahmin modeli

XGBoost, 343.680 satırlık sentetik geçmişle eğitildi. Eğitimde kullanılmayan bölümdeki ortalama mutlak hata:

| Süre | Model | "Şimdiki gibi kalır" varsayımı |
|---|---|---|
| 30 dakika | 3,6 puan | 3,9 puan |
| 1 saat | 4,8 puan | 5,5 puan |
| 2 saat | 6,0 puan | 7,9 puan |
| 3 saat | 6,7 puan | 9,6 puan |

Bu sonuçlar gerçek hastane başarımını kanıtlamaz. Bunun için kurum iş birliği ve gerçek veri gerekir. Yeniden eğitmek için `backend/` içinde `python -m app.train` çalıştırın.

## Kaynaklar

Sokaklar: © OpenStreetMap katkıcıları (ODbL). Göl, nehir ve şehirlerarası yollar: Natural Earth. Kovancılar Devlet Hastanesi işareti ilçe merkezini gösterir.
