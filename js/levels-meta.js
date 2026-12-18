// Harita için seviye meta verileri (tam içerik data/chNN.json dosyalarındadır).
export const ACTS = [
  { name: 'Birinci perde · Temeller', ids: [1, 2, 3] },
  { name: 'İkinci perde · Yapı taşları', ids: [4, 5, 6, 7] },
  { name: 'Üçüncü perde · Ürünler', ids: [8, 9, 10, 11, 12, 13, 14, 15] },
  { name: 'Final · Yolculuk sürer', ids: [16] },
];
export const LEVELS = [
  { id: 1, t: 'Sıfırdan milyonlara', s: 'Tek sunucudan çok veri merkezli mimariye', b: 'tower' },
  { id: 2, t: 'Kâğıt kalem tahmini', s: 'QPS, depolama ve gecikme hesapları', b: 'abacus' },
  { id: 3, t: 'Mülakat çerçevesi', s: 'Dört adımlı tasarım yöntemi', b: 'compass' },
  { id: 4, t: 'Rate limiter', s: 'Token bucket, pencereler, dağıtık sayaçlar', b: 'gate' },
  { id: 5, t: 'Consistent hashing', s: 'Hash halkası ve sanal düğümler', b: 'ring' },
  { id: 6, t: 'Key-value store', s: 'CAP, quorum, vector clock, gossip', b: 'vault' },
  { id: 7, t: 'Benzersiz ID üretici', s: 'Snowflake ve alternatifleri', b: 'obelisk' },
  { id: 8, t: 'URL kısaltıcı', s: 'Base62, hash ve yönlendirme', b: 'chain' },
  { id: 9, t: 'Web crawler', s: 'BFS, URL frontier, nezaket', b: 'spider' },
  { id: 10, t: 'Bildirim sistemi', s: 'Push, SMS, e-posta ve kuyruklar', b: 'bell' },
  { id: 11, t: 'News feed', s: 'Fanout on write ve read', b: 'stack' },
  { id: 12, t: 'Chat sistemi', s: 'WebSocket, mesaj ID, presence', b: 'twin' },
  { id: 13, t: 'Otomatik tamamlama', s: 'Trie ve top-k önbellekleri', b: 'tree' },
  { id: 14, t: 'Video platformu', s: 'Yükleme, transcoding DAG, CDN', b: 'screen' },
  { id: 15, t: 'Bulut sürücü', s: 'Blok senkronizasyonu ve çakışmalar', b: 'cloud' },
  { id: 16, t: 'Öğrenme sürer', s: 'Gerçek sistemlerden dersler ve final sınavı', b: 'lighthouse' },
];
