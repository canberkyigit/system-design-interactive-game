# System Design Interactive Game — Plan

Kitabın 16 bölümünü, seviye seviye ilerlenen Türkçe ve etkileşimli bir oyuna dönüştürme planı. Kitap kümülatif ilerlediği için oyun da öyle ilerler: bir adanın sınavını geçmeden sonrakine köprü kurulmaz.

## 1. Oyun yapısı

| Perde | Seviyeler | Ne kazanılır |
|---|---|---|
| Temeller | 1 Ölçekleme · 2 Kabaca tahmin · 3 Mülakat çerçevesi | Dil, sayılar, yöntem |
| Yapı taşları | 4 Rate limiter · 5 Consistent hashing · 6 Key-value store · 7 Benzersiz ID | Sonraki tüm tasarımlarda kullanılan parçalar |
| Ürünler | 8 URL kısaltıcı → 15 Bulut sürücü | Yapı taşlarını gerçek ürünlerde birleştirmek |
| Final | 16 Öğrenme sürer | Karma final sınavı + 4 adımlı mülakat simülasyonu |

Her ada (seviye) dört sekmeden oluşur:

1. **Yolculuk**: brifing (hikâye + "önceki adalardan getirdiklerin"), ardından her kavram bir kart. Kartlarda animasyonlu mimari diyagramı (paketler bileşenler arasında adım adım akar, normal ve arıza senaryoları), benzetme ve mini görevler (sıralama, kovalara ayırma, eşleştirme, senaryo sorusu, hesaplayıcı) var. Sonda akışlar ve trade-off arenası.
2. **Görev**: bölüme özel ana simülasyon (aşağıdaki tablo).
3. **Sınav**: senaryo tabanlı 8–12 soru. %60 ve üstü bir sonraki adayı açar.
4. **Kitapçık**: sayılar, mülakat ipuçları, kavram özeti, sözlük.

**İlerleme**: kavram başına 10 XP, mini görev başına 25, görev 100, doğru cevap başına 10, ada fethi 50. Her adada 3 yıldız var: sınavı geçmek, görevi bitirmek, sınavda %90. Toplam 48 yıldız. Rütbeler Stajyer'den Baş Mimar'a kadar gidiyor. Ayarlardan serbest mod (tüm adalar açık) ve azaltılmış animasyon seçilebiliyor.

## 2. Seviye görevleri (simülasyonlar)

| # | Görev |
|---|---|
| 1 | Ölçek Kulesi: trafik 1'den 10M'ye büyür, her darboğazda doğru bileşeni seç (LB, replikasyon, cache, CDN, stateless, çoklu DC, MQ, sharding) |
| 2 | Tahmin turları: QPS ve depolama hesabı, gecikme sayıları sezgisi |
| 3 | 45 dakikalık mülakat simülasyonu: 4 adım, zaman bütçesi, yapılacaklar ve yapılmayacaklar |
| 4 | Token bucket, leaking bucket, pencere algoritmaları: gelen istek dalgalarını doğru parametrelerle süz |
| 5 | Hash halkası: sunucu ekle/çıkar, taşınan anahtarları ve sanal düğümlerin dengeye etkisini gör |
| 6 | N/W/R quorum ayarı, vector clock çatışmaları, gossip ile arıza tespiti |
| 7 | Snowflake ID kurucu (1/41/5/5/12 bit) ve alternatiflerin karşılaştırması |
| 8 | Base62 dönüştürücü, hash + çakışma çözümü, 301 ve 302 yönlendirmeleri |
| 9 | BFS tarayıcı: URL frontier, nezaket kuyrukları, öncelik, tuzaklar |
| 10 | Bildirim boru hattı: kuyruklar, yeniden deneme, tekrarı önleme |
| 11 | Fanout on write ve fanout on read, ünlü (celebrity) problemi |
| 12 | WebSocket sohbeti: mesaj ID'leri, senkronizasyon, presence heartbeat |
| 13 | Trie kur, top-k önbelleği ile otomatik tamamlama |
| 14 | Video yükleme, transcoding DAG, CDN maliyet optimizasyonu |
| 15 | Blok tabanlı senkronizasyon, delta, çakışma çözümü |
| 16 | Final: tüm seviyelerden karma sınav + rastgele bir ürün için 4 adımlı tasarım turu |

## 3. Teknik mimari

- Statik site, derleme adımı yok. Vanilla ES modules, yerelde paketlenmiş Three.js 0.160.
- `js/atolye-sim.js` + `js/atolye.js`: serbest atölyenin simülasyon motoru (DOM'suz, test edilebilir) ve arayüzü.
- `js/map3d.js`: Three.js takımadası (gece okyanusu shader'ı, adaya özel low-poly yapılar, kilitler, işaret ışıkları, fethedilen yolu takip eden veri paketleri, kamera uçuşu).
- `js/level.js`: seviye oynatıcı. `js/widgets/diagram.js`: SVG paket animasyonu motoru. `js/widgets/interact.js`: mini görev türleri.
- İçerik: `data/chNN.json` (kitaptan çıkarılmış Türkçe öğrenme spesifikasyonu), `js/levels/chNN.js` (diyagramlar ve mini görevler), `js/sims/chNN.js` (ana görev).
- Durum: localStorage (yalnızca bu tarayıcıda) ve yeni sürüm yüklendiğinde korunması için claude.hot snapshot.

## 4. Üretim süreci

1. Kitap metni bölümlere ayrıldı. Paralel ajanlar her bölümü satır satır okuyup spec çıkardı: kavramlar, akışlar, sayılar, trade-off'lar, simülasyon kuralları, sınav. Ardından ayrı ajanlar spec'leri kaynak metinle karşılaştırıp doğruluk ve eksik açısından kontrol etti.
2. Motor ve 1. seviye referans olarak elle yazıldı.
3. Seviye 2–16 paralel ajanlarla inşa edildi; her biri tarayıcıda (Playwright) test edildi.
4. QA turu: tüm seviyelerde konsol hatası, mobil (400px) görünüm, cevap anahtarları ve simülasyonun kazanılabilirliği kontrol edildi.

## 5. Serbest atölye (`#atolye`)

Haritadaki karttan ya da üst menüdeki "Atölye" bağlantısından açılır. Kendi mimarini kurduğun bir sandbox:

- **Palet**: DNS, tek sunucu, load balancer, web sunucusu, cache, DB master (her biri bir shard), DB replika, CDN, nesne deposu, oturum deposu, mesaj kuyruğu, worker, log ve metrik. Her bileşenin kapasitesi (QPS) ve aylık maliyeti var.
- **Modlar**: taşı/incele, bağla (geçersiz bağlantıda neyin nereye bağlanabileceğini söyler), arıza çıkar, sil. Geri al, şablonlar, tasarımı kopyala/içe aktar. Tasarım tarayıcıda saklanır.
- **Trafik**: günlük aktif kullanıcı (1K–50M), kullanıcı başına istek, okuma oranı, sayfa başına statik dosya, yazma başına arka plan işi, cache isabet oranı.
- **Canlı simülasyon**: tepe QPS, başarı oranı, istek gecikmesi, sayfa yükleme, maliyet; düğümlerde kullanım çubukları, kenarlarda yük rengine göre akan paketler.
- **Kaos testi**: her bileşen tek tek düşürülür; sistemi çökertenler tuvalde SPOF olarak işaretlenir. DNS ve CDN yönetilen hizmet sayılır (CDN düşerse origin'e geri dönülür).
- **Mimarın notları**: aşırı yük, stateful web katmanı, istek içinde çalışan uzun işler, biriken kuyruk, CDN eksikliği, failover, izleme eksikliği, bağlantısız bileşenler; her biri ilgili seviyeye bağlantı verir.
- **8 görev** (her biri 75 XP): ilk kullanıcılar, tek arıza noktası kalmasın, okuma fırtınası, dünyaya görsel servis et, ağır fotoğraf işleri, yazma seli, kaos maymunu, büyük final (10M kullanıcı, $13.000 bütçe).

Sayılar öğretici, stilize değerlerdir; amaç gerçek ölçüm değil, kitaptaki nedenselliği hissettirmek.

## 6. Sonraki fikirler

- Spaced repetition: yanlış cevaplanan sorular haritada "fırtına" olarak geri gelsin.
- Atölyeye çoklu veri merkezi ve bölge kesintisi senaryosu.
- Ses efektleri ve rozet galerisi.
