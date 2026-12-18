// Seviye 10: Bildirim sistemi — diyagramlar ve mini görevler. Metin içeriği data/ch10.json'dadır.
const N = (id, kind, x, y, label, sub) => ({ id, kind, x, y, label, sub });
const RED = '#ff5d73', GREEN = '#5ee6a8', GOLD = '#ffd166', VIOLET = '#b48cff';
const reduced = () => document.documentElement.classList.contains('reduce');
const mk = (tag, cls, text) => { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; };
const stat = (label, value, cls = '') => { const d = mk('div', 'stat ' + cls); d.append(mk('small', '', label), mk('b', '', value)); return d; };

// Geliştirilmiş tasarım: kanal başına kuyruk + worker + sağlayıcı
const CH = [['i', 'iOS PN', 'iOS worker', 'APNs'], ['a', 'Android PN', 'Android worker', 'FCM'], ['s', 'SMS', 'SMS worker', 'SMS servisi'], ['e', 'E-posta', 'E-posta worker', 'E-posta servisi']];
const YS = [80, 190, 300, 410];
const IMP_NODES = [
  N('svc', 'service', 90, 260, 'Service 1..N'), N('ns', 'server', 250, 260, 'Bildirim sunucuları', 'otomatik ölçekleme'),
  N('ca', 'cache', 250, 90, 'Cache'), N('db', 'db', 250, 430, 'DB'),
  ...CH.map(([k, q], i) => N('q' + k, 'queue', 420, YS[i], q)),
  ...CH.map(([k, , w], i) => N('w' + k, 'worker', 580, YS[i], w)),
  ...CH.map(([k, , , p], i) => N('p' + k, 'cloud', 740, YS[i], p)),
  N('dev', 'mobile', 900, 245, 'Cihazlar'),
];
const IMP_EDGES = [['svc', 'ns'], ['ns', 'ca'], ['ns', 'db'], ...CH.flatMap(([k]) => [['ns', 'q' + k], ['q' + k, 'w' + k], ['w' + k, 'p' + k], ['p' + k, 'dev']])];
const IMP = (title, flows) => ({ title, nodes: IMP_NODES, edges: IMP_EDGES, flows });
const SEND6 = [
  { from: 'svc', to: 'ns', text: 'Fatura servisi gibi bir tetikleyici, bildirim sunucularının API’sini çağırır.' },
  { from: 'ns', to: 'ca', text: 'Sunucu; kullanıcı bilgisi, device token ve bildirim ayarını önce cache’ten, yoksa DB’den okur.' },
  { from: 'ns', to: 'qi', text: 'Olay türüne uygun kuyruğa bırakılır: iOS push olayı iOS PN kuyruğuna. Sunucu burada işini bitirmiştir.' },
  { from: 'qi', to: 'wi', text: 'iOS worker’ları kendi hızlarında kuyruktan olay çeker (pull).' },
  { from: 'wi', to: 'pi', text: 'Worker bildirimi üçüncü parti servise, burada APNs’e gönderir.' },
  { from: 'pi', to: 'dev', text: 'APNs bildirimi kullanıcının cihazına ulaştırır.' },
];

// Son tasarım: güvenilirlik + takip
const FINAL_NODES = [
  N('svc', 'service', 90, 260, 'Service N'), N('ns', 'server', 250, 260, 'Bildirim sunucusu', 'auth + rate limit'),
  N('ca', 'cache', 250, 90, 'Cache'), N('db', 'db', 250, 430, 'DB', 'device · setting · user'),
  N('q', 'queue', 410, 260, 'iOS PN kuyruğu'), N('mon', 'monitor', 410, 90, 'İzleme', 'kuyruk derinliği'),
  N('w', 'worker', 570, 260, 'Worker'), N('tpl', 'doc', 570, 90, 'Şablon'), N('log', 'db', 570, 430, 'Notification log'),
  N('ap', 'cloud', 730, 260, 'APNs'), N('dev', 'mobile', 890, 260, 'iOS cihaz'), N('an', 'monitor', 890, 430, 'Analytics'),
];
const FINAL_EDGES = [['svc', 'ns'], ['ns', 'ca'], ['ns', 'db'], ['ns', 'q'], ['q', 'w'], ['w', 'tpl'], ['w', 'log'], ['w', 'ap'], ['ap', 'dev'],
  { from: 'mon', to: 'q', dashed: true }, { from: 'ns', to: 'an', label: 'pending', dashed: true }, { from: 'w', to: 'an', label: 'sent', dashed: true }, { from: 'dev', to: 'an', label: 'click', dashed: true }];
const FINAL_STEPS = [
  { from: 'svc', to: 'ns', text: 'Service N sunucuyu çağırır; sunucu önce appKey/appSecret ile istemcinin kim olduğunu doğrular.' },
  { from: 'ns', to: 'ns', text: 'Rate limit kontrolü: bu kullanıcı bu pencerede yeterince bildirim aldıysa durur. E-posta/telefon gibi alanlar da doğrulanır.' },
  { from: 'ns', to: 'ca', text: 'Kullanıcı bilgisi, device token ve notification setting okunur (cache, yoksa DB). Kanal için opt-in yoksa gönderim burada biter.' },
  { from: 'ns', to: 'an', text: 'Sunucu analytics’e “pending” olayını bildirir...' },
  { from: 'ns', to: 'q', text: '...ve olayı kanalın kuyruğuna bırakır.' },
  { from: 'q', to: 'w', text: 'Worker olayı çeker ve event ID’ye bakar: daha önce görüldüyse atar (dedupe).' },
  { from: 'w', to: 'tpl', text: 'Şablonu parametrelerle doldurur...' },
  { from: 'w', to: 'log', text: '...ve kaydı notification log’a yazar: bir şey ters giderse elimizde kalıcı bir iz var.' },
  { from: 'w', to: 'ap', text: 'Bildirimi APNs’e gönderir; analytics’e “sent” der.' },
  { from: 'ap', to: 'w', text: 'Gönderim başarısızsa olay kuyruğa geri döner ve belli sayıda yeniden denenir; hâlâ olmuyorsa geliştiricilere alarm gider.' },
  { from: 'ap', to: 'dev', text: 'Cihaz bildirimi alır.' },
  { from: 'dev', to: 'an', text: 'Kullanıcı dokunursa “click” olayı analytics’e akar. İzleme ve takip, sistemin sağlığını ve ileriki iyileştirmeleri besler.' },
];

const CONTACT = {
  title: 'İletişim bilgisi toplama',
  nodes: [N('u', 'mobile', 90, 260, 'Kullanıcı', 'kurulum / kayıt'), N('lb', 'lb', 260, 260, 'Load balancer'), N('api', 'api', 430, 260, 'API sunucuları'),
    N('ut', 'db', 700, 110, 'user tablosu', 'email · telefon'), N('dt', 'db', 700, 410, 'device tablosu', 'device_token'), N('t2', 'mobile', 900, 410, 'İkinci cihaz', 'aynı user_id')],
  edges: [['u', 'lb'], ['lb', 'api'], ['api', 'ut'], ['api', 'dt'], { from: 'ut', to: 'dt', label: '1 — *' }, { from: 't2', to: 'dt', dashed: true }],
};

const LIFE = {
  title: 'Bildirim olay yaşam döngüsü',
  nodes: [N('st', 'generic', 90, 220, 'start'), N('pe', 'queue', 250, 220, 'pending'), N('se', 'cloud', 410, 220, 'sent'), N('de', 'mobile', 570, 220, 'deliver'),
    N('cl', 'generic', 760, 100, 'click'), N('un', 'generic', 760, 340, 'unsubscribe'), N('er', 'bell', 330, 420, 'error'), N('an', 'monitor', 910, 220, 'Analytics')],
  edges: [['st', 'pe'], ['pe', 'se'], ['se', 'de'], ['de', 'cl'], ['de', 'un'], { from: 'pe', to: 'er', dashed: true }, { from: 'se', to: 'er', dashed: true }, { from: 'cl', to: 'an', dashed: true }, { from: 'un', to: 'an', dashed: true }],
};

export default {
  diagrams: {
    intro: IMP('Bildirim sistemi: kanal başına kuyruk, bağımsız katmanlar', [
      { name: 'Bir push bildiriminin yolu', steps: [
        { from: 'svc', to: 'ns', text: 'Bir servis “bu kullanıcıya bildirim gönder” der.' },
        { from: 'ns', to: 'ca', text: 'Bildirim sunucusu adresleri ve ayarları cache’ten (yoksa DB’den) toplar.' },
        { from: 'ns', to: 'qa', text: 'Olay kendi kanalının kuyruğuna düşer. Kuyruk, sunucuyla worker’ları birbirinden ayırır.' },
        { from: 'qa', to: 'wa', text: 'O kanalın worker’ları olayı çeker.' },
        { from: 'wa', to: 'pa', text: 'Gönderimi biz değil, üçüncü parti servis (burada FCM) yapar.' },
        { from: 'pa', to: 'dev', text: 'Bildirim cihaza ulaşır. Bu levelde bu boru hattını kayıpsız, spam’siz ve ölçeklenebilir yapacağız.' }] },
      { name: 'Bir sağlayıcı çökünce', color: RED, steps: [
        { from: 'ns', to: 'qs', text: 'SMS servisi çöktü: SMS olayları kendi kuyruğunda birikir.' },
        { from: 'ws', to: 'ps', text: 'SMS worker’ları başarısız olur, olaylar yeniden denenmek üzere bekler.' },
        { from: 'wi', to: 'pi', text: 'Ama iOS, Android ve e-posta kuyrukları ayrı olduğu için onlar akmaya devam eder: arıza izole kaldı.' }] }]),

    'notification-types': {
      title: 'Üç format, dört kanal',
      nodes: [N('b', 'bell', 120, 260, 'Bildirim'),
        N('ci', 'mobile', 450, 80, 'iOS push', 'device token'), N('ca', 'mobile', 450, 200, 'Android push', 'device token'), N('cs', 'mobile', 450, 320, 'SMS', 'telefon numarası'), N('ce', 'doc', 450, 440, 'E-posta', 'e-posta adresi'),
        N('pi', 'cloud', 800, 80, 'APNs'), N('pa', 'cloud', 800, 200, 'FCM'), N('ps', 'cloud', 800, 320, 'SMS servisi'), N('pe', 'cloud', 800, 440, 'E-posta servisi')],
      edges: [['b', 'ci'], ['b', 'ca'], ['b', 'cs'], ['b', 'ce'], ['ci', 'pi'], ['ca', 'pa'], ['cs', 'ps'], ['ce', 'pe']],
      flows: [{ name: 'Kanallar', steps: [
        { from: 'b', to: 'ci', text: 'Mobil push ikiye ayrılır; iOS tarafının hedefi bir device token’dır.' },
        { from: 'ci', to: 'pi', text: 'iOS push, Apple’ın dağıtım servisi APNs üzerinden gider.' },
        { from: 'ca', to: 'pa', text: 'Android push genellikle FCM üzerinden gider; hedef yine device token.' },
        { from: 'cs', to: 'ps', text: 'SMS bir telefon numarasına, ticari bir SMS sağlayıcısı aracılığıyla gider.' },
        { from: 'ce', to: 'pe', text: 'E-posta bir adrese, çoğunlukla ticari bir e-posta servisiyle gider. Her kanalın adresi ve sağlayıcısı farklı.' }] }],
    },

    'scope-requirements': {
      title: 'Kapsam: kim tetikler, nereye gider?',
      nodes: [N('app', 'mobile', 90, 130, 'İstemci uygulama', 'tetikler'), N('cron', 'clock', 90, 390, 'Zamanlanmış iş', 'sunucu tarafı'),
        N('sys', 'server', 410, 260, 'Bildirim sistemi', 'soft real-time'), N('oo', 'user', 410, 430, 'Opt-out kullanıcı'),
        N('ios', 'mobile', 750, 90, 'iOS'), N('and', 'mobile', 750, 260, 'Android'), N('lap', 'browser', 750, 430, 'Laptop / masaüstü')],
      edges: [['app', 'sys'], ['cron', 'sys'], ['sys', 'ios'], ['sys', 'and'], ['sys', 'lap'], { from: 'oo', to: 'sys', label: 'çıktım', dashed: true }],
      flows: [{ name: 'Netleşen gereksinimler', steps: [
        { from: 'app', to: 'sys', text: 'Bildirimi bir istemci uygulama tetikleyebilir...' },
        { from: 'cron', to: 'sys', text: '...ya da sunucu tarafında zamanlanmış bir iş.' },
        { from: 'sys', to: 'sys', text: 'Soft real-time: olabildiğince çabuk, ama yük çok artınca küçük bir gecikme kabul. Günde 10M push, 1M SMS, 5M e-posta.' },
        { from: 'sys', to: 'ios', text: 'Hedefler: iOS, Android ve laptop/masaüstü.' },
        { from: 'oo', to: 'sys', text: 'Opt-out olan kullanıcıya o andan sonra bildirim gitmez.' }] }],
    },

    'ios-push-apns': {
      title: 'iOS push: Provider → APNs → cihaz',
      nodes: [N('tok', 'kv', 110, 110, 'Device token', 'benzersiz cihaz kimliği'), N('pay', 'doc', 110, 410, 'Payload', 'JSON sözlüğü'),
        N('prov', 'server', 330, 260, 'Provider', 'bizim sunucu'), N('apns', 'cloud', 620, 260, 'APNs', 'Apple’ın servisi'), N('ios', 'mobile', 890, 260, 'iOS cihaz')],
      edges: [['tok', 'prov'], ['pay', 'prov'], ['prov', 'apns'], ['apns', 'ios']],
      flows: [{ name: 'Gönderim', steps: [
        { from: 'tok', to: 'prov', text: 'Provider önce hangi cihaza gideceğini bilmeli: device token.' },
        { from: 'pay', to: 'prov', text: 'Sonra içerik: başlık, gövde, rozet sayısı gibi alanları taşıyan bir JSON sözlüğü (payload).' },
        { from: 'prov', to: 'apns', text: 'Provider token + payload’u APNs’e gönderir. APNs’i Apple işletir; biz sadece provider’ız.' },
        { from: 'apns', to: 'ios', text: 'APNs bildirimi cihaza iletir.' }] }],
    },

    'android-fcm': {
      title: 'Android push: FCM ve Çin istisnası',
      nodes: [N('prov', 'server', 150, 260, 'Provider'), N('fcm', 'cloud', 500, 130, 'FCM'), N('dev', 'mobile', 850, 130, 'Android cihaz'),
        N('jp', 'cloud', 500, 390, 'Jpush / PushY', 'alternatif'), N('cnd', 'mobile', 850, 390, 'Android (Çin)')],
      edges: [['prov', 'fcm'], ['fcm', 'dev'], ['prov', 'jp'], ['jp', 'cnd'], { from: 'fcm', to: 'cnd', label: 'erişilemez', dashed: true }],
      flows: [
        { name: 'Çoğu pazar', color: GREEN, steps: [
          { from: 'prov', to: 'fcm', text: 'Akış iOS ile neredeyse aynı: provider bildirimi FCM’e verir.' },
          { from: 'fcm', to: 'dev', text: 'FCM cihaza ulaştırır.' }] },
        { name: 'Çin pazarı', color: RED, steps: [
          { from: 'fcm', to: 'cnd', text: 'FCM Çin’de kullanılamaz: bu yol kapalı.' },
          { from: 'prov', to: 'jp', text: 'Bu yüzden orada Jpush, PushY gibi alternatif bir sağlayıcı takılır.' },
          { from: 'jp', to: 'cnd', text: 'Ders: sağlayıcı pazara göre değişebilir; tasarım bunu kaldırabilmeli.' }] }],
    },

    'sms-email-providers': {
      title: 'Tüm teslimat dış servislere dayanır',
      groups: [{ label: 'Sistemimizin dışı', x: 395, y: 28, w: 170, h: 470 }],
      nodes: [N('ns', 'server', 130, 245, 'Bizim sistem'),
        N('pi', 'cloud', 480, 80, 'APNs'), N('pa', 'cloud', 480, 190, 'FCM'), N('ps', 'cloud', 480, 300, 'Twilio / Nexmo'), N('pe', 'cloud', 480, 410, 'Sendgrid / Mailchimp'),
        N('di', 'mobile', 840, 80, 'iPhone'), N('da', 'mobile', 840, 190, 'Android telefon'), N('ds', 'mobile', 840, 300, 'SMS kutusu'), N('de', 'doc', 840, 410, 'Gelen kutusu')],
      edges: [['ns', 'pi'], ['ns', 'pa'], ['ns', 'ps'], ['ns', 'pe'], ['pi', 'di'], ['pa', 'da'], ['ps', 'ds'], ['pe', 'de']],
      flows: [{ name: 'Sağlayıcılar', steps: [
        { from: 'ns', to: 'ps', text: 'SMS için çoğunlukla ticari servisler (ör. Twilio, Nexmo) kullanılır.' },
        { from: 'ns', to: 'pe', text: 'E-posta için kendi sunucunu kurabilirsin, ama ticari servisler daha yüksek teslim oranı ve hazır analitik sunar.' },
        { from: 'pe', to: 'de', text: 'Hepsi bizim dışımızda çalışır: biz istek atar, sonucu bekleriz. Onların arızası bizim tasarım sorunumuzdur.' }] }],
    },

    'contact-info-gathering': { ...CONTACT, flows: [{ name: 'Kurulum anı', steps: [
      { from: 'u', to: 'lb', text: 'Kullanıcı uygulamayı kurar ya da ilk kez kaydolur.' },
      { from: 'lb', to: 'api', text: 'İstek load balancer üzerinden bir API sunucusuna gider.' },
      { from: 'api', to: 'ut', text: 'E-posta ve telefon numarası user tablosuna yazılır.' },
      { from: 'api', to: 'dt', text: 'Device token ayrı bir device tablosuna yazılır.' },
      { from: 'ut', to: 'dt', text: 'Bir kullanıcının birden çok cihazı olabilir (bire-çok). Push, kullanıcının tüm cihazlarına gidebilir.' }] }] },

    'initial-design-problems': {
      title: 'İlk tasarım: tek sunucu her şeyi yapıyor',
      nodes: [N('s1', 'service', 90, 110, 'Fatura servisi'), N('s2', 'clock', 90, 260, 'Cron job'), N('s3', 'service', 90, 410, 'Kargo servisi'),
        N('ns', 'server', 400, 260, 'Tek bildirim sunucusu', 'API + payload + DB + cache'),
        N('pi', 'cloud', 700, 80, 'APNs'), N('pa', 'cloud', 700, 200, 'FCM'), N('ps', 'cloud', 700, 320, 'SMS servisi'), N('pe', 'cloud', 700, 440, 'E-posta servisi'), N('dev', 'mobile', 900, 260, 'Cihazlar')],
      edges: [['s1', 'ns'], ['s2', 'ns'], ['s3', 'ns'], ['ns', 'pi'], ['ns', 'pa'], ['ns', 'ps'], ['ns', 'pe'], ['pi', 'dev'], ['pa', 'dev'], ['ps', 'dev'], ['pe', 'dev']],
      flows: [
        { name: 'Basit akış', steps: [
          { from: 's1', to: 'ns', text: 'Bir mikroservis, bir cron job ya da dağıtık bir sistem bildirim sunucusunu çağırır.' },
          { from: 'ns', to: 'pi', text: 'Sunucu API sağlar, payload’u kurar ve uygun sağlayıcıya iletir.' }] },
        { name: 'Üç sorun', color: RED, steps: [
          { from: 'ns', to: 'ns', text: 'SPOF: bu tek sunucu düşerse hiçbir bildirim gitmez.' },
          { from: 's2', to: 'ns', text: 'Ölçek: DB, cache ve bütün işleme aynı kutuda; birini ayrı büyütemezsin.' },
          { from: 'ns', to: 'pe', text: 'Darboğaz: HTML üretmek ve dış servis cevabını beklemek pahalı; zirve saatinde sunucu tıkanır.' }] }],
    },

    'third-party-extensibility': {
      title: 'Sağlayıcıyı tak, çıkar',
      nodes: [N('ns', 'server', 150, 260, 'Bildirim sistemi'), N('fcm', 'cloud', 500, 110, 'FCM'), N('jp', 'cloud', 500, 260, 'Jpush', 'yeni pazar için takıldı'),
        N('old', 'cloud', 500, 410, 'Eski SMS sağlayıcı', 'kapanıyor'), N('new', 'cloud', 850, 410, 'Yeni SMS sağlayıcı')],
      edges: [['ns', 'fcm'], ['ns', 'jp'], { from: 'ns', to: 'old', label: 'çıkarıldı', dashed: true }, ['ns', 'new']],
      flows: [{ name: 'Genişletilebilirlik', color: VIOLET, steps: [
        { from: 'ns', to: 'jp', text: 'Yeni pazarda mevcut sağlayıcı yoksa (Çin’de FCM gibi) yenisi eklenir.' },
        { from: 'ns', to: 'old', text: 'Bir sağlayıcı ileride kullanılamaz hale gelebilir; çıkarılır.' },
        { from: 'ns', to: 'new', text: 'Yerine yenisi takılır. Hedef: bunun için tüm sistemi yeniden yazmamak.' }] }],
    },

    'improved-design': IMP('Geliştirilmiş tasarım', [
      { name: 'Üç değişiklik', color: GREEN, steps: [
        { from: 'ns', to: 'db', text: 'DB ve cache sunucunun dışına taşındı: her katman ayrı ölçeklenir.' },
        { from: 'svc', to: 'ns', text: 'Birden çok bildirim sunucusu ve otomatik yatay ölçekleme: SPOF yok.' },
        { from: 'ns', to: 'qs', text: 'Kanal başına mesaj kuyrukları sunucuyu worker’lardan ayırır (decoupling).' },
        { from: 'ws', to: 'ps', text: 'Her kanalın kendi worker grubu var; biri yavaşlarsa ötekileri kilitlemez.' }] },
      { name: 'Gönderim', steps: SEND6 }]),

    'notification-servers': {
      title: 'Bildirim sunucusunun dört işi',
      nodes: [N('svc', 'service', 90, 260, 'Fatura servisi'), N('gate', 'lock', 260, 260, 'İç ağ / doğrulanmış', 'anti-spam'),
        N('ns', 'server', 450, 260, 'Bildirim sunucusu'), N('ca', 'cache', 450, 90, 'Cache'), N('db', 'db', 450, 430, 'DB'),
        N('q', 'queue', 670, 260, 'Kuyruklar'), N('w', 'worker', 870, 260, 'Worker’lar')],
      edges: [['svc', 'gate'], ['gate', 'ns', 'POST /v/sms/send'], ['ns', 'ca'], ['ns', 'db'], ['ns', 'q'], ['q', 'w']],
      flows: [{ name: 'Bir istek', steps: [
        { from: 'svc', to: 'gate', text: 'API herkese açık değil: yalnızca iç ağdan veya doğrulanmış istemcilerden çağrılır.' },
        { from: 'gate', to: 'ns', text: 'Gövdede alıcılar (to: user_id listesi), gönderen (from), konu ve içerik (type/value) bulunur.' },
        { from: 'ns', to: 'ns', text: 'Temel doğrulama: e-posta, telefon numarası gibi alanlar geçerli mi?' },
        { from: 'ns', to: 'ca', text: 'Bildirimi kurmak için gereken veriyi cache’ten, yoksa DB’den çeker.' },
        { from: 'ns', to: 'q', text: 'Olayı paralel işlensin diye kuyruğa koyar ve hemen sıradaki isteğe döner.' }] }],
    },

    'message-queues-per-channel': {
      title: 'Kanal başına kuyruk = arıza izolasyonu',
      nodes: [N('ns', 'server', 110, 245, 'Bildirim sunucuları'),
        ...CH.map(([k, q], i) => N('q' + k, 'queue', 420, YS[i], q + ' kuyruğu')),
        ...CH.map(([k, , , p], i) => N('p' + k, 'cloud', 720, YS[i], p, k === 's' ? 'KESİNTİDE' : '')),
        N('dev', 'mobile', 905, 245, 'Cihazlar')],
      edges: CH.flatMap(([k]) => [['ns', 'q' + k], ['q' + k, 'p' + k, 'worker'], ['p' + k, 'dev']]),
      flows: [
        { name: 'SMS sağlayıcısı çöktü', color: RED, steps: [
          { from: 'ns', to: 'qs', text: 'SMS olayları gelmeye devam eder ve kuyrukta birikir: kuyruk burada tampon görevi görür.' },
          { from: 'qs', to: 'ps', text: 'Gönderimler başarısız; SMS kuyruğu uzar.' }] },
        { name: 'Diğerleri akar', color: GREEN, steps: [
          { from: 'qi', to: 'pi', text: 'iOS kuyruğu SMS’ten habersiz akar.' },
          { from: 'qa', to: 'pa', text: 'Android de.' },
          { from: 'qe', to: 'pe', text: 'E-posta da. Tek ortak kuyruk olsaydı başta takılan SMS olayları herkesi bekletirdi.' }] }],
    },

    workers: {
      title: 'Worker’lar: çek, gönder, gerekirse çoğal',
      nodes: [N('ns', 'server', 90, 260, 'Bildirim sunucusu'), N('q', 'queue', 280, 260, 'iOS PN kuyruğu'), N('mon', 'monitor', 280, 90, 'Kuyruk uzunluğu'),
        N('w1', 'worker', 540, 110, 'Worker 1'), N('w2', 'worker', 540, 260, 'Worker 2'), N('w3', 'worker', 540, 410, 'Worker 3', 'yeni eklendi'), N('ap', 'cloud', 850, 260, 'APNs')],
      edges: [['ns', 'q'], ['q', 'w1'], ['q', 'w2'], { from: 'q', to: 'w3', dashed: true }, ['w1', 'ap'], ['w2', 'ap'], ['w3', 'ap'], { from: 'mon', to: 'q', dashed: true }],
      flows: [{ name: 'Pull modeli', steps: [
        { from: 'ns', to: 'q', text: 'Sunucu olayı kuyruğa bırakır ve worker’ı beklemez.' },
        { from: 'q', to: 'w1', text: 'Worker’lar kendi hızlarında olay çeker (pull).' },
        { from: 'w1', to: 'ap', text: 'Ve ilgili üçüncü parti servise gönderir.' },
        { from: 'mon', to: 'q', text: 'Kuyruk uzuyorsa worker’lar yetişemiyor demektir.' },
        { from: 'q', to: 'w3', text: 'Çözüm basit: o kanala worker ekle. Her kanal bağımsız ölçeklenir.' }] }],
    },

    'cache-and-db': {
      title: 'Cache önce, DB sonra',
      nodes: [N('ca', 'cache', 200, 110, 'Cache', 'user · device · şablon'), N('db', 'db', 200, 410, 'DB', 'user · bildirim · ayar'),
        N('ns', 'server', 520, 260, 'Bildirim sunucusu'), N('q', 'queue', 830, 260, 'Kuyruk')],
      edges: [['ns', 'ca'], ['ns', 'db'], { from: 'db', to: 'ca', dashed: true }, ['ns', 'q']],
      flows: [
        { name: 'Cache hit', color: GREEN, steps: [
          { from: 'ns', to: 'ca', text: 'Kullanıcı bilgisi, device token ve şablon cache’te: DB’ye hiç gidilmez.' },
          { from: 'ns', to: 'q', text: 'Olay hızla kuyruğa.' }] },
        { name: 'Cache miss', color: RED, steps: [
          { from: 'ns', to: 'ca', text: 'Cache’te yok...' },
          { from: 'ns', to: 'db', text: '...kalıcı veri DB’den okunur. DB; kullanıcı, bildirim ve ayar verisinin asıl evidir.' },
          { from: 'db', to: 'ca', text: 'Sonraki okumalar için cache doldurulur. İki katman da sunucudan ayrı, bağımsız ölçeklenir.' }] }],
    },

    'prevent-data-loss': {
      title: 'Kalıcılık + retry: kayıp yok',
      nodes: [N('q', 'queue', 110, 260, 'iOS PN kuyruğu'), N('w', 'worker', 360, 260, 'Worker'), N('log', 'db', 360, 430, 'Notification log'),
        N('ap', 'cloud', 640, 260, 'APNs'), N('dev', 'mobile', 890, 260, 'iOS cihaz')],
      edges: [['q', 'w'], ['w', 'log'], ['w', 'ap'], ['ap', 'dev'], { from: 'log', to: 'q', label: 'yeniden dene', dashed: true }],
      flows: [
        { name: 'Normal', color: GREEN, steps: [
          { from: 'q', to: 'w', text: 'Worker olayı çeker.' },
          { from: 'w', to: 'log', text: 'Göndermeden önce kaydı notification log’a yazar.' },
          { from: 'w', to: 'ap', text: 'APNs’e gönderir.' },
          { from: 'ap', to: 'dev', text: 'Teslim edildi.' }] },
        { name: 'Sağlayıcı hata verdi', color: RED, steps: [
          { from: 'ap', to: 'w', text: 'APNs hata döndürdü. Kayıt yoksa bu bildirim sessizce kaybolurdu.' },
          { from: 'log', to: 'q', text: 'Log’daki kalıcı kayıt sayesinde olay yeniden denenebilir. Gecikebilir, sırası kayabilir; ama kaybolmaz.' }] }],
    },

    'exactly-once-dedupe': {
      title: 'Dedupe: bu event ID’yi gördük mü?',
      nodes: [N('q', 'queue', 110, 260, 'Kuyruk'), N('w', 'worker', 350, 260, 'Worker'), N('seen', 'hash', 350, 90, 'Görülen ID’ler'),
        N('ap', 'cloud', 630, 260, 'Sağlayıcı'), N('dev', 'mobile', 890, 260, 'Cihaz')],
      edges: [['q', 'w'], ['w', 'seen'], ['w', 'ap'], ['ap', 'dev']],
      flows: [
        { name: 'Yeni ID: E103', color: GREEN, steps: [
          { from: 'q', to: 'w', text: 'E103 geldi.' },
          { from: 'w', to: 'seen', text: 'Defterde yok: kaydet ve gönder.' },
          { from: 'w', to: 'ap', text: 'Sağlayıcıya iletildi.' },
          { from: 'ap', to: 'dev', text: 'Kullanıcı bir kez gördü.' }] },
        { name: 'Tekrar: E101', color: RED, steps: [
          { from: 'q', to: 'w', text: 'E101 bir retry yüzünden ikinci kez geldi.' },
          { from: 'w', to: 'seen', text: 'Defterde var!' },
          { from: 'w', to: 'w', text: 'Olay atılır. Bu duplikasyonu büyük ölçüde azaltır, ama dağıtık sistemde exactly-once garanti değildir.' }] }],
    },

    'notification-template': {
      title: 'Şablon + parametre = kişiye özel bildirim',
      nodes: [N('tpl', 'doc', 150, 110, 'Şablon (cache)', '[ÜRÜN ADI] · [TARİH] · CTA'), N('par', 'kv', 150, 410, 'Parametreler', 'Lavanta Sabunu · 3 Mart'),
        N('w', 'worker', 460, 260, 'Worker', 'render'), N('out', 'doc', 760, 260, 'Hazır bildirim'), N('dev', 'mobile', 910, 420, 'Cihaz')],
      edges: [['tpl', 'w'], ['par', 'w'], ['w', 'out'], ['out', 'dev']],
      flows: [{ name: 'Render', color: GOLD, steps: [
        { from: 'tpl', to: 'w', text: 'Şablon hazır bir iskelet: “Sepetindeki [ÜRÜN ADI] seni bekliyor, indirim [TARİH] tarihine kadar.” + “Sepete dön” düğmesi.' },
        { from: 'par', to: 'w', text: 'Parametreler (ürün, tarih), stil ve takip linki doldurulur.' },
        { from: 'w', to: 'out', text: 'Sonuç: tutarlı biçimde, hatasız ve her seferinde sıfırdan yazmadan üretilmiş bir bildirim.' },
        { from: 'out', to: 'dev', text: 'Gönderilmeye hazır.' }] }],
    },

    'notification-settings': {
      title: 'Göndermeden önce: opt-in mi?',
      nodes: [N('svc', 'service', 90, 260, 'Kampanya servisi'), N('ns', 'server', 330, 260, 'Bildirim sunucusu'), N('set', 'db', 330, 430, 'notification setting', 'user_id · channel · opt_in'),
        N('q', 'queue', 600, 260, 'Kuyruk'), N('u', 'mobile', 870, 260, 'Kullanıcı')],
      edges: [['svc', 'ns'], ['ns', 'set'], ['ns', 'q'], ['q', 'u']],
      flows: [
        { name: 'opt_in = true', color: GREEN, steps: [
          { from: 'svc', to: 'ns', text: 'Kampanya servisi e-posta göndermek istiyor.' },
          { from: 'ns', to: 'set', text: 'Bu kullanıcı + e-posta kanalı için opt_in = true.' },
          { from: 'ns', to: 'q', text: 'İzin var: olay kuyruğa.' },
          { from: 'q', to: 'u', text: 'Bildirim ulaşır.' }] },
        { name: 'opt_in = false', color: RED, steps: [
          { from: 'ns', to: 'set', text: 'Kullanıcı SMS kanalından çıkmış: opt_in = false.' },
          { from: 'ns', to: 'ns', text: 'Gönderilmez. Kontrol göndermeden ÖNCE yapılır; çıkmış kullanıcıya bildirim güveni yok eder.' }] }],
    },

    'notification-rate-limiting': {
      title: 'Frequency capping',
      nodes: [N('svc', 'service', 90, 260, 'Servisler'), N('ns', 'server', 330, 260, 'Bildirim sunucusu'), N('rl', 'limiter', 330, 90, 'Rate limiter', 'kullanıcı başına sınır'),
        N('q', 'queue', 600, 260, 'Kuyruk'), N('u', 'mobile', 870, 260, 'Kullanıcı')],
      edges: [['svc', 'ns'], ['ns', 'rl'], ['ns', 'q'], ['q', 'u']],
      flows: [
        { name: 'Sınır içinde', color: GREEN, steps: [
          { from: 'ns', to: 'rl', text: 'Bu kullanıcı bu pencerede kaç bildirim aldı? Sınırın altında.' },
          { from: 'ns', to: 'q', text: 'Bildirim yola çıkar.' }] },
        { name: 'Sınır dolu', color: GOLD, steps: [
          { from: 'ns', to: 'rl', text: 'Sınır dolmuş.' },
          { from: 'ns', to: 'ns', text: 'Bu bildirim gönderilmez (ya da ertelenir). Bölüm 4’teki rate limiter algoritmaları burada iş görür.' }] },
        { name: 'Sınır yoksa', color: RED, steps: [
          { from: 'q', to: 'u', text: 'Bildirim yağmuru...' },
          { from: 'u', to: 'u', text: 'Bunalan kullanıcı bildirimleri tamamen kapatır: onu kalıcı olarak kaybettik.' }] }],
    },

    'retry-mechanism': {
      title: 'Hata → tekrar kuyruğa → sınırlı deneme → alarm',
      nodes: [N('q', 'queue', 110, 260, 'Kuyruk'), N('w', 'worker', 370, 260, 'Worker'), N('ap', 'cloud', 650, 260, 'Sağlayıcı'), N('dev', 'mobile', 890, 260, 'Cihaz'),
        N('al', 'bell', 370, 430, 'Geliştiriciye alarm')],
      edges: [['q', 'w'], ['w', 'ap'], ['ap', 'dev'], { from: 'w', to: 'al', dashed: true }],
      flows: [
        { name: 'Geçici hata', color: GOLD, steps: [
          { from: 'w', to: 'ap', text: 'Gönderim başarısız oldu.' },
          { from: 'w', to: 'q', text: 'Olay yeniden denenmek üzere kuyruğa geri konur.' },
          { from: 'q', to: 'w', text: 'Sonraki denemede...' },
          { from: 'ap', to: 'dev', text: '...başarılı. (Dikkat: retry duplikasyon da doğurabilir; dedupe ile birlikte düşün.)' }] },
        { name: 'Kalıcı hata', color: RED, steps: [
          { from: 'w', to: 'ap', text: 'Önceden belirlenen deneme sayısı doldu, hâlâ başarısız.' },
          { from: 'w', to: 'al', text: 'Sorun sürüyor: geliştiricilere alarm gider.' }] }],
    },

    'push-security': {
      title: 'appKey + appSecret: spam fabrikası olma',
      nodes: [N('ok', 'mobile', 100, 120, 'Doğrulanmış istemci', 'appKey + appSecret'), N('bad', 'user', 100, 400, 'Sahte istemci', 'anahtar yok'),
        N('auth', 'lock', 380, 260, 'Authentication'), N('ns', 'server', 630, 260, 'Bildirim sunucusu'), N('q', 'queue', 880, 260, 'Kuyruk')],
      edges: [['ok', 'auth'], ['bad', 'auth'], ['auth', 'ns'], ['ns', 'q']],
      flows: [
        { name: 'Geçerli anahtar', color: GREEN, steps: [
          { from: 'ok', to: 'auth', text: 'İstemci appKey ve appSecret ile kendini tanıtır.' },
          { from: 'auth', to: 'ns', text: 'Doğrulandı: push API’sini kullanabilir.' },
          { from: 'ns', to: 'q', text: 'Bildirim normal akışa girer.' }] },
        { name: 'Anahtarsız', color: RED, steps: [
          { from: 'bad', to: 'auth', text: 'Biri API’ye binlerce push isteği yağdırmaya çalışıyor.' },
          { from: 'auth', to: 'auth', text: 'Reddedildi. Doğrulama olmasaydı sistemimiz kullanıcılarımıza spam atan bir araca dönerdi.' }] }],
    },

    'monitor-queued': {
      title: 'Kuyruk derinliğini izle',
      nodes: [N('ns', 'server', 90, 260, 'Bildirim sunucusu'), N('q', 'queue', 280, 260, 'iOS PN kuyruğu'), N('mon', 'monitor', 280, 90, 'Grafik', 'kuyruktaki bildirim'),
        N('w1', 'worker', 580, 130, 'Worker’lar'), N('w2', 'worker', 580, 390, 'Ek worker’lar', 'yeni'), N('ap', 'cloud', 880, 260, 'APNs')],
      edges: [['ns', 'q'], ['q', 'w1'], { from: 'q', to: 'w2', dashed: true }, ['w1', 'ap'], ['w2', 'ap'], { from: 'mon', to: 'q', dashed: true }],
      flows: [{ name: 'Kuyruk büyüyor', color: GOLD, steps: [
        { from: 'ns', to: 'q', text: 'Olaylar worker’ların çekebildiğinden hızlı geliyor.' },
        { from: 'mon', to: 'q', text: 'Ana metrik: kuyrukta bekleyen toplam bildirim. Grafikte çizgi yükseliyor.' },
        { from: 'q', to: 'w1', text: 'Mevcut worker’lar yetişemiyor; teslimat gecikmeye başlayacak.' },
        { from: 'q', to: 'w2', text: 'Worker ekle: kuyruk erir, gecikme kaybolur.' }] }],
    },

    'events-tracking': {
      title: 'Olaylar analytics’e akar',
      nodes: [N('ns', 'server', 150, 110, 'Bildirim sunucusu'), N('w', 'worker', 150, 260, 'Worker'), N('dev', 'mobile', 150, 410, 'Cihaz'),
        N('an', 'monitor', 500, 260, 'Analytics servisi'), N('dash', 'monitor', 840, 260, 'Metrikler', 'open · click · engagement')],
      edges: [['ns', 'an', 'pending'], ['w', 'an', 'sent'], ['dev', 'an', 'click'], ['an', 'dash']],
      flows: [{ name: 'Takip', color: VIOLET, steps: [
        { from: 'ns', to: 'an', text: 'Sunucu olayı kuyruğa koyarken “pending” bildirir.' },
        { from: 'w', to: 'an', text: 'Worker sağlayıcıya verdiğinde “sent” bildirir.' },
        { from: 'dev', to: 'an', text: 'Kullanıcı dokunduğunda cihaz “click” bildirir.' },
        { from: 'an', to: 'dash', text: 'Açılma oranı, tıklama oranı, etkileşim: müşteri davranışını anlamanın yolu.' }] }],
    },

    'updated-design': { title: 'Son tasarım', nodes: FINAL_NODES, edges: FINAL_EDGES, flows: [{ name: 'Uçtan uca', steps: FINAL_STEPS }] },

    'flow:0': { ...CONTACT, flows: [{ name: 'İletişim bilgisi toplama', steps: [
      { from: 'u', to: 'lb', text: 'Kullanıcı uygulamayı kurar ya da ilk kaydını yapar.' },
      { from: 'lb', to: 'api', text: 'Load balancer isteği API sunucularından birine dağıtır.' },
      { from: 'api', to: 'ut', text: 'E-posta ve telefon user tablosuna...' },
      { from: 'api', to: 'dt', text: '...device token device tablosuna yazılır.' },
      { from: 't2', to: 'dt', text: 'Kullanıcı tabletine de kurarsa, aynı user_id ile device tablosuna yeni bir satır eklenir.' }] }] },
    'flow:1': IMP('Geliştirilmiş tasarımda gönderim', [{ name: 'Gönderim akışı', steps: SEND6 }]),
    'flow:2': { title: 'Son tasarımda uçtan uca akış', nodes: FINAL_NODES, edges: FINAL_EDGES, flows: [{ name: 'Uçtan uca', steps: FINAL_STEPS }] },
    'flow:3': { ...LIFE, flows: [
      { name: 'Mutlu yol', color: GREEN, steps: [
        { from: 'st', to: 'pe', text: 'start → pending: bildirim oluşturuldu ve sıraya girdi.' },
        { from: 'pe', to: 'se', text: 'pending → sent: worker onu üçüncü parti servise verdi.' },
        { from: 'se', to: 'de', text: 'sent → deliver: cihaza ulaştı.' },
        { from: 'de', to: 'cl', text: 'deliver → click: kullanıcı dokundu.' },
        { from: 'cl', to: 'an', text: 'Her geçiş analytics’te bir sayaç: tıklama oranı buradan hesaplanır.' }] },
      { name: 'Hata ve abonelik iptali', color: RED, steps: [
        { from: 'pe', to: 'er', text: 'pending aşamasında bir şey bozulursa error.' },
        { from: 'se', to: 'er', text: 'sent aşamasında da error olabilir.' },
        { from: 'de', to: 'un', text: 'Teslim edildi ama kullanıcı aboneliği iptal etti: unsubscribe.' },
        { from: 'un', to: 'an', text: 'Bu da ölçülür: yükselen iptaller çok sık bildirim gönderdiğimizin işareti olabilir.' }] }] },
  },

  interactions: [
    { id: 'c10-types', after: 'notification-types', type: 'choice', title: 'Adres', q: 'Bir kullanıcıya SMS ve iOS push gönderilecek. Hangi iki hedef adres gerekir?',
      options: ['E-posta adresi ve device token', 'Telefon numarası ve device token', 'Telefon numarası ve e-posta adresi', 'Sadece user_id yeterli'], answer: 1,
      explain: 'SMS bir telefon numarasına, push bir device token’a gider. user_id bu adresleri bulmamızı sağlar ama tek başına hedef değildir.' },

    { id: 'c10-scope', after: 'scope-requirements', type: 'custom', title: 'Hacim hesabı', q: 'Günde 10M push + 1M SMS + 5M e-posta. Ortalama saniyede kaç bildirim eder? Zirve ×4 ve worker başına 5 olay/sn ise kaç worker gerekir? Tahminini gir (±%10), sonra kaydırıcılarla oyna.',
      mount(el, api) {
        el.innerHTML = `<div class="sliders"><label>Ortalama bildirim/sn tahminin<input id="c10s-a" type="number" min="0" placeholder="örn. 500"></label><label>Gereken worker tahminin<input id="c10s-w" type="number" min="0" placeholder="örn. 40"></label></div>
          <button class="primary" id="c10s-chk">Kontrol et</button>
          <div id="c10s-lab" hidden><div class="sliders" style="margin-top:12px">
            <label>Günlük push <b id="c10s-pv"></b><input id="c10s-p" type="range" min="1" max="40" value="10"></label>
            <label>Günlük SMS <b id="c10s-sv"></b><input id="c10s-s" type="range" min="0" max="10" value="1"></label>
            <label>Günlük e-posta <b id="c10s-ev"></b><input id="c10s-e" type="range" min="0" max="20" value="5"></label>
            <label>Zirve çarpanı <b id="c10s-mv"></b><input id="c10s-m" type="range" min="1" max="10" value="4"></label>
            <label>Worker kapasitesi <b id="c10s-kv"></b><input id="c10s-k" type="range" min="1" max="20" value="5"></label></div>
            <div class="simhud" id="c10s-out"></div>
            <p class="muted" style="margin-top:6px">Not: Bu hesap bölümde yer almıyor; kaba tahmin (back-of-the-envelope) pratiğidir.</p></div>`;
        const $ = s => el.querySelector(s);
        const fmt = (n, d = 0) => n.toLocaleString('tr-TR', { maximumFractionDigits: d });
        const calc = (p, s, e, m, k) => { const tot = (p + s + e) * 1e6, avg = tot / 86400; return { tot, avg, push: p * 1e6 / 86400, peak: avg * m, workers: Math.ceil(avg * m / k) }; };
        const draw = () => {
          const v = ['p', 's', 'e', 'm', 'k'].map(x => +$('#c10s-' + x).value); const r = calc(...v);
          $('#c10s-pv').textContent = v[0] + 'M'; $('#c10s-sv').textContent = v[1] + 'M'; $('#c10s-ev').textContent = v[2] + 'M'; $('#c10s-mv').textContent = '×' + v[3]; $('#c10s-kv').textContent = v[4] + ' olay/sn';
          const out = $('#c10s-out'); out.innerHTML = '';
          out.append(stat('Toplam / gün', fmt(r.tot / 1e6) + 'M'), stat('Ortalama', fmt(r.avg) + ' /sn'), stat('Sadece push', fmt(r.push) + ' /sn'), stat('Zirve', fmt(r.peak) + ' /sn'), stat('Worker', String(r.workers), r.workers > 300 ? 'bad' : 'good'));
        };
        ['p', 's', 'e', 'm', 'k'].forEach(x => $('#c10s-' + x).oninput = draw);
        $('#c10s-chk').onclick = () => {
          const a = +$('#c10s-a').value, w = +$('#c10s-w').value, r = calc(10, 1, 5, 4, 5);
          const aOk = a >= r.avg * .9 && a <= r.avg * 1.1, wOk = w >= r.workers * .9 && w <= r.workers * 1.1;
          if (aOk && wOk) { $('#c10s-lab').hidden = false; draw(); api.solved(`16.000.000 / 86.400 ≈ ${fmt(r.avg)} bildirim/sn (sadece push ≈ ${fmt(r.push)}). Zirvede ×4 ≈ ${fmt(r.peak)}/sn; 5 olay/sn’lik worker’dan ${r.workers} tane. Kuyruklar ortalama ile zirve arasındaki farkı tamponlar.`); }
          else api.fail(!aOk ? 'Ortalama: günlük toplamı (10M + 1M + 5M) bir gündeki saniye sayısına (86.400) böl.' : 'Worker: ortalama × zirve çarpanı / worker kapasitesi, yukarı yuvarla.');
        };
      } },

    { id: 'c10-payload', after: 'ios-push-apns', type: 'choice', title: 'APNs isteği', q: 'Provider APNs’e bir push gönderirken hangi iki veriyi mutlaka taşır?',
      options: ['Kullanıcının e-postası ve şifresi', 'Device token ve payload (JSON)', 'Telefon numarası ve SMS metni', 'Sadece bildirim metni; APNs cihazı kendisi bulur'], answer: 1,
      explain: 'Device token cihazı benzersiz tanımlar; payload ise başlık, gövde, rozet gibi alanları taşıyan bir JSON sözlüğüdür.' },

    { id: 'c10-providers', after: 'sms-email-providers', type: 'match', title: 'Kim taşır?', q: 'Her kanalı tipik sağlayıcısıyla eşleştir. (İpucu: FCM Çin’de kullanılamaz, oraya bir alternatif gerekir.)',
      pairs: [['iOS push', 'APNs'], ['Android push', 'FCM'], ['Android push (Çin pazarı)', 'Jpush / PushY'], ['SMS', 'Twilio / Nexmo'], ['E-posta', 'Sendgrid / Mailchimp']],
      explain: 'Hepsi dış servis. Ticari e-posta servisleri daha yüksek teslim oranı ve analitik sunduğu için çoğu şirketin tercihi.' },

    { id: 'c10-tables', after: 'contact-info-gathering', type: 'buckets', title: 'Hangi tablo?', q: 'Alanları doğru tabloya yerleştir. user_id üç tabloda da var; her kartın açıklamasına bak.', buckets: ['user', 'device', 'notification setting'],
      items: [{ text: 'user_id (birincil anahtar)', bucket: 0 }, { text: 'email', bucket: 0 }, { text: 'country_code', bucket: 0 }, { text: 'phone_number', bucket: 0 }, { text: 'created_at', bucket: 0 },
        { text: 'id', bucket: 1 }, { text: 'device_token', bucket: 1 }, { text: 'user_id (cihazın sahibi)', bucket: 1 }, { text: 'last_logged_in_at', bucket: 1 },
        { text: 'user_id (ayarın sahibi)', bucket: 2 }, { text: 'channel', bucket: 2 }, { text: 'opt_in', bucket: 2 }],
      explain: 'user_id üç tabloyu birbirine bağlar: user’da birincil anahtar, device ve setting’de kullanıcıya referans. Bir user’a çok sayıda device bağlanabilir; bu yüzden push tüm cihazlara gidebilir.' },

    { id: 'c10-problems', after: 'initial-design-problems', type: 'match', title: 'Teşhis', q: 'İlk tasarımın sorunlarını belirtileriyle eşleştir.',
      pairs: [['SPOF', 'Tek sunucu düşünce hiçbir bildirim gitmiyor'], ['Ölçeklenememe', 'DB, cache ve işleme aynı kutuda; biri ayrı büyütülemiyor'], ['Performans darboğazı', 'HTML üretimi ve dış servis beklemesi zirvede sunucuyu tıkıyor']],
      explain: 'Çözüm üçlüsü: DB/cache’i dışarı al, sunucuları çoğalt + otomatik ölçekle, kuyruklarla ayrıştır.' },

    { id: 'c10-ext', after: 'third-party-extensibility', type: 'choice', title: 'Yeni pazar', q: 'Uygulama Çin’de açılıyor ve oradaki Android kullanıcılarına FCM ile ulaşılamıyor. İyi bir tasarımda ne yaparsın?',
      options: ['Çin’deki Android kullanıcılarına push göndermekten vazgeçeriz', 'Jpush gibi yerel bir sağlayıcıyı sisteme takarız; geri kalan boru hattı değişmez', 'Tüm push altyapısını sıfırdan yeniden yazarız', 'Push yerine bu kullanıcılara her şeyi SMS ile göndeririz'], answer: 1,
      explain: 'Genişletilebilirlik = sağlayıcıyı kolayca takıp çıkarabilmek. Pazar değişince sadece sağlayıcı katmanı değişir.' },

    { id: 'c10-order', after: 'improved-design', type: 'order', title: 'Gönderim sırası', q: 'Geliştirilmiş tasarımda bir bildirimin yolculuğunu sıraya diz.',
      items: ['Servis, bildirim sunucusunun API’sini çağırır', 'Sunucu user info, device token ve bildirim ayarını cache/DB’den çeker', 'Olay türüne uygun kuyruğa konur (ör. iOS PN)', 'Worker’lar kuyruktan olayları çeker', 'Worker’lar bildirimi üçüncü parti servise gönderir', 'Üçüncü parti servis bildirimi cihaza ulaştırır'],
      explain: 'Kuyruk ortada durduğu için sunucu worker’ı, worker da sunucuyu beklemez; her katman kendi başına ölçeklenir.' },

    { id: 'c10-api', after: 'notification-servers', type: 'choice', title: 'Sunucunun işi mi?', q: 'Hangisi bildirim sunucusunun görevlerinden biri DEĞİLDİR?',
      options: ['Servislere bildirim gönderme API’si sunmak', 'E-posta, telefon gibi alanlarda temel doğrulama yapmak', 'Bildirimi cihaza bizzat teslim etmek', 'Olayı paralel işlensin diye kuyruğa koymak'], answer: 2,
      explain: 'Teslimatı üçüncü parti servisler (APNs, FCM, SMS/e-posta sağlayıcıları) yapar; sunucu veriyi hazırlayıp kuyruğa bırakır.' },

    { id: 'c10-iso', after: 'message-queues-per-channel', type: 'choice', title: 'Kesinti', q: 'Kanal başına ayrı kuyruk varken SMS sağlayıcısı 15 dakika çöktü. Ne olur?',
      options: ['Tüm kanallar durur, çünkü kuyruklar aynı sunucuda', 'Sadece SMS kuyruğu birikir; push ve e-posta akmaya devam eder', 'SMS bildirimleri kalıcı olarak silinir', 'Push bildirimleri otomatik olarak SMS’e çevrilir'], answer: 1,
      explain: 'Ayrı kuyruklar arızayı izole eder; SMS kuyruğu da bu sırada tampon görevi görür. Simülasyonda ortak kuyruğu dene, farkı göreceksin.' },

    { id: 'c10-workers', after: 'workers', type: 'choice', title: 'Ölçekle', q: 'Android PN kuyruğu sürekli uzuyor, diğer kuyruklar normal. En doğrudan çözüm?',
      options: ['Bildirim sunucusu sayısını artırmak', 'Android PN kuyruğunun worker sayısını artırmak', 'Android bildirimlerini iOS kuyruğuna yönlendirmek', 'Kuyruğu kaldırıp sunucudan direkt göndermek'], answer: 1,
      explain: 'Kuyruk uzunluğu “tüketici yetişemiyor” demek. Her kanalın worker grubu ayrı ölçeklenir.' },

    { id: 'c10-cache', after: 'cache-and-db', type: 'choice', title: 'Ne cache’lenir?', q: 'Bildirim sisteminde cache’te tipik olarak hangileri tutulur?',
      options: ['Kullanıcı bilgisi, cihaz bilgisi ve bildirim şablonları', 'Sadece gönderilmiş bildirimlerin tam arşivi', 'Üçüncü parti sağlayıcıların şifreleri', 'Kuyruktaki olayların kendisi'], answer: 0,
      explain: 'Her gönderimde gereken ve sık okunan veriler cache’te; kalıcı kullanıcı/bildirim/ayar verisi DB’de.' },

    { id: 'c10-loss', after: 'prevent-data-loss', type: 'choice', title: 'Kural', q: 'Bildirim sistemi için hangisi KABUL EDİLEMEZ?',
      options: ['Bir bildirimin birkaç saniye gecikmesi', 'İki bildirimin sırasının değişmesi', 'Bir bildirimin sessizce kaybolması', 'Zirve saatinde kuyrukların uzaması'], answer: 2,
      explain: 'Gecikme ve sıra değişimi tolere edilebilir; kayıp edilemez. Notification log + retry bunu sağlar.' },

    { id: 'c10-dedupe', after: 'exactly-once-dedupe', type: 'custom', title: 'Dedupe anahtarı', q: 'Olay akışı: E101, E102, E101, E103, E102. Önce dedupe KAPALI, sonra AÇIK oynat ve telefona kaç bildirim düştüğünü izle.',
      mount(el, api) {
        const EV = ['E101', 'E102', 'E101', 'E103', 'E102'];
        el.innerHTML = `<div class="simctl"><button id="c10d-tg" aria-pressed="false">Dedupe: KAPALI</button><button class="primary" id="c10d-go">Akışı oynat</button></div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:10px">
            <div><small class="muted">Gelen olaylar</small><div id="c10d-in" style="display:flex;flex-wrap:wrap;gap:4px;min-height:30px;margin-top:4px"></div></div>
            <div><small class="muted">Görülen ID defteri</small><div id="c10d-led" style="display:flex;flex-wrap:wrap;gap:4px;min-height:30px;margin-top:4px"></div></div>
            <div><small class="muted">Telefon</small><div id="c10d-ph" style="display:grid;gap:4px;min-height:30px;margin-top:4px;padding:6px;border:2px solid #ffffff2a;border-radius:14px;max-width:180px"></div></div>
          </div><p class="muted" id="c10d-msg" style="margin-top:8px"></p><div id="c10d-q" hidden style="display:grid;gap:8px;margin-top:8px"></div>`;
        const $ = s => el.querySelector(s);
        let on = false, timer = 0, busy = false, done = false; const ran = new Set();
        const chip = (t, bg, fg = '#041c20') => { const c = mk('span', '', t); c.style.cssText = `display:inline-block;padding:3px 8px;border-radius:9px;font-size:13px;font-weight:700;background:${bg};color:${fg}`; return c; };
        $('#c10d-tg').onclick = () => { if (busy) return; on = !on; $('#c10d-tg').textContent = 'Dedupe: ' + (on ? 'AÇIK' : 'KAPALI'); $('#c10d-tg').setAttribute('aria-pressed', String(on)); };
        const finish = n => {
          busy = false; ran.add(on);
          $('#c10d-msg').textContent = on ? `Dedupe açık: tekrar gelen E101 ve E102 defterde bulundu ve atıldı. Telefonda ${n} bildirim.` : `Dedupe kapalı: telefon ${n} bildirim gösterdi; E101 ve E102 ikişer kez geldi. Kullanıcı rahatsız.`;
          if (ran.size === 2 && !done) showQ(); else if (!done) $('#c10d-msg').textContent += on ? ' Şimdi kapalıyken de dene.' : ' Şimdi dedupe’yi açıp tekrar oynat.';
        };
        $('#c10d-go').onclick = () => {
          if (busy) return; busy = true; clearInterval(timer);
          ['#c10d-in', '#c10d-led', '#c10d-ph'].forEach(s => $(s).innerHTML = ''); $('#c10d-msg').textContent = '…';
          const seen = new Set(); let i = 0, shown = 0;
          const step = () => {
            if (i >= EV.length) { clearInterval(timer); finish(shown); return; }
            const id = EV[i++]; const dup = seen.has(id);
            if (on && dup) { $('#c10d-in').append(chip(id + ' ✗', '#ff5d73')); }
            else {
              $('#c10d-in').append(chip(id, '#5ee6a8'));
              if (on) { seen.add(id); $('#c10d-led').append(chip(id, '#ffd166')); }
              const n = mk('div', '', 'Bildirim ' + id); n.style.cssText = `font-size:13px;padding:4px 6px;border-radius:8px;background:${!on && seen.has(id) ? '#ff5d7340' : '#ffffff14'}`; seen.add(id); $('#c10d-ph').append(n); shown++;
            }
          };
          if (reduced()) { while (i < EV.length) step(); finish(shown); } else timer = setInterval(step, 450);
        };
        const showQ = () => {
          const q = $('#c10d-q'); q.hidden = false; q.innerHTML = ''; q.append(mk('b', '', 'Dedupe ile exactly-once teslim garanti edilir mi?'));
          [['Evet; ID defteri her duplikasyonu yakalar', 0], ['Hayır; duplikasyon büyük ölçüde azalır ama dağıtık sistemde tam garanti yoktur', 1], ['Sadece retry kapatılırsa garanti olur', 0]].forEach(([t, ok]) => {
            const b = mk('button', 'opt', t);
            b.onclick = () => { if (done) return; if (ok) { b.classList.add('right'); done = true; api.solved('Örneğin sağlayıcı teslim edip cevabı zaman aşımına uğrarsa, retry ikinci kez teslim edebilir. Hedef: kaybetmemek, duplikasyonu en aza indirmek.'); } else { b.classList.add('wrong'); api.fail('Dağıtık sistemde ağ ve zaman aşımları var; defter her durumu göremez. Retry’ı kapatmak ise kayıp demek.'); } };
            q.append(b);
          });
        };
        const obs = new MutationObserver(() => { if (!el.isConnected) { clearInterval(timer); obs.disconnect(); } }); obs.observe(document.body, { childList: true, subtree: true });
      } },

    { id: 'c10-tpl', after: 'notification-template', type: 'choice', title: 'Şablon', q: 'Pazarlama ekibi her gün benzer biçimde milyonlarca “sepetinde ürün kaldı” bildirimi gönderiyor. Şablon kullanmanın faydası hangisi DEĞİLDİR?',
      options: ['Tüm bildirimlerde tutarlı biçim', 'Daha az hata payı', 'Her bildirimi sıfırdan yazmamak, zaman kazanmak', 'Duplikasyonu tamamen ortadan kaldırmak'], answer: 3,
      explain: 'Şablon biçimi standartlaştırır ve iş yükünü azaltır; duplikasyonla ilgisi yok, o dedupe’nin işi.' },

    { id: 'c10-optin', after: 'notification-settings', type: 'choice', title: 'Ne zaman kontrol?', q: 'Bir kullanıcı SMS kanalında opt_in = false. Bu kontrol nerede ve ne zaman yapılmalı?',
      options: ['Cihaz bildirimi aldıktan sonra, kullanıcı şikayet ederse', 'Göndermeden ÖNCE; kanal için opt-in yoksa bildirim hiç yola çıkmaz', 'Haftada bir toplu temizlikle', 'Sadece pazarlama bildirimlerinde, diğerlerinde gerekmez'], answer: 1,
      explain: 'Ayarlar kanal bazında tutulur (user_id, channel, opt_in) ve her gönderimden önce kontrol edilir.' },

    { id: 'c10-rl', after: 'notification-rate-limiting', type: 'choice', title: 'Neden sınır?', q: 'Bir kullanıcıya gönderilen bildirim sayısını neden sınırlarız?',
      options: ['Sağlayıcı faturası düşsün diye; başka nedeni yok', 'Bunalan kullanıcı bildirimleri tamamen kapatabilir ve onu kalıcı olarak kaybederiz', 'Kuyruklar dolmasın diye', 'Exactly-once garanti edilsin diye'], answer: 1,
      explain: 'Frequency capping kullanıcının güvenini korur. Son tasarımda bildirim sunucusuna eklenir.' },

    { id: 'c10-retry', after: 'retry-mechanism', type: 'order', title: 'Retry döngüsü', q: 'Sağlayıcı hata verdiğinde olanları sıraya diz.',
      items: ['Üçüncü parti servis gönderimi başarısız yanıtlar', 'Bildirim yeniden denenmek üzere kuyruğa geri konur', 'Worker önceden tanımlı sayıda yeniden dener', 'Sorun sürerse geliştiricilere alarm gönderilir'],
      explain: 'Sınırsız deneme sistemi kilitler; hiç denememek veri kaybettirir. Belirli sayıda deneme + alarm dengeli yol.' },

    { id: 'c10-sec', after: 'push-security', type: 'choice', title: 'Güvenlik', q: 'Push API’si appKey/appSecret olmadan herkese açık olsaydı en büyük risk ne olurdu?',
      options: ['Bildirimler biraz gecikirdi', 'Kötü niyetli biri sistemimizi kullanıcılarımıza spam atmak için kullanabilirdi', 'Şablonlar bozulurdu', 'Cache doluluk oranı düşerdi'], answer: 1,
      explain: 'Sadece doğrulanmış istemciler push gönderebilmeli; aksi halde sistem bir spam fabrikasına döner.' },

    { id: 'c10-mon', after: 'monitor-queued', type: 'choice', title: 'Grafik', q: 'İzleme panelinde iOS PN kuyruğundaki bildirim sayısı son 10 dakikadır sürekli yükseliyor. Bu ne anlama gelir?',
      options: ['Her şey yolunda; kuyruk dolu olması iyidir', 'Worker’lar olayları yeterince hızlı işleyemiyor; worker eklenmeli', 'Kullanıcılar opt-out oluyor', 'Bildirim sunucuları çöktü'], answer: 1,
      explain: 'Ana metrik kuyrukta bekleyen bildirim sayısı. Yükseliyorsa tüketici yetişemiyor: teslimat gecikmeden worker ekle.' },

    { id: 'c10-life', after: 'events-tracking', type: 'custom', title: 'Yaşam döngüsü', q: 'Token “start”ta. Her adımda geçerli bir sonraki durumu tıkla ve bildirimi kullanıcının tepkisine (click ya da unsubscribe) kadar götür.',
      mount(el, api) {
        const ST = ['start', 'pending', 'sent', 'deliver', 'click', 'unsubscribe', 'error'];
        const OK = { start: ['pending'], pending: ['sent', 'error'], sent: ['deliver', 'error'], deliver: ['click', 'unsubscribe'] };
        const HINT = (a, b) => b === 'start' ? 'Yaşam döngüsü geri gitmez; start sadece başlangıçtır.'
          : a === 'start' ? 'Önce sıraya girmesi (pending) gerekir.'
          : (b === 'deliver' && a === 'pending') ? 'Önce gönderilmesi (sent) gerekir.'
          : (b === 'click' || b === 'unsubscribe') ? 'Kullanıcı ancak cihazına teslim edilmiş (deliver) bir bildirime tepki verebilir.'
          : (b === 'error' && a === 'deliver') ? 'Bu modelde teslimden sonra error yok; hata pending ya da sent aşamasında görülür.'
          : ST.indexOf(b) < ST.indexOf(a) ? 'Yaşam döngüsü geri gitmez.' : 'Bu geçiş geçerli değil.';
        el.innerHTML = `<div id="c10l-st" style="display:flex;flex-wrap:wrap;gap:8px"></div>
          <div class="simhud" id="c10l-cnt" style="margin-top:10px"></div><p class="muted" id="c10l-msg" style="margin-top:6px">Şu an: start. Sıradaki durumu seç.</p>`;
        const $ = s => el.querySelector(s);
        let cur = 'start', done = false; const cnt = { pending: 0, sent: 0, deliver: 0, click: 0, unsubscribe: 0, error: 0 };
        const btns = {};
        ST.forEach(s => { const b = mk('button', '', s); b.style.minWidth = '92px'; b.onclick = () => go(s); btns[s] = b; $('#c10l-st').append(b); });
        const paint = () => {
          ST.forEach(s => { const b = btns[s]; b.setAttribute('aria-pressed', String(s === cur)); b.style.outline = s === cur ? '3px solid #ffd166' : ''; b.style.fontWeight = s === cur ? '800' : ''; });
          const c = $('#c10l-cnt'); c.innerHTML = ''; Object.entries(cnt).forEach(([k, v]) => c.append(stat(k, String(v), k === 'error' && v ? 'bad' : (k === 'click' && v ? 'good' : ''))));
        };
        const shake = b => { if (!reduced() && b.animate) b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 260 }); b.style.borderColor = '#ff5d73'; setTimeout(() => { b.style.borderColor = ''; }, 500); };
        const go = s => {
          if (done) return;
          if (!(OK[cur] || []).includes(s)) { shake(btns[s]); api.fail(HINT(cur, s)); return; }
          cur = s; cnt[s]++;
          if (s === 'error') { $('#c10l-msg').textContent = 'error: analytics bir hata saydı. Retry mekanizması olayı yeniden kuyruğa koyar; token tekrar pending’e döndü.'; cur = 'pending'; cnt.pending++; paint(); return; }
          paint();
          if (s === 'click' || s === 'unsubscribe') {
            done = true;
            const rate = cnt.deliver ? Math.round(100 * cnt.click / cnt.deliver) : 0;
            $('#c10l-msg').textContent = `Bitti. Sayaçlar: pending ${cnt.pending}, sent ${cnt.sent}, deliver ${cnt.deliver}, ${s} 1. Tıklama oranı = click / deliver = %${rate}. Analytics milyonlarca token için aynı sayaçlardan open/click/engagement oranlarını hesaplar.`;
            api.solved('start → pending → sent → deliver → click/unsubscribe; pending ve sent’ten error’a düşülebilir. Sunucu pending’i, worker sent’i, cihaz click’i bildirir.');
          } else $('#c10l-msg').textContent = `Şu an: ${s}. Sıradaki?`;
        };
        paint();
      } },

    { id: 'c10-final', after: 'updated-design', type: 'buckets', title: 'Nerede yaşar?', q: 'Son tasarımdaki her özelliği ait olduğu bileşene yerleştir.', buckets: ['Bildirim sunucusu', 'Worker', 'Cihaz'],
      items: [{ text: 'appKey/appSecret doğrulaması', bucket: 0 }, { text: 'Rate limiting', bucket: 0 }, { text: 'Opt-in kontrolü', bucket: 0 }, { text: '“pending” olayı', bucket: 0 },
        { text: 'Event ID ile dedupe', bucket: 1 }, { text: 'Şablonu doldurmak', bucket: 1 }, { text: 'Notification log’a yazmak', bucket: 1 }, { text: 'Hata olunca yeniden denemek', bucket: 1 }, { text: '“sent” olayı', bucket: 1 },
        { text: '“click” takibi', bucket: 2 }],
      explain: 'Sunucu kapıdaki bekçi (kim, ne kadar, izinli mi?); worker güvenilir teslimatın sahibi (dedupe, şablon, log, retry); cihaz kullanıcı tepkisini raporlar.' },
  ],
};
