# MedPulse AI

**Hastanenin nabzını anlık takip et.** Canlı hastane yoğunluk ve kapasite yönetim sistemi prototipi.

> Bütün hasta, personel ve yoğunluk sayıları simülasyon verisidir. Gerçek hastanelerin durumunu göstermez. Acil durumda 112'yi arayın.

## Ekranlar

| Ekran | Vatandaş | Yönetim |
|---|---|---|
| Türkiye haritası, şehir ve hastane karşılaştırma (16 şehir, 27 hastane) | ✓ | ✓ |
| Dijital ikiz (3B ve 2B kat planı) | ✓ | ✓ |
| Acil servis doluluğu | ✓ | ✓, yatak ve personelle |
| Yoğunluk tahmini (30 dk, 1, 2 ve 3 saat) | ✓ | ✓ |
| Saat saat tahmin (sonraki 24 saat, bölüm bölüm) | ✓ | ✓ |
| Sağlık asistanı | ✓ | ✓ |
| Hasta akışı ve 15 dakikalık erken uyarı | | ✓ |
| Kapasite simülasyonu ve "100 yeni hasta ekle" | | ✓ |
| Hastane ekleme ve kaldırma (81 il, üç bina tipi) | | ✓ |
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

## Hastane ekleme

Yönetim görünümünde **Hastaneler** sayfasından bina tipi, il, konum, kapasite ve bölümler seçilir. Yeni hastane harita, dijital ikiz, tahmin ve asistanda hemen görünür. Tarayıcı biçiminde o tarayıcıda, sunucu biçiminde veritabanında saklanır. Hazır hastaneler `shared/config.json` dosyasındadır.

Üç bina tipinin ayrı 3B modeli vardır: üniversite hastanesi (4 kat), şehir hastanesi (3 kat, avlulu), ilçe devlet hastanesi (2 kat). Aynı tipteki hastaneler aynı modeli kullanır; modeller gerçek binaların kopyası değildir.

## Sağlık asistanı

Asistan 70'ten fazla hastalık (nedir, belirtiler, nedenler, tanı, evde yapılabilecekler, ne zaman başvurmalı) ve 20 hekim dalı için hazır bilgi içerir (`frontend/src/health.ts`). Şikâyet yazılınca önce tehlike belirtisini, sonra süreyi ve ayırt edici belirtileri sorar. Sonunda olası nedenleri anlatır ve bir hekim kartı gösterir: bakacak uzman, yakındaki hastanelerde o bölümün doluluğu, en sakin saat ve MHRS bağlantısı. Tanı koymaz, ilaç önermez, doktor adı uydurmaz. Acil belirtide önce 112'ye yönlendirir. Bilgiler hekim denetiminden geçmemiştir, gerçek kullanımdan önce geçmelidir.

Sağlık sorularını dil modeli de yanıtlayabilir:

- **Sunucuyla:** `ANTHROPIC_API_KEY` ortam değişkeni verilirse sorular Claude'a (`claude-opus-5-6`) iletilir. Bu model için Anthropic hesabında 30 günlük veri saklama gerekir, kullanım ücretlidir. Adres başına saatlik soru sınırı `MEDPULSE_AI_HOURLY` ile değişir (varsayılan 30).
- **Claude içinde açılan önizlemede:** Kişinin izniyle kendi Claude hesabı kullanılır.

Her durumda acil belirti denetimi ve yoğunluk yanıtları sitede hazırlanır.

## Hareketli arka plan

Arka plan Blender'da kurulan bir acil servis sahnesidir (`blender/acil.py`): iki ambulans, sedye ekibi, doktor, trafik ve ıslak zemin. Üç kamera açısı 12 saniyelik kesintisiz döngü olarak işlenir ve `frontend/public/sahne/` içine video olarak yazılır. Hareket sayfanın altındaki düğmeyle durdurulabilir. Tepe lambaları ışığa duyarlı kişiler için saniyede üç çakmanın altında tutulur.

```bash
python blender/acil.py yol /tmp/kare/yol && blender/acil_video.sh /tmp/kare/yol yol   # yol, giris, genis
```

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
| `blender/` | Acil servis sahnesi, dijital ikiz modelleri ve onları üreten betikler |

3B modelleri yeniden üretmek için Blender'ın Python modülünü (`pip install bpy`) kurup `python blender/hospital_twin.py [universite|sehir|ilce]` komutunu çalıştırın. `city_background.py` ve `buildings.py` hastane ekleme ekranındaki bina resimlerinin kaynağıdır. Hızlı deneme için `--hizli` ekleyin.

## Tahmin modeli

Saat saat tahmin, hastanenin o anki durumunu simülasyonda 24 saat ileri çalıştırarak hesaplanır. Acil servisin ilk üç saatinde XGBoost tahminiyle birleştirilir. XGBoost, Elazığ'daki beş hastaneye göre üretilmiş 343.680 satırlık sentetik geçmişle eğitildi. Eğitimde kullanılmayan bölümdeki ortalama mutlak hata:

| Süre | Model | "Şimdiki gibi kalır" varsayımı |
|---|---|---|
| 30 dakika | 3,6 puan | 3,9 puan |
| 1 saat | 4,8 puan | 5,5 puan |
| 2 saat | 6,0 puan | 7,9 puan |
| 3 saat | 6,7 puan | 9,6 puan |

Bu sonuçlar gerçek hastane başarımını kanıtlamaz. Bunun için kurum iş birliği ve gerçek veri gerekir. Yeniden eğitmek için `backend/` içinde `python -m app.train` çalıştırın.

## Kaynaklar

Hastane konumları, Elazığ sokakları ve yakın plan harita karoları: © OpenStreetMap katkıcıları (ODbL). İl sınırları, göl, nehir ve yollar: Natural Earth. Kovancılar Devlet Hastanesi işareti ilçe merkezini gösterir.
