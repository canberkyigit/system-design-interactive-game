// Seviye 14: Video platformu — diyagramlar ve mini görevler. Metin içeriği data/ch14.json'dadır.
const N = (id, kind, x, y, label, sub) => ({ id, kind, x, y, label, sub });
const RED = '#ff5d73', GREEN = '#5ee6a8', GOLD = '#ffd166', VIOLET = '#b48cff';

// Yükleme mimarisi (Şekil 14-4 fikri)
const ARCH_NODES = [
  N('c', 'mobile', 90, 260, 'İstemci'), N('lb', 'lb', 250, 80), N('api', 'api', 420, 80, 'API sunucuları'), N('mc', 'cache', 600, 80, 'Metadata cache'), N('mdb', 'db', 800, 80, 'Metadata DB'),
  N('orig', 'storage', 250, 260, 'Original storage'), N('tr', 'worker', 430, 260, 'Transcoding'), N('ts', 'storage', 620, 260, 'Transcoded st.'),
  N('cdn', 'cdn', 250, 440), N('cq', 'queue', 620, 440, 'Completion queue'), N('ch', 'worker', 820, 440, 'Completion handler'),
];
const ARCH_EDGES = [['c', 'lb'], ['lb', 'api'], ['api', 'mc'], ['api', 'mdb'], ['c', 'orig'], ['orig', 'tr'], ['tr', 'ts'], ['ts', 'cdn'], ['tr', 'cq'], ['cq', 'ch'], ['ch', 'mc'], ['ch', 'mdb'], ['c', 'cdn']];
const FLOW_A = { name: 'Flow a: video', steps: [
  { from: 'c', to: 'orig', text: '1. Video, blob storage olan Original storage’a yüklenir.' },
  { from: 'orig', to: 'tr', text: '2. Transcoding sunucuları videoyu çekip dönüştürmeye başlar.' },
  { from: 'tr', to: 'ts', text: '3a. Biten dosyalar Transcoded storage’a gider…' },
  { from: 'ts', to: 'cdn', text: '3a.1. …oradan CDN’e dağıtılır.' },
  { from: 'tr', to: 'cq', text: '3b. Aynı anda "transcoding bitti" olayı Completion queue’ya düşer.' },
  { from: 'cq', to: 'ch', text: '3b.1. Completion handler worker’ları olayları sürekli çeker.' },
  { from: 'ch', to: 'mdb', text: '3b.1.a. Metadata DB güncellenir…' },
  { from: 'ch', to: 'mc', text: '3b.1.b. …ve Metadata cache.' },
  { from: 'api', to: 'c', text: '4. API sunucuları istemciye "video yayına hazır" der.' }] };
const FLOW_B = { name: 'Flow b: metadata', color: GOLD, steps: [
  { from: 'c', to: 'orig', text: 'Dosya yüklenirken…' },
  { from: 'c', to: 'lb', text: '…istemci paralel olarak metadata gönderir: dosya adı, boyut, format…' },
  { from: 'lb', to: 'api', text: 'İstek LB üzerinden API sunucularına ulaşır.' },
  { from: 'api', to: 'mc', text: 'API sunucuları Metadata cache’i…' },
  { from: 'api', to: 'mdb', text: '…ve Metadata DB’yi günceller.' }] };
const FLOW_S = { name: 'İzleme', color: GREEN, steps: [
  { from: 'c', to: 'c', text: 'Kullanıcı oynat’a basar.' },
  { from: 'c', to: 'cdn', text: 'İstemci, seçilen streaming protokolüyle videoyu doğrudan CDN’den ister; API sunucularından geçmez.' },
  { from: 'cdn', to: 'c', text: 'En yakın edge sunucusu videoyu küçük parçalar halinde akıtır; oynatma hemen başlar.' }] };
const ARCH = { nodes: ARCH_NODES, edges: ARCH_EDGES };

const DAG_DIAG = {
  title: 'Transcoding DAG’i',
  nodes: [N('o', 'video', 90, 260, 'Orijinal'), N('v', 'video', 260, 90, 'Video'), N('a', 'generic', 260, 260, 'Ses'), N('m', 'doc', 260, 430, 'Metadata'),
    N('ins', 'search', 470, 60, 'Inspection'), N('enc', 'worker', 470, 165, 'Video encoding'), N('th', 'generic', 470, 270, 'Thumbnail'), N('wm', 'generic', 470, 370, 'Watermark'), N('ae', 'worker', 470, 470, 'Audio encoding'),
    N('as', 'worker', 720, 260, 'Assemble'), N('out', 'storage', 900, 260, 'Encoded video')],
  edges: [['o', 'v'], ['o', 'a'], ['o', 'm'], ['v', 'ins'], ['v', 'enc'], ['v', 'th'], ['v', 'wm'], ['a', 'ae'], ['enc', 'as'], ['ae', 'as'], ['th', 'as'], ['wm', 'as'], { from: 'm', to: 'as', dashed: true }, ['as', 'out']],
  flows: [{ name: 'Paralel görevler', steps: [
    { from: 'o', to: 'v', text: 'Orijinal dosya video, ses ve metadata olarak ayrılır.' },
    { from: 'o', to: 'a', text: 'Ses kolu kendi yoluna…' },
    { from: 'v', to: 'ins', text: 'Inspection: video bozuk mu, kalitesi iyi mi?' },
    { from: 'v', to: 'enc', text: 'Video encoding: farklı çözünürlük, codec ve bitrate’ler — aynı anda.' },
    { from: 'v', to: 'th', text: 'Thumbnail: kullanıcı yükleyebilir ya da sistem üretir.' },
    { from: 'v', to: 'wm', text: 'Watermark: yalnızca isteyen üreticiler için.' },
    { from: 'a', to: 'ae', text: 'Audio encoding paralel ilerler.' },
    { from: 'enc', to: 'as', text: 'Kollar birleşir: Assemble.' },
    { from: 'as', to: 'out', text: 'Çıktı: encoded video. Döngü yok; bağımlılıklar tek yönlü.' }] }],
};

const TA_NODES = [N('orig', 'storage', 110, 400, 'Orijinal video'), N('pre', 'worker', 110, 150, 'Preprocessor'), N('dag', 'node', 330, 150, 'DAG scheduler'), N('rm', 'queue', 550, 150, 'Resource manager'),
  N('tw', 'worker', 780, 150, 'Task workers'), N('tmp', 'storage', 440, 400, 'Temporary storage'), N('enc', 'video', 780, 400, 'Encoded video')];
const TA_EDGES = [['orig', 'pre'], ['pre', 'dag'], ['dag', 'rm'], ['rm', 'tw'], ['tw', 'enc'], ['pre', 'tmp'], ['tw', 'tmp']];
const TA_FLOW = { name: 'Transcoding hattı', steps: [
  { from: 'orig', to: 'pre', text: 'Orijinal video preprocessor’a gelir.' },
  { from: 'pre', to: 'tmp', text: 'GOP’lara böler, DAG’i üretir; GOP ve metadata’yı Temporary storage’a yazar (hata olursa retry için).' },
  { from: 'pre', to: 'dag', text: 'DAG scheduler çizgeyi aşamalara böler…' },
  { from: 'dag', to: 'rm', text: '…ve görevleri resource manager’ın task queue’suna koyar.' },
  { from: 'rm', to: 'tw', text: 'Task scheduler en öncelikli görevi en uygun worker’a verir.' },
  { from: 'tw', to: 'tmp', text: 'Worker ara verileri geçici depoda okur/yazar.' },
  { from: 'tw', to: 'enc', text: 'Çıktı: encoded video (ör. komik_720p.mp4). Geçici veri silinir.' }] };

const PRESIGN = {
  nodes: [N('c', 'mobile', 110, 200, 'İstemci'), N('x', 'user', 110, 430, 'Yetkisiz kişi'), N('api', 'api', 520, 90, 'API sunucuları'), N('orig', 'storage', 820, 330, 'Original storage')],
  edges: [['c', 'api', 'POST /upload'], ['c', 'orig', 'pre-signed URL ile'], { from: 'x', to: 'orig', dashed: true }],
  flows: [
    { name: 'Güvenli yükleme', steps: [
      { from: 'c', to: 'api', text: '1. İstemci API sunucularından yükleme izni ister (POST /upload).' },
      { from: 'api', to: 'c', text: '2. Yanıt: yalnızca belirli bir nesneye erişim izni veren pre-signed URL.' },
      { from: 'c', to: 'orig', text: '3. Video bu URL ile doğrudan Original storage’a yüklenir.' }] },
    { name: 'URL’siz deneme', color: RED, steps: [
      { from: 'x', to: 'orig', text: 'İmzalı URL’si olmayan biri depoya yazmaya çalışır: reddedilir. Doğru kullanıcı, doğru konum.' }] }],
};

const MQ = {
  nodes: [N('o', 'storage', 90, 110, 'Original'), N('q1', 'queue', 250, 110, 'MQ'), N('dl', 'worker', 410, 110, 'Download'), N('q2', 'queue', 570, 110, 'MQ'), N('en', 'worker', 730, 110, 'Encoding'), N('q3', 'queue', 900, 110, 'MQ'),
    N('up', 'worker', 900, 400, 'Upload'), N('q4', 'queue', 730, 400, 'MQ'), N('es', 'storage', 570, 400, 'Encoded st.'), N('cdn', 'cdn', 410, 400)],
  edges: [['o', 'q1'], ['q1', 'dl'], ['dl', 'q2'], ['q2', 'en'], ['en', 'q3'], ['q3', 'up'], ['up', 'q4'], ['q4', 'es'], ['es', 'cdn']],
  flows: [
    { name: 'Kuyruklu (gevşek bağ)', color: GREEN, steps: [
      { from: 'o', to: 'q1', text: 'Segment olayları kuyruğa düşer.' },
      { from: 'q1', to: 'dl', text: 'Download modülü kuyruktan alıp indirir.' },
      { from: 'dl', to: 'q2', text: 'Çıktı bir kuyruğa yazılır…' },
      { from: 'q2', to: 'en', text: '…Encoding modülü kimseyi beklemeden kuyruktaki işleri paralel tüketir.' },
      { from: 'en', to: 'q3', text: 'Encode edilen parçalar sıradaki kuyruğa.' },
      { from: 'q3', to: 'up', text: 'Upload modülü kendi hızında alır.' },
      { from: 'up', to: 'q4', text: 'Yine kuyruk…' },
      { from: 'q4', to: 'es', text: 'Encoded storage’a yazılır.' },
      { from: 'es', to: 'cdn', text: 'Ve CDN’e yüklenir. Her modül bağımsız ölçeklenir.' }] },
    { name: 'Kuyruksuz (sıkı bağ)', color: RED, steps: [
      { from: 'dl', to: 'dl', text: 'Kuyruk yoksa encoding modülü download’ın çıktısını beklemek zorunda.' },
      { from: 'dl', to: 'en', text: 'Her adım bir öncekinin bitmesine bağlı: paralellik zor, bir modül yavaşlarsa hepsi bekler.' }] }],
};

export default {
  diagrams: {
    intro: { title: 'Kareflix: yükleme ve izleme mimarisi', ...ARCH, flows: [FLOW_A, FLOW_B, FLOW_S] },
    'leverage-cloud': {
      nodes: [N('api', 'api', 150, 260, 'Bizim sistem'), N('blob', 'storage', 530, 110, 'Blob storage', 'bulut servisi'), N('cdn', 'cdn', 530, 410, 'CDN', 'bulut servisi'), N('u', 'user', 870, 410, 'İzleyiciler')],
      edges: [['api', 'blob'], ['api', 'cdn'], ['cdn', 'u']],
      flows: [{ name: 'Hazır servisleri kullan', steps: [
        { from: 'api', to: 'blob', text: 'Kaynak videolar için "blob storage kullanırız" demek mülakatta yeterli; iç detayı anlatmak gereksiz.' },
        { from: 'api', to: 'cdn', text: 'Ölçekli bir CDN kurmak son derece karmaşık ve pahalı: hazırını kiralarız.' },
        { from: 'cdn', to: 'u', text: 'Dev şirketler bile çoğu zaman bulut ve harici CDN kullanır. Doğru teknolojiyi seçmek önemli.' }] }],
    },
    'high-level-components': {
      nodes: [N('c', 'mobile', 110, 260, 'İstemci', 'PC · mobil · TV'), N('cdn', 'cdn', 520, 110, 'CDN', 'videolar'), N('api', 'api', 520, 410, 'API sunucuları', 'geri kalan her şey')],
      edges: [['c', 'cdn', 'oynat'], ['c', 'api']],
      flows: [
        { name: 'Oynat', color: GREEN, steps: [{ from: 'c', to: 'cdn', text: 'Videolar CDN’de durur; oynat’a basınca akış CDN’den gelir.' }, { from: 'cdn', to: 'c', text: 'Parça parça stream.' }] },
        { name: 'Diğer her şey', steps: [
          { from: 'c', to: 'api', text: 'Feed önerisi, yükleme URL’si üretme…' },
          { from: 'c', to: 'api', text: '…metadata DB ve cache güncelleme, kayıt olma: hepsi API sunucularından.' }] }],
    },
    'upload-components': { ...ARCH, flows: [{ name: 'Bileşen turu', steps: [
      { from: 'c', to: 'lb', text: 'Load balancer istekleri API sunucularına eşit dağıtır.' },
      { from: 'lb', to: 'api', text: 'Video streaming hariç tüm istekler API sunucularından geçer.' },
      { from: 'api', to: 'mdb', text: 'Metadata DB: performans ve erişilebilirlik için shard’lanmış ve replikalı.' },
      { from: 'api', to: 'mc', text: 'Metadata cache: video metadata’sı ve kullanıcı nesneleri bellekte.' },
      { from: 'c', to: 'orig', text: 'Original storage: orijinal videolar için blob storage.' },
      { from: 'orig', to: 'tr', text: 'Transcoding (encoding): videoyu farklı cihaz ve bant genişliklerine uygun formatlara çevirir.' },
      { from: 'tr', to: 'ts', text: 'Transcoded storage: dönüştürülmüş dosyalar için ikinci blob storage.' },
      { from: 'ts', to: 'cdn', text: 'CDN videoları önbelleğe alır ve oynatırken akıtır.' },
      { from: 'tr', to: 'cq', text: 'Completion queue: "dönüştürme bitti" olaylarını tutan mesaj kuyruğu.' },
      { from: 'cq', to: 'ch', text: 'Completion handler: olayları çekip metadata cache ve DB’yi güncelleyen worker’lar.' }] }] },
    'upload-flow-parallel': { ...ARCH, flows: [FLOW_A, FLOW_B] },
    'streaming-vs-download': {
      nodes: [N('c', 'mobile', 140, 260, 'Cihazın'), N('cdn', 'cdn', 820, 260, 'En yakın edge')],
      edges: [['cdn', 'c']],
      flows: [
        { name: 'İndirme', color: RED, steps: [
          { from: 'cdn', to: 'c', text: 'Dosyanın tamamı cihaza kopyalanıyor… (yüzlerce MB)' },
          { from: 'c', to: 'c', text: 'İzleme ancak indirme bitince başlayabilir.' }] },
        { name: 'Streaming', color: GREEN, steps: [
          { from: 'cdn', to: 'c', text: 'Parça 1 geldi: oynatma hemen başlar.' },
          { from: 'cdn', to: 'c', text: 'Parça 2 sen izlerken gelir…' },
          { from: 'cdn', to: 'c', text: 'Parça 3… Cihaz bir seferde az veri yükler, akış kesintisiz sürer.' }] }],
    },
    'video-transcoding': {
      nodes: [N('raw', 'video', 110, 260, 'Ham video', 'devasa'), N('t', 'worker', 400, 260, 'Transcoding'), N('a', 'video', 700, 65, '360p'), N('b', 'video', 700, 190, '720p'), N('c', 'video', 700, 320, '1080p'), N('d', 'video', 700, 445, '4k'),
        N('slow', 'mobile', 900, 65, 'Yavaş ağ'), N('fast', 'browser', 900, 445, 'Hızlı ağ')],
      edges: [['raw', 't'], ['t', 'a'], ['t', 'b'], ['t', 'c'], ['t', 'd'], ['a', 'slow'], ['d', 'fast']],
      flows: [{ name: 'Neden transcode?', steps: [
        { from: 'raw', to: 't', text: 'Bir saatlik 60 fps HD ham video birkaç yüz GB tutabilir.' },
        { from: 't', to: 'a', text: 'Farklı çözünürlük ve bitrate’ler üretilir. Bitrate ↑ = kalite ↑ ama işlem gücü ve bant ↑.' },
        { from: 't', to: 'd', text: 'Her cihaz/tarayıcı her formatı desteklemez: uyumlu formatlar şart.' },
        { from: 'a', to: 'slow', text: 'Bant genişliği düşük kullanıcıya düşük çözünürlük…' },
        { from: 'd', to: 'fast', text: '…yüksek bant genişliğine yüksek çözünürlük. Ağ değişirse kalite otomatik/elle değişir.' }] }],
    },
    'dag-model': DAG_DIAG,
    'transcoding-architecture': { nodes: TA_NODES, edges: TA_EDGES, flows: [TA_FLOW] },
    'preprocessor-gop': {
      nodes: [N('v', 'video', 100, 260, 'Video'), N('pre', 'worker', 360, 260, 'Preprocessor'), N('g1', 'video', 640, 90, 'GOP 1', '~birkaç sn'), N('g2', 'video', 640, 260, 'GOP 2'), N('g3', 'video', 640, 430, 'GOP 3'),
        N('tmp', 'storage', 360, 440, 'Temporary storage'), N('dag', 'node', 890, 260, 'DAG', 'config’ten')],
      edges: [['v', 'pre'], ['pre', 'g1'], ['pre', 'g2'], ['pre', 'g3'], ['pre', 'tmp'], ['pre', 'dag']],
      flows: [{ name: 'Preprocessor’un 4 işi', steps: [
        { from: 'v', to: 'pre', text: 'Video gelir. Eski bir istemci bölemediyse bütün halinde gelir.' },
        { from: 'pre', to: 'g1', text: '1–2. GOP hizasında bölme: her GOP belirli sırada karelerden oluşan, tek başına oynatılabilir bir parça.' },
        { from: 'pre', to: 'g3', text: 'Bölemeyen eski istemcilerin işi burada, sunucuda yapılır.' },
        { from: 'pre', to: 'dag', text: '3. Geliştiricilerin yazdığı config dosyalarından DAG üretilir (ör. Download → Transcode).' },
        { from: 'pre', to: 'tmp', text: '4. GOP’lar ve metadata geçici depoya yazılır: encoding başarısız olursa retry buradan.' }] }],
    },
    'dag-scheduler': {
      groups: [{ label: 'Stage 1', x: 240, y: 30, w: 180, h: 460 }, { label: 'Stage 2', x: 480, y: 10, w: 200, h: 400 }],
      nodes: [N('dag', 'node', 100, 260, 'DAG'), N('v', 'video', 330, 110, 'Video'), N('a', 'generic', 330, 260, 'Ses'), N('m', 'doc', 330, 410, 'Metadata'),
        N('e', 'worker', 580, 80, 'Video encoding'), N('t', 'generic', 580, 200, 'Thumbnail'), N('ae', 'worker', 580, 330, 'Audio enc.'), N('tq', 'queue', 870, 260, 'Task queue')],
      edges: [['dag', 'v'], ['dag', 'a'], ['dag', 'm'], ['v', 'e'], ['v', 't'], ['a', 'ae'], ['e', 'tq'], ['t', 'tq'], ['ae', 'tq']],
      flows: [{ name: 'Aşamalara bölme', steps: [
        { from: 'dag', to: 'v', text: 'Stage 1: orijinal video → video, ses ve metadata.' },
        { from: 'dag', to: 'a', text: 'Aynı aşamadaki görevler paralel çalışabilir.' },
        { from: 'v', to: 'e', text: 'Stage 2: video kolu → video encoding…' },
        { from: 'v', to: 't', text: '…ve thumbnail.' },
        { from: 'a', to: 'ae', text: 'Ses kolu → audio encoding.' },
        { from: 'e', to: 'tq', text: 'Görevler resource manager’ın task queue’suna konur.' }] }],
    },
    'resource-manager': {
      nodes: [N('tq', 'queue', 110, 100, 'Task queue', 'öncelik'), N('wq', 'queue', 110, 260, 'Worker queue', 'kullanım oranı'), N('rq', 'queue', 110, 420, 'Running queue'),
        N('ts', 'clock', 470, 260, 'Task scheduler'), N('w', 'worker', 830, 260, 'Encoder-B', '%20 dolu')],
      edges: [['tq', 'ts'], ['wq', 'ts'], ['ts', 'rq'], ['ts', 'w']],
      flows: [{ name: '5 adım', steps: [
        { from: 'tq', to: 'ts', text: '1. En yüksek öncelikli görev alınır: encode_1080p (p5).' },
        { from: 'wq', to: 'ts', text: '2. En uygun worker seçilir: Encoder-B (%20 dolu, Encoder-A %80).' },
        { from: 'ts', to: 'w', text: '3. Seçilen worker’a görevi çalıştırması söylenir.' },
        { from: 'ts', to: 'rq', text: '4. Görev/worker eşleşmesi running queue’ya yazılır.' },
        { from: 'w', to: 'ts', text: '5. İş bitince kayıt running queue’dan silinir.' }] }],
    },
    'task-workers-temp-storage': {
      nodes: [N('rm', 'queue', 170, 230, 'Resource manager'), N('wm', 'worker', 520, 60, 'Watermark'), N('en', 'worker', 520, 175, 'Encoder'), N('th', 'worker', 520, 290, 'Thumbnail'), N('mg', 'worker', 520, 405, 'Merger'),
        N('mem', 'cache', 860, 120, 'Bellek', 'metadata'), N('blob', 'storage', 860, 370, 'Blob storage', 'video / ses')],
      edges: [['rm', 'wm'], ['rm', 'en'], ['rm', 'th'], ['rm', 'mg'], ['en', 'mem'], ['en', 'blob'], ['mg', 'blob']],
      flows: [{ name: 'Uzman worker’lar', steps: [
        { from: 'rm', to: 'en', text: 'Farklı worker’lar farklı görevleri çalıştırır: encoding görevi Encoder’a.' },
        { from: 'en', to: 'mem', text: 'Metadata küçük ve sık okunur: bellekte cache’lenir.' },
        { from: 'en', to: 'blob', text: 'Video/ses verisi büyük: blob storage’a.' },
        { from: 'rm', to: 'mg', text: 'Merger parçaları birleştirir.' },
        { from: 'mg', to: 'blob', text: 'İşlem bitince geçici veriler serbest bırakılır.' }] }],
    },
    'parallel-gop-upload': {
      nodes: [N('c', 'mobile', 110, 260, 'İstemci', 'GOP’lara böler'), N('g1', 'video', 470, 90, 'GOP 1'), N('g2', 'video', 470, 260, 'GOP 2'), N('g3', 'video', 470, 430, 'GOP 3'), N('o', 'storage', 840, 260, 'Original storage')],
      edges: [['c', 'g1'], ['c', 'g2'], ['c', 'g3'], ['g1', 'o'], ['g2', 'o'], ['g3', 'o']],
      flows: [
        { name: 'Paralel yükleme', color: GREEN, steps: [
          { from: 'c', to: 'g1', text: 'Bölme işi istemcide yapılır: video GOP hizasında parçalara ayrılır.' },
          { from: 'g1', to: 'o', text: 'Parçalar aynı anda yüklenir…' },
          { from: 'g2', to: 'o', text: '…hız artar.' },
          { from: 'g3', to: 'o', text: 'Hepsi depoya ulaştı.' }] },
        { name: 'Bağlantı koptu', color: RED, steps: [
          { from: 'g2', to: 'o', text: 'GOP 2 yüklenirken bağlantı koptu!' },
          { from: 'c', to: 'g2', text: 'Yalnızca GOP 2 yeniden gönderilir; yükleme kaldığı yerden sürer (resumable).' },
          { from: 'g2', to: 'o', text: 'Tamam. Bütün dosyayı baştan yüklemek gerekmedi.' }] }],
    },
    'upload-centers': {
      nodes: [N('na', 'user', 100, 110, 'K. Amerika'), N('as', 'user', 100, 410, 'Asya'), N('c1', 'cdn', 470, 110, 'Upload center', 'K. Amerika'), N('c2', 'cdn', 470, 410, 'Upload center', 'Asya'), N('o', 'storage', 840, 260, 'Merkezi depo')],
      edges: [['na', 'c1'], ['as', 'c2'], ['c1', 'o'], ['c2', 'o']],
      flows: [{ name: 'Yakına yükle', steps: [
        { from: 'na', to: 'c1', text: 'Amerika’daki üretici en yakın upload center’a yükler.' },
        { from: 'as', to: 'c2', text: 'Asya’daki üretici kendi bölgesindekine. Kısa mesafe = hızlı yükleme.' },
        { from: 'c1', to: 'o', text: 'Upload center olarak CDN kullanılır.' }] }],
    },
    'message-queue-decoupling': MQ,
    'pre-signed-url': PRESIGN,
    'video-protection': {
      nodes: [N('v', 'video', 110, 260, 'Telifli video'), N('drm', 'lock', 480, 80, 'DRM'), N('aes', 'lock', 480, 260, 'AES şifreleme'), N('wm', 'doc', 480, 440, 'Görsel filigran'), N('p', 'browser', 860, 260, 'Oynatıcı')],
      edges: [['v', 'drm'], ['v', 'aes'], ['v', 'wm'], ['drm', 'p'], ['aes', 'p'], ['wm', 'p']],
      flows: [{ name: 'Üç koruma', steps: [
        { from: 'v', to: 'drm', text: 'DRM sistemleri: büyük platformların lisans/anahtar altyapıları.' },
        { from: 'v', to: 'aes', text: 'AES ile şifrele + yetkilendirme politikası…' },
        { from: 'aes', to: 'p', text: '…oynatırken çözülür; yalnızca yetkili kullanıcı izler.' },
        { from: 'wm', to: 'p', text: 'Görsel filigran: videonun üstünde logo ya da şirket adı.' }] }],
    },
    'long-tail-cost': {
      nodes: [N('u', 'user', 100, 260, 'İzleyiciler'), N('cdn', 'cdn', 480, 100, 'CDN', 'popüler az sayıda video'), N('vs', 'server', 480, 420, 'Video sunucuları', 'uzun kuyruk'), N('isp', 'cloud', 860, 100, 'Kendi CDN + ISP', 'çok büyük ölçek')],
      edges: [['u', 'cdn'], ['u', 'vs'], { from: 'cdn', to: 'isp', dashed: true }],
      flows: [{ name: 'Popülerliğe göre sun', steps: [
        { from: 'u', to: 'cdn', text: 'Az sayıda video çok izlenir: onlar CDN’den.' },
        { from: 'u', to: 'vs', text: 'Çoğu videonun izleyicisi az ya da hiç: yüksek kapasiteli video sunucularından.' },
        { from: 'vs', to: 'vs', text: 'Az popülere daha az encoded versiyon; kısa videolar istek gelince encode edilir.' },
        { from: 'cdn', to: 'cdn', text: 'Sadece bir bölgede popüler olan video diğer bölgelere dağıtılmaz.' },
        { from: 'cdn', to: 'isp', text: 'Çok büyük ölçekte: kendi CDN’ini kur, ISP’lerle ortaklık yap. Önce tarihsel izleme örüntüsünü analiz et!' }] }],
    },
    'error-handling': {
      nodes: [N('c', 'mobile', 100, 260, 'İstemci'), N('api', 'api', 340, 260, 'API sunucuları'), N('rm', 'queue', 600, 260, 'Resource manager'), N('w1', 'worker', 880, 100, 'Worker 1'), N('w2', 'worker', 880, 420, 'Worker 2')],
      edges: [['c', 'api'], ['api', 'rm'], ['rm', 'w1'], ['rm', 'w2']],
      flows: [
        { name: 'Kurtarılabilir', color: GOLD, steps: [
          { from: 'rm', to: 'w1', text: 'Bir segment transcode edilemedi: birkaç kez yeniden denenir.' },
          { from: 'w1', to: 'w1', text: 'Worker 1 çöktü!' },
          { from: 'rm', to: 'w2', text: 'Görev yeni bir worker’da tekrar denenir.' },
          { from: 'api', to: 'c', text: 'Sürekli başarısızsa ve kurtarılamaz sayılırsa uygun hata kodu döner.' }] },
        { name: 'Kurtarılamaz', color: RED, steps: [
          { from: 'rm', to: 'rm', text: 'Video formatı bozuk (malformed): retry anlamsız.' },
          { from: 'rm', to: 'w1', text: 'Bu videoya ait çalışan tüm görevler durdurulur.' },
          { from: 'api', to: 'c', text: 'İstemciye uygun hata kodu döner.' }] }],
    },
    'wrap-up-extras': {
      nodes: [N('lb', 'lb', 110, 260), N('a1', 'api', 440, 90, 'API 1'), N('a2', 'api', 440, 260, 'API 2'), N('a3', 'api', 440, 430, 'API 3'), N('db', 'db', 820, 260, 'Metadata DB', 'replika + shard')],
      edges: [['lb', 'a1'], ['lb', 'a2'], ['lb', 'a3'], ['a1', 'db'], ['a2', 'db'], ['a3', 'db']],
      flows: [{ name: 'Ölçekleme', steps: [
        { from: 'lb', to: 'a1', text: 'API sunucuları stateless: yatayda kolayca çoğaltılır.' },
        { from: 'lb', to: 'a3', text: 'Biri düşerse istek diğerine gider.' },
        { from: 'a2', to: 'db', text: 'Veritabanı: replikasyon ve sharding ile ölçeklenir.' }] }],
    },
    'flow:0': { ...ARCH, flows: [FLOW_A] },
    'flow:1': { ...ARCH, flows: [FLOW_B] },
    'flow:2': { ...ARCH, flows: [FLOW_S] },
    'flow:3': { nodes: TA_NODES, edges: TA_EDGES, flows: [TA_FLOW] },
    'flow:4': PRESIGN,
    'flow:5': MQ,
  },

  interactions: [
    { id: 'scope', after: 'scope-video-platform', type: 'buckets', title: 'Kapsamı daralt', q: 'Mülakatçıyla anlaştıktan sonra hangi konu kapsamda?', buckets: ['Kapsamda', 'Kapsam dışı'],
      items: [{ text: 'Video yükleme', bucket: 0 }, { text: 'Video izleme', bucket: 0 }, { text: 'Smart TV istemcisi', bucket: 0 }, { text: 'Şifreleme', bucket: 0 },
        { text: 'Yorum ve beğeni', bucket: 1 }, { text: 'Oynatma listesine kaydetme', bucket: 1 }, { text: 'Kanala abone olma', bucket: 1 }],
      explain: 'Odak: yükleme + izleme. İstemciler: mobil, web, smart TV; 5M DAU, 30 dk/gün, uluslararası kitle, en fazla 1 GB video, şifreleme gerekli.' },
    { id: 'est', after: 'video-estimation', type: 'custom', title: 'Fatura hesaplayıcı', q: 'Önce tahmin et: varsayılan değerlerle günlük CDN maliyeti ne kadar? Sonra sürgülerle doğrula.',
      mount(el, api) {
        el.innerHTML = `<div class="pool" id="c14e-g"></div>
          <div id="c14e-calc" hidden><div class="sliders">
          <label>DAU (milyon) <b id="c14e-dv"></b><input id="c14e-d" type="range" min="1" max="20" value="5"></label>
          <label>Yükleyen oranı <b id="c14e-uv"></b><input id="c14e-u" type="range" min="1" max="30" value="10"></label>
          <label>Video boyutu (MB) <b id="c14e-sv"></b><input id="c14e-s" type="range" min="50" max="1000" step="50" value="300"></label>
          <label>Kişi başı izleme / gün <b id="c14e-wv"></b><input id="c14e-w" type="range" min="1" max="20" value="5"></label>
          <label>CDN fiyatı ($/GB) <b id="c14e-pv"></b><input id="c14e-p" type="range" min="0.005" max="0.08" step="0.005" value="0.02"></label>
          <label>Sadece en popüler %X CDN’den (önizleme) <b id="c14e-kv"></b><input id="c14e-k" type="range" min="5" max="100" step="5" value="100"></label></div>
          <div class="simhud" id="c14e-out"></div></div>`;
        const $ = s => el.querySelector(s);
        const f = n => '$' + Math.round(n).toLocaleString('tr-TR');
        ['$15.000', '$50.000', '$150.000', '$1.500.000'].forEach((t, i) => { const b = document.createElement('button'); b.className = 'token'; b.textContent = t;
          b.onclick = () => { if (i === 2) { b.classList.add('right'); $('#c14e-calc').hidden = false; draw(); api.solved('5M × 5 izleme × 0,3 GB × $0,02 = $150.000 / gün. Üstelik sadece streaming’i saydık!'); } else { b.classList.add('wrong'); api.fail('İpucu: 5M kullanıcı × 5 video × 0,3 GB = 7,5M GB; GB başına $0,02.'); } }; $('#c14e-g').append(b); });
        const draw = () => {
          const d = +$('#c14e-d').value * 1e6, u = +$('#c14e-u').value / 100, s = +$('#c14e-s').value, w = +$('#c14e-w').value, p = +$('#c14e-p').value, k = +$('#c14e-k').value / 100;
          $('#c14e-dv').textContent = $('#c14e-d').value + 'M'; $('#c14e-uv').textContent = '%' + Math.round(u * 100); $('#c14e-sv').textContent = s; $('#c14e-wv').textContent = w; $('#c14e-pv').textContent = p.toFixed(3); $('#c14e-kv').textContent = '%' + Math.round(k * 100);
          const store = d * u * s / 1e6, cdn = d * w * s / 1000 * p;
          // Zipf (s=1) varsayımıyla ilk %k videonun aldığı izlenme payı (1000 videoluk örnek katalog)
          const H = n => { let h = 0; for (let i = 1; i <= n; i++) h += 1 / i; return h; }; const share = H(Math.max(1, Math.round(1000 * k))) / H(1000);
          const lt = cdn * share + d * w * s / 1000 * (1 - share) * 0.005;
          $('#c14e-out').innerHTML = '';
          [['Günlük depolama', store.toFixed(1).replace('.', ',') + ' TB'], ['Günlük CDN', f(cdn)], ['Long-tail önizleme', f(lt)]].forEach(([a, b]) => { const x = document.createElement('div'); x.className = 'stat'; const sm = document.createElement('small'); sm.textContent = a; const bb = document.createElement('b'); bb.textContent = b; x.append(sm, bb); $('#c14e-out').append(x); });
        };
        el.querySelectorAll('input[type=range]').forEach(r => r.oninput = draw);
      } },
    { id: 'hl', after: 'high-level-components', type: 'buckets', title: 'Kim yapar?', q: 'Her işi doğru bileşene yerleştir.', buckets: ['CDN', 'API sunucuları'],
      items: [{ text: 'Video izleme akışı', bucket: 0 }, { text: 'Transcode edilmiş videoları önbelleğe alma', bucket: 0 }, { text: 'En yakın edge’den yayın', bucket: 0 },
        { text: 'Öneri feed’i', bucket: 1 }, { text: 'Yükleme URL’si üretme', bucket: 1 }, { text: 'Metadata DB/cache güncelleme', bucket: 1 }, { text: 'Kullanıcı kaydı', bucket: 1 }],
      explain: 'Video akışı CDN’den gelir; geri kalan her şey API sunucularından geçer.' },
    { id: 'cloud', after: 'leverage-cloud', type: 'choice', title: 'Mülakat stratejisi', q: 'Mülakatçı "blob storage’ı nasıl tasarlardın?" diye sormadı. Ne yaparsın?',
      options: ['Blob storage’ın iç tasarımını 15 dakika anlatırım', '"Kaynak videolar için blob storage kullanırız" der, asıl akışlara odaklanırım', 'CDN’i sıfırdan tasarlarım', 'Bulut servislerini yasaklarım'], answer: 1,
      explain: 'Kısıtlı sürede doğru teknolojiyi seçmek, iç detayını anlatmaktan önemlidir. Ölçekli CDN/blob storage kurmak çok karmaşık ve pahalıdır.' },
    { id: 'slots', after: 'upload-flow-parallel', type: 'custom', title: 'Paralel akışı diz', q: 'Bir karta dokun, sonra yerleştirmek istediğin yuvaya dokun. 3. ve 4. satırda iki paralel yuva var.',
      mount(el, api) {
        const CARDS = ['Video Original storage’a yüklenir', 'Transcoding sunucuları videoyu çekip dönüştürür', 'Dönüştürülmüş videolar Transcoded storage’a gider', 'Tamamlanma olayı Completion queue’ya konur',
          'Transcoded videolar CDN’e dağıtılır', 'Completion handler olayı çeker, metadata DB + cache’i günceller', 'API sunucuları istemciye "yayına hazır" der'];
        const SLOTS = [[0], [1], [2, 3], [4, 5], [6]]; // kabul edilen kart(lar): satır 3'te 2 ve 3 her iki yuvaya, satır 4'te 4 ve 5
        const LBL = ['1', '2', '3a', '3b', '3a.1', '3b.1', '4'];
        const place = new Array(7).fill(null); let sel = null;
        el.innerHTML = `<div class="pool" id="c14s-pool"></div><div id="c14s-rows" style="display:grid;gap:6px;margin-top:10px"></div><div class="simctl"><button class="primary" id="c14s-chk">Kontrol et</button></div>
          <div id="c14s-q" hidden><p><b>Son soru:</b> Metadata isteği (Flow b) ne zaman gönderilir?</p><div class="pool" id="c14s-o"></div></div>`;
        const $ = s => el.querySelector(s);
        const order = [4, 0, 6, 2, 5, 1, 3];
        const draw = () => {
          const pool = $('#c14s-pool'); pool.innerHTML = '';
          order.filter(i => !place.includes(i)).forEach(i => { const b = document.createElement('button'); b.className = 'token' + (sel === i ? ' sel' : ''); b.textContent = CARDS[i]; b.onclick = () => { sel = sel === i ? null : i; draw(); }; pool.append(b); });
          const rows = $('#c14s-rows'); rows.innerHTML = ''; let si = 0;
          SLOTS.forEach(r => {
            const row = document.createElement('div'); row.style.cssText = 'display:grid;gap:6px;grid-template-columns:repeat(' + r.length + ',minmax(0,1fr))';
            r.forEach(() => { const k = si++; const b = document.createElement('button'); b.className = 'token'; b.style.minHeight = '44px'; b.style.textAlign = 'left';
              b.textContent = `${LBL[k]} · ` + (place[k] != null ? CARDS[place[k]] : '— boş yuva —');
              b.onclick = () => { if (sel != null) { const old = place.indexOf(sel); if (old >= 0) place[old] = null; place[k] = sel; sel = null; } else if (place[k] != null) place[k] = null; draw(); };
              row.append(b); });
            rows.append(row);
          });
        };
        draw();
        $('#c14s-chk').onclick = () => {
          if (place.includes(null)) return api.fail('Önce tüm yuvaları doldur.');
          if (!place.every((c, k) => c === k)) return api.fail('Hâlâ hatalı yuva var. İpucu: 3a dosyanın yolu (depolama → CDN), 3b olayın yolu (kuyruk → handler).');
          $('#c14s-q').hidden = false; const o = $('#c14s-o'); o.innerHTML = '';
          ['Transcoding bittikten sonra', 'Dosya yüklenirken, paralel olarak', 'İstemciye "hazır" denildikten sonra'].forEach((t, i) => { const b = document.createElement('button'); b.className = 'token'; b.textContent = t;
            b.onclick = () => { if (i === 1) { b.classList.add('right'); api.solved('İki süreç paralel: dosya yüklenirken metadata da API sunucuları üzerinden cache + DB’ye yazılır; 3a ve 3b de aynı anda yürür.'); } else { b.classList.add('wrong'); api.fail('Flow b, Flow a’yı beklemez.'); } }; o.append(b); });
        };
      } },
    { id: 'stream', after: 'streaming-vs-download', type: 'choice', title: 'Senaryo', q: '300 MB’lık videoya bastın ve görüntü bir saniyede geldi. Ne oldu?',
      options: ['Tüm dosya bir saniyede indirildi', 'Streaming: cihaz az miktarda veriyle oynatmaya başladı, kalan parçalar izlerken geliyor', 'Video API sunucusundan geldi', 'Video önceden cihazdaydı'], answer: 1,
      explain: 'Downloading tüm dosyayı kopyalar; streaming küçük parçaları sürekli alır. Parçalar en yakın CDN edge sunucusundan gelir.' },
    { id: 'proto', after: 'streaming-protocols', type: 'match', title: 'Protokol eşleştir', q: 'Kısaltmayı açılımıyla eşleştir (isim ezberi şart değil; protokolün encoding ve oynatıcı desteği önemli).',
      pairs: [['MPEG-DASH', 'Dynamic Adaptive Streaming over HTTP'], ['HLS', 'HTTP Live Streaming'], ['HDS', 'HTTP Dynamic Streaming']],
      explain: 'Farklı protokoller farklı encoding ve oynatıcıları destekler; kullanım durumuna göre seçilir.' },
    { id: 'trans', after: 'video-transcoding', type: 'choice', title: 'Hangisi değil?', q: 'Hangisi video transcoding’in bölümde sayılan sebeplerinden biri DEĞİLDİR?',
      options: ['Ham video çok yer kaplar', 'Cihazlar sadece belirli formatları destekler', 'Bant genişliğine göre farklı çözünürlük sunmak', 'Videoyu izleyicisi olmadığında otomatik silmek'], answer: 3,
      explain: 'Ağ koşulu değişince kaliteyi değiştirebilmek de bir sebep. Otomatik silme ise bölümde yok.' },
    { id: 'cc', after: 'container-codec', type: 'buckets', title: 'Kap mı, codec mi?', q: 'Her öğeyi doğru kutuya koy.', buckets: ['Container', 'Codec'],
      items: [{ text: '.mp4', bucket: 0 }, { text: '.mov', bucket: 0 }, { text: '.avi', bucket: 0 }, { text: 'H.264', bucket: 1 }, { text: 'VP9', bucket: 1 }, { text: 'HEVC', bucket: 1 }],
      explain: 'Container video, ses ve metadata’yı taşıyan sepet (uzantıdan anlaşılır); codec ise kaliteyi koruyup boyutu küçülten sıkıştırma algoritması.' },
    { id: 'dag', after: 'dag-model', type: 'choice', title: 'Neden DAG?', q: 'Transcoding hattını DAG ile tanımlamanın iki kazancı nedir?',
      options: ['Esneklik ve paralellik', 'Daha az depolama ve daha ucuz CDN', 'Şifreleme ve DRM', 'Döngülü yeniden işlem'], answer: 0,
      explain: 'Her üretici farklı görevler isteyebilir (watermark, kendi thumbnail’i…); bağımsız düğümler paralel çalışır. Döngü olmadığı için bağımlılıklar tek yönlüdür.' },
    { id: 'arch', after: 'transcoding-architecture', type: 'order', title: 'Hattı diz', q: 'Transcoding mimarisindeki ana akışı sırala.',
      items: ['Preprocessor', 'DAG scheduler', 'Resource manager', 'Task workers', 'Encoded video'],
      explain: 'Temporary storage bu akışın yan deposudur: preprocessor ve worker’lar ara verileri orada tutar.' },
    { id: 'gop', after: 'preprocessor-gop', type: 'choice', title: 'GOP nedir?', q: 'Preprocessor’ın ürettiği GOP için hangisi doğru?',
      options: ['Tek bir kare', 'Belirli sırada dizilmiş, tek başına oynatılabilen birkaç saniyelik kare grubu', 'Videonun ses kanalı', 'Bir codec türü'], answer: 1,
      explain: 'Preprocessor’ın 4 işi: GOP’a bölmek, bölemeyen eski istemciler için bölmek, config’ten DAG üretmek, GOP + metadata’yı temporary storage’da cache’lemek.' },
    { id: 'stages', after: 'dag-scheduler', type: 'buckets', title: 'Hangi aşama?', q: 'DAG scheduler örneğinde görevleri aşamalara yerleştir.', buckets: ['Stage 1', 'Stage 2'],
      items: [{ text: 'Video ayırma', bucket: 0 }, { text: 'Ses ayırma', bucket: 0 }, { text: 'Metadata ayırma', bucket: 0 }, { text: 'Video encoding', bucket: 1 }, { text: 'Thumbnail', bucket: 1 }, { text: 'Audio encoding', bucket: 1 }],
      explain: 'Aşamalar task queue’ya sırayla konur; aynı aşamadaki görevler paralel çalışabilir.' },
    { id: 'rm', after: 'resource-manager', type: 'custom', title: 'Task scheduler sensin', q: 'Kuyrukların durumu aşağıda. Her adımda scheduler’ın ne yapacağını seç.',
      mount(el, api) {
        const state = () => `Task queue: [thumbnail p2, encode_1080p p5, audio_encoding p3]  ·  Worker queue: [Encoder-A %80, Encoder-B %20, Thumbnail-A %10]  ·  Running: [${step >= 4 ? 'encode_1080p → Encoder-B' : ''}]`;
        const STEPS = [
          { q: '1. Hangi görev alınır?', o: ['İlk gelen: thumbnail', 'En yüksek öncelikli: encode_1080p (p5)', 'Rastgele bir görev'], a: 1, w: 'Task queue bir priority queue: en yüksek öncelikli görev önce.' },
          { q: '2. Hangi worker seçilir?', o: ['Encoder-A (%80 dolu)', 'Thumbnail-A (%10 dolu)', 'Encoder-B (%20 dolu)'], a: 2, w: 'Worker uygun tipte olmalı (encode) ve kullanımı en düşük olanı seçilmeli.' },
          { q: '3. Sonra?', o: ['Seçilen worker’a görevi çalıştırmasını söyle', 'Görevi task queue’ya geri koy', 'Worker’ı kapat'], a: 0, w: 'Scheduler worker’a görevi çalıştırmasını söyler.' },
          { q: '4. Takip için ne yapılır?', o: ['Hiçbir şey', 'Görev/worker eşleşmesi running queue’ya yazılır', 'Worker queue silinir'], a: 1, w: 'Running queue şu an çalışan görevleri ve worker’ları tutar.' },
          { q: '5. İş bitince?', o: ['Kayıt running queue’dan kaldırılır', 'Kayıt sonsuza dek kalır', 'Görev yeniden çalıştırılır'], a: 0, w: 'Bitmiş iş running queue’dan silinir; worker tekrar müsait olur.' },
        ];
        let step = 0;
        el.innerHTML = '<div class="verdict" id="c14r-st" style="font-family:var(--mono);font-size:13px"></div><p id="c14r-q"></p><div class="pool" id="c14r-o"></div>';
        const $ = s => el.querySelector(s);
        const draw = () => {
          $('#c14r-st').textContent = state();
          if (step >= STEPS.length) { $('#c14r-q').textContent = 'Döngü tamam: en öncelikli görev → en uygun worker → çalıştır → running queue → bitince sil.'; $('#c14r-o').innerHTML = ''; return; }
          const S = STEPS[step]; $('#c14r-q').textContent = S.q; const o = $('#c14r-o'); o.innerHTML = '';
          S.o.forEach((t, i) => { const b = document.createElement('button'); b.className = 'token'; b.textContent = t; b.onclick = () => {
            if (i === S.a) { step++; draw(); if (step === STEPS.length) api.solved('encode_1080p → Encoder-B. Resource manager’ın 3 kuyruğu + task scheduler böyle çalışır.'); }
            else { b.classList.add('wrong'); api.fail(S.w); } }; o.append(b); });
        };
        draw();
      } },
    { id: 'gopup', after: 'parallel-gop-upload', type: 'choice', title: 'Senaryo', q: '800 MB’lık videonun %70’i yüklenmişken bağlantı koptu. GOP’lara bölünmüş paralel yüklemede ne olur?',
      options: ['Her şey baştan yüklenir', 'Sadece eksik/başarısız GOP parçaları yeniden gönderilir', 'Video bozulur, silinir', 'Sunucu kalan kısmı tahmin eder'], answer: 1,
      explain: 'GOP hizasında bölmek yüklemeyi hem paralel (hızlı) hem de kaldığı yerden devam edebilir (resumable) yapar.' },
    { id: 'center', after: 'upload-centers', type: 'choice', title: 'Hızlı kontrol', q: 'Upload center’ları kullanıcıya yakın kurmak için ne kullanılır?',
      options: ['Metadata DB replikaları', 'CDN', 'Completion queue', 'DAG scheduler'], answer: 1,
      explain: 'CDN’ler dünyaya yayılmış edge noktalarıyla upload center görevi görür: kısa mesafe, hızlı yükleme.' },
    { id: 'mq', after: 'message-queue-decoupling', type: 'choice', title: 'Senaryo', q: 'Download modülü yavaşladı. Modüller arasında message queue varken Encoding modülü ne yapar?',
      options: ['Download’ın bitmesini bekler', 'Kuyrukta bekleyen olaylar varsa onları paralel işlemeye devam eder', 'Durur ve hata döner', 'Download’ın işini kendisi yapar'], answer: 1,
      explain: 'Kuyruk bileşenleri gevşek bağlar: üretici ve tüketici birbirini beklemez, bağımsız ölçeklenir.' },
    { id: 'presign', after: 'pre-signed-url', type: 'order', title: 'Güvenli yükleme', q: 'Pre-signed URL akışını sırala.',
      items: ['İstemci API sunucularına POST /upload isteği atar', 'API sunucuları belirli nesneye izin veren pre-signed URL döner', 'İstemci videoyu bu URL ile doğrudan Original storage’a yükler'],
      explain: 'Böylece yalnızca yetkili kullanıcılar, yalnızca doğru konuma yükleyebilir. Bir başka bulut sağlayıcı aynı özelliğe "Shared Access Signature" der.' },
    { id: 'protect', after: 'video-protection', type: 'match', title: 'Korumayı eşleştir', q: 'Her koruma yöntemini açıklamasıyla eşleştir.',
      pairs: [['DRM', 'Büyük platformların lisans/anahtar sistemleri'], ['AES şifreleme', 'Şifreli video oynatırken çözülür; yetki politikası gerekir'], ['Görsel filigran', 'Videonun üstünde logo veya şirket adı katmanı']],
      explain: 'Amaç üreticilerin telifli içeriklerinin çalınma korkusunu gidermek.' },
    { id: 'tail', after: 'long-tail-cost', type: 'custom', title: 'Gerçek mi, uydurma mı?', q: 'Bölümdeki CDN maliyet optimizasyonlarını aç; uydurma olanları kapalı bırak. Maliyet çubuğunu izle.',
      mount(el, api) {
        const OPTS = [['Popüler videoları CDN’den, diğerlerini video sunucularından sun', 1, .35], ['Az popüler içerik için daha az encoded versiyon; kısa videoları istek gelince encode et', 1, .08],
          ['Bölgesel popüler videoları sadece o bölgeye dağıt', 1, .1], ['Kendi CDN’ini kur, ISP’lerle ortaklık yap', 1, .12], ['Tüm videoları sadece 4k olarak sakla', 0, -.2], ['Az izlenen videoları otomatik sil', 0, 0]];
        const on = new Set();
        el.innerHTML = '<div class="sliders" id="c14t-sw"></div><div class="stat" style="max-width:none"><small>Tahmini günlük CDN faturası</small><b id="c14t-v"></b><div style="height:10px;border-radius:9px;background:#ffffff14;margin-top:6px"><div id="c14t-bar" style="height:10px;border-radius:9px;background:var(--coral);transition:width .4s"></div></div></div><div class="simctl"><button class="primary" id="c14t-chk">Kontrol et</button></div><p class="muted" id="c14t-n" hidden>Hatırla: hepsi içerik popülerliği, erişim örüntüsü ve video boyutuna dayanır. Önce tarihsel izleme örüntüsünü analiz et.</p>';
        const $ = s => el.querySelector(s);
        const draw = () => { let f = 1; on.forEach(i => f -= OPTS[i][2]); f = Math.max(.2, Math.min(1.3, f)); $('#c14t-v').textContent = '$' + Math.round(150000 * f).toLocaleString('tr-TR'); $('#c14t-bar').style.width = Math.min(100, f * 77) + '%'; };
        OPTS.forEach(([t], i) => { const lab = document.createElement('label'); lab.style.cssText = 'display:flex;align-items:center;min-height:44px;cursor:pointer'; const cb = document.createElement('input'); cb.type = 'checkbox'; cb.style.cssText = 'width:24px;height:24px;flex:none;margin-right:8px'; cb.onchange = () => { cb.checked ? on.add(i) : on.delete(i); draw(); }; const sp = document.createElement('span'); sp.append(cb, ' ' + t); lab.append(sp); $('#c14t-sw').append(lab); });
        draw();
        $('#c14t-chk').onclick = () => {
          const ok = OPTS.every(([, real], i) => !!real === on.has(i));
          if (!ok) return api.fail(OPTS.some(([, r], i) => !r && on.has(i)) ? 'Açtıklarından en az biri bölümde yok.' : 'Bölümde geçen bir optimizasyon daha var.');
          $('#c14t-n').hidden = false; api.solved('Dört gerçek optimizasyonun hepsi long-tail gözlemine dayanır: az video çok izlenir, çoğu neredeyse hiç.');
        };
      } },
    { id: 'rec', after: 'error-handling', type: 'buckets', title: 'Hata türü', q: 'Her hatayı doğru kategoriye koy.', buckets: ['Kurtarılabilir (retry)', 'Kurtarılamaz (durdur + hata kodu)'],
      items: [{ text: 'Video segmenti transcode edilemedi', bucket: 0 }, { text: 'Upload sırasında ağ hatası', bucket: 0 }, { text: 'Bozuk (malformed) video formatı', bucket: 1 }],
      explain: 'Kurtarılabilir hatada birkaç kez yeniden dene; yine olmazsa hata kodu dön. Kurtarılamazda ilgili görevleri durdur ve hata kodu dön.' },
    { id: 'playbook', after: 'error-handling', type: 'match', title: 'Hata playbook’u', q: 'Her arızayı bölümdeki çözümüyle eşleştir.',
      pairs: [['Split video hatası', 'Videoyu bütün olarak gönder, sunucuda böl'], ['Preprocessor hatası', 'DAG’i yeniden üret'], ['DAG scheduler hatası', 'Görevi yeniden planla'], ['Resource manager kuyruğu çöktü', 'Replica kullan'],
        ['Task worker çöktü', 'Görevi yeni bir worker’da tekrar dene'], ['API sunucusu çöktü', 'Stateless: istek başka sunucuya gider'], ['Metadata DB master çöktü', 'Bir slave’i master’a terfi ettir'], ['Metadata DB slave çöktü', 'Okumaları başka slave’den yap, yeni sunucu ekle']],
      explain: 'Upload ve transcoding hataları için ise yeniden dene; metadata cache düşerse diğer replikadan oku ve yeni cache sunucusu başlat.' },
    { id: 'live', after: 'wrap-up-extras', type: 'choice', title: 'Live streaming', q: 'Canlı yayını bizim on-demand tasarımdan ayıran farklardan biri hangisi?',
      options: ['Yükleme ve encoding gerekmez', 'Daha sıkı gecikme gereksinimi; farklı bir streaming protokolü gerekebilir', 'Daha fazla paralellik ister', 'Yavaş hata yönetimi kabul edilebilir'], answer: 1,
      explain: 'Canlı yayında da yükleme, encoding ve streaming var; ama gecikme kritik, paralellik ihtiyacı düşük (küçük parçalar zaten gerçek zamanlı işlenir), uzun süren hata yönetimi kabul edilemez.' },
  ],
};
