# System Design Interactive Game

Sistem tasarımını seviye seviye öğreten, Türkçe ve oyunlaştırılmış bir web sitesi.
Müfredat, "System Design Interview" kitabının 16 bölümünü takip eder; anlatım tamamen kendi cümlelerimizle yazılmıştır, örnekler ve şirket adları kurgudur.

## Neler var

- **3B takımada haritası** (Three.js): her ada bir seviye. Sınavı geçince sıradaki adaya köprü kurulur.
- **Her seviyede dört bölüm:**
  - *Yolculuk*: animasyonlu mimari diyagramlar, benzetmeler ve mini görevler
  - *Görev*: konuya özel interaktif simülasyon
  - *Sınav*: anında geri bildirimli sorular
  - *Kitapçık*: önemli sayılar, mülakat ipuçları, terimler sözlüğü
- **Serbest atölye**: bileşenleri sürükleyip bağlayarak kendi mimarini kur, trafiği büyüt; darboğazları, tek arıza noktalarını, gecikmeyi ve maliyeti canlı izle. 8 görev içerir.
- **İlerleme sistemi**: XP, yıldızlar ve rütbeler. İlerleme tarayıcıda (localStorage) saklanır.
- **Erişilebilirlik**: "Animasyonları azalt" ayarı ve `prefers-reduced-motion` desteği; telefon ve masaüstü uyumlu.

## Çalıştırma

Derleme adımı yok; düz HTML, CSS ve ES modülleri. Modüller `file://` üzerinden yüklenmediği için basit bir yerel sunucu gerekir:

```bash
python3 -m http.server 8765
```

Sonra tarayıcıda `http://localhost:8765/` adresini aç. Three.js `cdn.jsdelivr.net` üzerinden yüklenir, bu yüzden internet bağlantısı gerekir.

## Klasör yapısı

| Yol | İçerik |
| --- | --- |
| `index.html` | Giriş sayfası, üst bar, ayarlar |
| `css/` | `app.css` ana tema; `fx*.css` animasyon ve efekt katmanları |
| `js/main.js` | Yönlendirme (`#harita`, `#seviye-N`, `#atolye`) ve HUD |
| `js/map3d.js`, `js/hero3d.js` | 3B harita ve seviye başlığındaki ada |
| `js/level.js` | Seviye sayfası: Yolculuk, Görev, Sınav, Kitapçık |
| `js/widgets/` | Diyagram ve mini etkileşim bileşenleri |
| `js/levels/chNN.js` | Her seviyenin diyagram ve etkileşim tanımları |
| `js/sims/chNN.js` | Her seviyenin Görev simülasyonu |
| `data/chNN.json` | Her seviyenin kavramları, sınavı, sayıları ve sözlüğü |
| `js/atolye.js`, `js/atolye-sim.js` | Serbest atölye ve trafik simülasyonu |
| `js/fx.js`, `js/state.js`, `js/ui.js` | Efektler, oyuncu ilerlemesi, küçük yardımcılar |
| `PLAN.md` | Tasarım planı |
