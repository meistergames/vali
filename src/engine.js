/* Vali — simülasyon motoru. DOM yok; tarayıcıda global, Node'da module.exports.
   Durum G düz JSON'dur (localStorage'a olduğu gibi yazılır): fonksiyon ve döngü yok.
   Önbellek (bağlantı, kapsama, toplamlar) G'nin dışında, WeakMap'te tutulur. */
'use strict';

const VERSION = 4;
const DAYS_PER_MONTH = 30;
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

// Arazi
const T_GRASS = 0, T_WATER = 1, T_FOREST = 2, T_ROCK = 3;
// Bölgeler
const Z_NONE = 0, Z_RES = 1, Z_FARM = 2, Z_COM = 3;
// Tekil binalar (G.sv). 9 = Valilik (eski kayıtlarla uyum için değişmez)
const S_NONE = 0, S_FOUNTAIN = 1, S_POLICE = 2, S_SCHOOL = 3, S_CLINIC = 4, S_LUMBER = 5, S_QUARRY = 6, S_COAL = 7, S_IRON = 8,
  S_GOV = 9, S_SQUARE = 10, S_SITE = 11, S_LANDMARK = 12, S_SMALLSQ = 13, S_BIGSQ = 14, S_HIPPO = 15, S_FIRE = 16, S_LEVEE = 17,
  S_MILL = 18, S_BARRACKS = 19, S_PSTATION = 20, S_FSTATION = 21, S_PORT = 22, S_PIER = 23, S_POWER = 24, S_HYDRO = 25, S_FACTORY = 26, S_TRAM = 27, S_DUMP = 28, S_RANCH = 29, S_BUS = 30, S_CEMENT = 31, S_LYCEUM = 32, S_HOSPITAL = 33, S_GAS = 34,
  S_METRO = 35, S_RECYCLE = 36, S_NUCLEAR = 37, S_TECH = 38, S_SOLAR = 39, S_WIND = 40, S_VFARM = 41, S_FUSION = 42,
  S_FAYTON = 43, S_ATOLYE = 44, S_HAN = 45, S_SANAYI = 46, S_AVM = 47, S_LOJ = 48, S_TIYATRO = 49, S_SAHA = 50, S_SINEMA = 51, S_TAPINAK = 52, S_KIZKULE = 53, S_SARAY = 54, S_GOZCU = 55, S_MARANGOZ = 56, S_DOKUM = 57, S_DEPO = 58;
// Maden yatakları (G.dep)
const D_COAL = 1, D_IRON = 2;
const RES = ['kereste', 'tas', 'komur', 'demir', 'cimento'];
const RES_NAME = { kereste: 'Kereste', tas: 'Taş', komur: 'Kömür', demir: 'Demir', cimento: 'Çimento', para: 'Hazine payı' };

/* Denge tablosu: bütün sayılar burada, tek yerden ayarlanır.
   1850 dönemi için gerçeğe yakın oranlar: nüfusun ~%60'ı tarımla geçinir, kişi başı ayda 1 birim gıda. */
const B = {
  startMoney: 4000,
  loan: { base: 4000, months: 18, term: 120 },
  cost: { road: 12, roadForest: 20, bridge: 140, zone: 3, zoneForest: 10, bulldoze: 3, rail: 30, railBridge: 220, levee: 25, overpass: 90, tunnel: 70, tunnelRail: 100 },
  upkeep: { road: 0.6, bridge: 3, gov: 12, rail: 0.8, levee: 0.2 },   // aylık
  ranchFood: 480,                    // hayvan çiftliği: yaklaşık 50 tarla karesinin gıdası
  millBoost: 3,                   // değirmenin çevresindeki tarlalarda verim artışı
  pierFood: 20,                      // iskele başına aylık balık (gıda)
  port: { food: 1.4, res: 1.25, reg: 1 },   // nehir limanı: gıda ve kaynak satışında çarpan, bölge talebine aylık ek
  barracks: { food: 40, coal: 8 },   // kışlanın aylık tüketimi
  hippo: { base: 25, perRoot: 1.6, perReg: 0.1, raceMonth: 5, raceMul: 3, raceHap: 4 },   // bilet geliri; mayıs sonunda büyük yarış (ay sonu hesabında tarih hazirana geçmiş olur)
  railPrice: 0.5,                    // demiryoluna bağlı üretimin satış fiyatına ek
  regrow: 0.02,                      // ormanın yanındaki boş çayırın aylık ağaçlanma olasılığı (başlangıçtaki orman miktarına kadar)
  // İş sayıları "geçindirdiği kişi" cinsindendir (çalışan + ailesi): 1850'de hane başına yaklaşık iki kişi
  power: { plant: 900, hydro: 450, landmark: 1500, coal: 20, factoryUse: 150, tramUse: 30 },   // elektrik birimi yaklaşık bir kişinin tüketimi
  factory: { income: 220, coal: 8, iron: 8 },
  // Eksik hammadde dışarıdan alınır: satış fiyatının katı (demiryolu ucuz, karayolu pahalı) ve aylık üst sınır
  imp: { rail: 1.5, port: 1.4, road: 2.2, max: 5000 },
  depoCap: 1000,                     // her depo her kaynaktan bu kadar fazla tutar
  dumpCap: 2500,                      // bir çöp alanının hizmet ettiği kişi
  resCap: [0, 6, 14, 28, 56, 110, 220],            // konut seviyesine göre kişi
  /* Tarım yöntemi (kare başına, G.up): bonus değirmeninkiyle toplanır; up aylık gider; cost bir önceki yöntemden geçiş, suya yakınsa sulama yarı fiyat */
  farmTech: [null, { name: 'Geleneksel tarım', bonus: 0, cost: 0, up: 0, year: 0 }, { name: 'Sulama', bonus: 0.5, cost: 40, up: 0.3, year: 0 }, { name: 'Gübre ve makine', bonus: 1.2, cost: 110, up: 0.8, year: 1900 }, { name: 'Modern tarım', bonus: 2.5, cost: 320, up: 2, year: 1960 }],
  farmJobs: [0, 6, 11],              // tarla seviyesine göre çiftçi aile
  comJobs: [0, 7, 16, 30, 60, 110, 220],           // ticaret seviyesine göre işçi aile
  govJobs: 12,
  buildDays: { 1: 5, 2: 4, 3: 8 },   // bölge türüne göre inşaat süresi (gün)
  wage: { c: 2, i: 2.6, e: 3.2, o: 4, v: 9 },            // kişi başı aylık kazanç, vergi bunun üzerinden
  comProfit: 1.0,                    // ticaretle geçinen kişi başına aylık kâr (müşteri doluluğuyla)
  foodPerFarmer: 1.6, foodPerPerson: 1.0,
  regStart: 12, regGrowth: 3.5,      // bölgenin şehrin ürünlerine talebi (dış yol bağlanınca başlar)
  exportPrice: 0.4,                  // fazla gıdanın birimi başına hazineye pazar resmi
  comShare: 0.14,                    // nüfusun ne kadarı ticaret ve zanaatta çalışır
  stockCap: 600,                     // ambarda tutulan en çok kaynak; fazlası kendiliğinden satılır
  price: { kereste: 0.9, tas: 0.6, komur: 1.3, demir: 2.2, cimento: 1.4 },   // birim satış fiyatı (hazineye giren pay)
  deliverPerMonth: 45,               // şantiyeye ayda taşınan en çok kaynak (her tür için; demiryoluyla iki katı)
  deliverMoney: 500,
  // Ambar büyütme: seviye başına her kaynaktan tutulan miktar ve o seviyeye çıkma bedeli
  ambar: [600, 2000, 5000, 15000, 50000, 150000, 500000, 1500000, 5000000, 15000000, 50000000, 100000000],
  ambarCost: 0.4,                    // bedel = yeni kapasite × 0,4                 // görevin hazine payından ayda aktarılan en çok para
  taxNeutral: 10,
  /* Pazar doygunluğu: satılan mal pazarın büyüklüğüne yaklaştıkça her yeni işyeri daha az kazandırır.
     goods: imalat, food: gıda satışı, res: kaynak satışı. [taban, kişi başı, bölge talebi başına] */
  market: { goods: [120, 0.22, 0.4], food: [200, 0, 0.3], res: [250, 0, 0.35] },
  cityCost: 0.24,                    // büyük şehrin kişi başı idare gideri (temizlik, aydınlatma, memur); 600 kişiden sonra kademeli
  expect: { size: 26, era: 12 },     // şehir büyüdükçe ve çağ ilerledikçe halkın beklentisi artar (memnuniyetten düşülür)
  growth: { base: 16, per: 0.012 },  // bir ayda en çok gelen kişi
  traffic: { cap: 34, win: 3 },       // toprak yol karesi başına taşınabilen yolculuk; yoğunluk 7×7 pencerede ölçülür
  /* Yol sınıfları: şehir büyüdükçe yollar yükseltilir. cap: taşıma kapasitesi çarpanı, up: bakım çarpanı, cost: kare başına yükseltme */
  roadGrade: [
    { name: 'Toprak yol', cap: 1, up: 1 },
    { name: 'Parke taşı yol', year: 1870, cost: 30, cap: 1.7, up: 1.5 },
    { name: 'Asfalt cadde', year: 1925, cost: 75, cap: 2.8, up: 2.4 },
    { name: 'Bulvar', year: 1955, cost: 170, cap: 4.6, up: 3.8 },
  ],
  maxTax: 25,
  /* Kolay başlangıçtan dengeye: ilk 5 yıl hiçbiri yok, 20. yıla kadar yavaşça devreye girer ve şehrin büyüklüğüyle artar (tight).
     share: aylık fazlanın merkeze giden payı dilimlidir: ilk kuruştan [0], kişi başı fazla büyüdükçe son kuruştan [1]'e yaklaşır
     (rich: dilimin genişliği, kişi başı). Hep 1'den küçük olduğu için daha çok kazanan her zaman daha çok elinde tutar · price: inşaat fiyatlarına en çok eklenen kat (1 = iki katı) */
  ease: { from: 5, to: 20, p0: 200, p1: 8000, share: [0.1, 0.85], rich: 0.12, price: 1 },
  /* Eskime: life yıl sorunsuz; sonraki life × 0,6 yılda çıktı ve kapsam azalır, bakım artar. renew: yenileme bedeli (kuruluş + yükseltme değerinin payı) */
  wear: { life: 40, late: 0.6, out: 0.3, rad: 0.2, up: 0.1, renew: 0.2 },
  itibarSlots: [0, 45, 70, 90],      // aynı anda kaç ferman yürürlükte olabilir: her eşik bir tane
};
/* Hizmet ömrü (yıl): burada olmayanlar B.wear.life; 0 = eskimez (eserler, set) */
const LIFE = { fayton: 20, bus: 25, tram: 35, metro: 50, hospital: 45, nuclear: 45, solar: 30, wind: 30, smallsq: 60, square: 60, bigsq: 60, hippo: 60, pier: 30, levee: 0, site: 0, gozcu: 0, kizkule: 0, saray: 0, tapinak: 0 };

/* Fermanlar: valinin şehir geneli kararları. per: kişi başı aylık gider; hap: gruplara memnuniyet etkisi.
   Etkilerin sayıları burada, uygulandıkları yer has(G, ...) ile aranabilir. */
const FERMAN = {
  imar: { name: 'Kâgir yapı nizamnamesi', year: 1850, per: 0, price: 1.1, fire: 0.5, hap: {}, plus: 'Yangın riski yarıya iner', minus: 'İnşaat %10 pahalanır' },
  tohum: { name: 'Çiftçiye tohum yardımı', year: 1850, farm: 0.12, yield: 1.15, hap: { c: 5 }, plus: 'Tarla ürünü %15 artar, çiftçiler memnun olur', minus: 'Tarlada çalışan kişi başına gider' },
  bekci: { name: 'Gece bekçileri', year: 1850, per: 0.03, hap: { c: 2, i: 2, e: 5, o: 3, v: 5 }, plus: 'Herkes güvende hisseder, en çok esnaf ve varlıklılar', minus: 'Bekçi maaşları' },
  pazar: { name: 'Pazar vergisi indirimi', year: 1850, cut: 0.6, reg: 1.5, hap: { e: 8 }, plus: 'Esnaf memnun olur, bölge talebi daha hızlı artar', minus: 'Esnaf ve ticaret vergisi %40 azalır' },
  luks: { name: 'Lüks vergisi', year: 1850, tax: 1.5, hap: { v: -12, i: 3, c: 2 }, plus: 'Varlıklılardan %50 fazla vergi, işçi ve çiftçi memnun olur', minus: 'Varlıklılar çok kızar' },
  iskan: { name: 'Göçmenlere iskân desteği', year: 1855, per: 0.05, grow: 1.4, hap: { i: -2 }, plus: 'Boş konut ve iş varken göç %40 hızlanır', minus: 'Kişi başına gider, işçiler rekabetten yakınır' },
  egitim: { name: 'Zorunlu eğitim', year: 1869, per: 0.04, school: 0.25, rate: 0.24, hap: { o: 5, i: 2, c: -3 }, plus: 'İşsizler iki kat hızlı eğitimli mesleğe geçer', minus: 'Okul giderleri, çiftçiler tarlada el ister' },
  ulasim: { name: 'Ucuz toplu taşıma', year: 1875, per: 0.06, cov: 'transit', ride: 1.35, hap: { i: 3, o: 2, e: 2 }, plus: 'Hatların çevresinde trafik belirgin azalır', minus: 'Hatlardan yararlanan kişi başına gider' },
  sanayi: { name: 'Sanayi denetimi', year: 1890, goods: 0.85, dirt: 0.5, hap: { i: 4 }, plus: 'Kirliliğin rahatsızlığı yarıya iner, işçiler memnun olur', minus: 'İmalat geliri %15 azalır' },
  yesil: { name: 'Yeşil şehir programı', year: 1985, per: 0.08, dirt: 0.5, watt: 0.85, hap: { o: 4, v: 4, i: 1, e: 1 }, plus: 'Elektrik tüketimi %15, kirliliğin rahatsızlığı yarı yarıya azalır', minus: 'Kişi başına gider' },
};
const has = (G, k) => !!(G.ferman && G.ferman[k] != null);
const fv = (G, k, prop) => has(G, k) ? FERMAN[k][prop] : 1;

/* Tekil binalar: maliyet, bakım, kapsama yarıçapı, iş, üretim */
const SVD = {
  fountain: { code: S_FOUNTAIN, name: 'Çeşme', cost: 80, upkeep: 3, radius: 5, cover: 'water' },
  smallsq: { code: S_SMALLSQ, name: 'Köşe meydanı', cost: 90, upkeep: 1.5, radius: 3, cover: 'square' },
  square: { code: S_SQUARE, name: 'Meydan', cost: 260, upkeep: 4, radius: 6, cover: 'square', w: 2, h: 2 },
  bigsq: { code: S_BIGSQ, name: 'Yuvarlak meydan', cost: 650, upkeep: 8, radius: 9, cover: 'square', w: 3, h: 3, minP: 300 },
  fire: { code: S_FIRE, name: 'İtfaiye', cost: 300, upkeep: 9, radius: 8, cover: 'fire', jobs: 8 },
  hippo: { code: S_HIPPO, name: 'Hipodrom', cost: 1800, upkeep: 26, radius: 16, cover: 'fun', jobs: 12, w: 4, h: 3, minP: 600 },
  barracks: { code: S_BARRACKS, name: 'Kışla', cost: 2500, upkeep: 55, w: 3, h: 2, minP: 500 },
  levee: { code: S_LEVEE, name: 'Set', cost: 25, radius: 2, cover: 'flood', line: true },
  mill: { code: S_MILL, name: 'Değirmen', cost: 240, upkeep: 2, radius: 5, cover: 'mill', jobs: 4 },
  pstation: { code: S_PSTATION, name: 'Yolcu istasyonu', edu: true, cost: 400, upkeep: 6, radius: 8, cover: 'transit', jobs: 6, w: 2, h: 1, needRail: true },
  fstation: { code: S_FSTATION, name: 'Yük istasyonu', cost: 450, upkeep: 6, radius: 7, cover: 'freight', jobs: 10, w: 2, h: 1, needRail: true },
  port: { code: S_PORT, name: 'Liman', cost: 900, upkeep: 10, jobs: 14, w: 2, h: 2, minP: 250, needWater: true },
  pier: { code: S_PIER, name: 'İskele', cost: 120, upkeep: 1, jobs: 4, onWater: true },
  // 1930 sonrası
  bus: { code: S_BUS, name: 'Otobüs durağı', cost: 250, upkeep: 4, route: 22, cover: 'transit', jobs: 3, year: 1930 },
  lyceum: { code: S_LYCEUM, name: 'Lise', edu: true, cost: 900, upkeep: 18, radius: 11, cover: 'school', jobs: 16, year: 1930 },
  hospital: { code: S_HOSPITAL, name: 'Hastane', edu: true, cost: 1400, upkeep: 25, radius: 13, cover: 'clinic', jobs: 24, year: 1930 },
  cement: { code: S_CEMENT, name: 'Çimento fabrikası', cost: 900, jobs: 20, out: 'cimento', rate: 30, need: 'rock', year: 1930 },
  gas: { code: S_GAS, name: 'Doğalgaz santrali', cost: 4000, upkeep: 60, jobs: 16, w: 2, h: 2, year: 1955, dirty: 2 },
  // 1970 sonrası: bilgi çağı
  metro: { code: S_METRO, name: 'Metro istasyonu', cost: 3000, upkeep: 22, radius: 12, cover: 'transit', jobs: 12, year: 1975 },
  nuclear: { code: S_NUCLEAR, name: 'Nükleer santral', cost: 15000, upkeep: 150, jobs: 60, w: 2, h: 2, year: 1975 },
  recycle: { code: S_RECYCLE, name: 'Geri dönüşüm tesisi', cost: 5000, upkeep: 30, jobs: 20, w: 2, h: 2, year: 1985, dirty: 1 },
  tech: { code: S_TECH, name: 'Teknopark', edu: true, cost: 9000, upkeep: 30, jobs: 120, w: 3, h: 2, year: 1990 },
  // 2010 sonrası: yeşil çağ
  solar: { code: S_SOLAR, name: 'Güneş tarlası', cost: 6000, upkeep: 12, jobs: 6, w: 2, h: 2, year: 2010 },
  wind: { code: S_WIND, name: 'Rüzgâr türbini', cost: 2200, upkeep: 4, jobs: 2, year: 2010 },
  vfarm: { code: S_VFARM, name: 'Dikey tarım kulesi', cost: 7000, upkeep: 20, jobs: 25, year: 2030 },
  fusion: { code: S_FUSION, name: 'Füzyon santrali', cost: 60000, upkeep: 400, jobs: 120, w: 2, h: 2, year: 2060 },
  ranch: { code: S_RANCH, name: 'Hayvan çiftliği', cost: 2500, upkeep: 15, jobs: 30, w: 3, h: 2, minP: 300 },
  // 1890 sonrası
  power: { code: S_POWER, name: 'Kömür santrali', cost: 1500, upkeep: 20, jobs: 14, w: 2, h: 2, year: 1890, dirty: 3 },
  hydro: { code: S_HYDRO, name: 'Su santrali', cost: 2200, upkeep: 10, jobs: 6, onWater: true, year: 1890 },
  factory: { code: S_FACTORY, name: 'Fabrika', cost: 1200, upkeep: 10, jobs: 40, w: 2, h: 2, year: 1890, dirty: 4 },
  tram: { code: S_TRAM, name: 'Tramvay durağı', cost: 350, upkeep: 5, route: 18, cover: 'transit', jobs: 4, year: 1895 },
  dump: { code: S_DUMP, name: 'Çöp alanı', cost: 400, upkeep: 8, jobs: 6, w: 2, h: 2, year: 1890, dirty: 3 },
  police: { code: S_POLICE, name: 'Karakol', cost: 320, upkeep: 10, radius: 8, cover: 'police', jobs: 8 },
  school: { code: S_SCHOOL, name: 'Mektep', edu: true, cost: 380, upkeep: 12, radius: 7, cover: 'school', jobs: 8 },
  clinic: { code: S_CLINIC, name: 'Hekimhane', edu: true, cost: 420, upkeep: 14, radius: 7, cover: 'clinic', jobs: 10 },
  lumber: { code: S_LUMBER, name: 'Oduncu', cost: 150, jobs: 10, out: 'kereste', rate: 30, need: 'forest' },
  quarry: { code: S_QUARRY, name: 'Taş ocağı', cost: 220, jobs: 12, out: 'tas', rate: 32, need: 'rock' },
  coal: { code: S_COAL, name: 'Kömür ocağı', cost: 360, jobs: 14, out: 'komur', rate: 32, need: 'coal' },
  iron: { code: S_IRON, name: 'Demir madeni', cost: 420, jobs: 14, out: 'demir', rate: 28, need: 'iron' },
  // Her döneme işyeri, eğlence ve turizm
  fayton: { code: S_FAYTON, name: 'Fayton durağı', cost: 120, upkeep: 2, route: 12, cover: 'transit', jobs: 2, year: 1850 },
  atolye: { code: S_ATOLYE, name: 'Dokuma atölyesi', cost: 450, jobs: 24, year: 1850, dirty: 1, inc: 28 },
  depo: { code: S_DEPO, name: 'Depo', cost: 350, upkeep: 2, jobs: 4, year: 1850 },
  marangoz: { code: S_MARANGOZ, name: 'Marangozhane', cost: 500, jobs: 20, year: 1850, inc: 40, use: { kereste: 6 } },
  dokum: { code: S_DOKUM, name: 'Dökümhane', cost: 900, upkeep: 2, jobs: 32, year: 1860, dirty: 2, inc: 80, use: { komur: 4, demir: 3 } },
  han: { code: S_HAN, name: 'Han', cost: 1400, upkeep: 6, jobs: 16, w: 2, h: 2, year: 1850, minP: 150 },
  tiyatro: { code: S_TIYATRO, name: 'Tiyatro', cost: 600, upkeep: 8, radius: 7, cover: 'fun', jobs: 6, year: 1850, minP: 400 },
  saha: { code: S_SAHA, name: 'Futbol sahası', cost: 1600, upkeep: 10, radius: 12, cover: 'fun', jobs: 8, w: 3, h: 2, year: 1910, minP: 800 },
  sinema: { code: S_SINEMA, name: 'Sinema', cost: 900, upkeep: 8, radius: 8, cover: 'fun', jobs: 6, year: 1925, minP: 600 },
  sanayi: { code: S_SANAYI, name: 'Sanayi sitesi', cost: 5000, upkeep: 20, jobs: 90, w: 3, h: 2, year: 1950, dirty: 2, inc: 180 },
  avm: { code: S_AVM, name: 'Alışveriş merkezi', cost: 14000, upkeep: 40, com: 180, radius: 10, cover: 'fun', w: 3, h: 2, year: 1990, minP: 5000 },
  lojistik: { code: S_LOJ, name: 'Lojistik merkezi', cost: 12000, upkeep: 30, jobs: 110, w: 3, h: 2, year: 2015, inc: 250 },
  gozcu: { code: S_GOZCU, name: 'Gözcü kulesi', cost: 1500, res: { tas: 250 }, upkeep: 3, radius: 6, cover: 'square', jobs: 4, year: 1850, minP: 200, unique: true, tour: [25, 0.08] },
  kizkule: { code: S_KIZKULE, name: 'Kız kulesi', cost: 2500, res: { tas: 300 }, upkeep: 4, jobs: 6, onWater: true, year: 1860, minP: 300, unique: true, tour: [35, 0.12] },
  saray: { code: S_SARAY, name: 'Sahil sarayı', cost: 9000, res: { tas: 600, kereste: 300 }, upkeep: 20, radius: 10, cover: 'square', jobs: 40, w: 3, h: 2, needWater: true, year: 1860, minP: 900, unique: true, tour: [90, 0.25] },
  tapinak: { code: S_TAPINAK, name: 'Antik tapınak', cost: 3000, res: { kereste: 150 }, upkeep: 6, radius: 6, cover: 'square', jobs: 12, w: 2, h: 2, year: 1870, minP: 400, unique: true, tour: [45, 0.12] },
  site: { code: S_SITE, name: 'Şantiye', cost: 0, w: 2, h: 2 },
};
const dims = (d) => [d.w || 1, d.h || 1];
// Kare olmayan binalar döndürülebilir: G.prot = 1 iken en ve boy yer değiştirir
const dimsR = (G, d) => { const [w, h] = dims(d); return G.prot && w !== h ? [h, w] : [w, h]; };
/* Üretim tesislerinin seviyeleri: çıktı, iş ve yükseltme maliyeti (ilk kurulum maliyetinin katı) */
const UP = { out: [0, 1, 1.75, 2.5], jobs: [0, 1, 1.4, 1.8], cost: [0, 0, 1.5, 2.5], max: 3 };
/* Nüfus grupları ve duyarlılıkları (1 = ortalama) */
const GRP = ['c', 'i', 'e', 'o', 'v'];
const GRP_NAME = { c: 'Çiftçiler', i: 'İşçiler', e: 'Esnaf ve tüccarlar', o: 'Eğitimliler', v: 'Varlıklılar' };
const GW = {
  c: { edu: 0.6, traffic: 0.4 },
  i: { fun: 1.2, traffic: 0.8 },
  e: { safety: 1.5, power: 1.3, transit: 1.3, traffic: 1.3 },
  o: { edu: 1.6, tax: 1.2, square: 1.2, power: 1.3, traffic: 1.2 },
  v: { traffic: 1.5, tax: 1.6, safety: 1.5, square: 1.6, fun: 1.5, dirt: 2.5, edu: 1.2, power: 1.3 },
};
/* Komşuluk: aynı mahallede oturan grupların birbirine etkisi (komşu grubun mahalledeki payıyla çarpılır) */
const NEAR = { c: { c: 3, v: -4 }, i: { i: 2, v: -6 }, e: { v: 5, i: 2 }, o: { v: 4, i: -4 }, v: { i: -14, c: -7, o: 3 } };
const RADM = [0, 1, 1.35, 1.7];      // hizmet binalarında seviyeye göre etki yarıçapı
const UPGRADABLE = ['police', 'fire', 'school', 'clinic', 'lyceum', 'hospital', 'tram', 'bus', 'fountain', 'square', 'bigsq', 'pstation', 'mill', 'lumber', 'quarry', 'coal', 'iron', 'ranch', 'power', 'hydro', 'factory', 'dump', 'cement', 'gas', 'metro', 'nuclear', 'recycle', 'tech', 'solar', 'wind', 'vfarm', 'fusion', 'fayton', 'depo', 'atolye', 'marangoz', 'dokum', 'han', 'tiyatro', 'saha', 'sinema', 'sanayi', 'avm', 'lojistik'];
/* Biten görevlerin anıtları: iş ve işlev */
const LANDMARK = {
  aqueduct: { name: 'Su idaresi', jobs: 10, text: 'Geniş bir alana su verir; 9 kare çevresinde sağlık hizmeti gibi çalışır, salgın riskini yarıya indirir.' },
  rail: { name: 'Gar', jobs: 16, text: 'Yolcu ve yük istasyonu gibi çalışır: çevresinde ulaşım kolaylaşır, yakındaki ocak ve madenler demiryoluyla satar.' },
  quay: { name: 'Rıhtım', jobs: 14, text: 'Hazır bir nehir limanıdır: gıda ve kaynaklar daha kârlı satılır, iskele kurulabilir.' },
  power: { name: 'Belediye santrali', jobs: 20, text: 'Kömür istemeden 1500 birim elektrik üretir.' },
  sewer: { name: 'Pompa istasyonu', jobs: 12, text: 'Kanalizasyon şebekesi: salgın riski büyük ölçüde düşer, sağlık artar.' },
  univ: { name: 'Darülfünun', jobs: 30, text: 'Bütün şehir eğitim kapsamına girer.' },
  dam: { name: 'Baraj', jobs: 20, text: '2500 birim elektrik üretir ve bütün şehri selden korur.' },
  motorway: { name: 'Karayolları bakım merkezi', jobs: 10, text: 'Asıl etki batı kenarındaki otoyoldadır: şehrin yolları otoyola bağlanınca bölge talebi her ay çok daha hızlı artar.' },
  airport: { name: 'Havalimanı', jobs: 60, text: 'Turist ve tüccar getirir: büyük ziyaretçi geliri ve bölge talebi.' },
  metroline: { name: 'Metro merkezi', jobs: 40, text: 'Bütün şehir ulaşım kapsamına girer.' },
  osb: { name: 'Organize sanayi bölgesi', jobs: 200, text: 'Fabrikalar %50 daha çok gelir getirir, bölge talebi artar.' },
  techuni: { name: 'Teknoloji üniversitesi', jobs: 80, edu: true, text: 'Bütün şehir eğitim kapsamına girer, eğitimlilere iş verir.' },
  expo: { name: 'Kongre ve fuar merkezi', jobs: 60, text: 'Büyük ziyaretçi geliri getirir.' },
  smart: { name: 'Akıllı şehir merkezi', jobs: 30, edu: true, text: 'Bütün hizmet binalarının gideri %25 azalır.' },
  hsr: { name: 'Hızlı tren garı', jobs: 50, text: 'Büyük şehirlere hızlı bağlantı: bölge talebi her ay çok daha hızlı artar.' },
  climate: { name: 'İklim uyum parkı', jobs: 20, text: 'Bütün şehir selden korunur; geniş meydan etkisi.' },
  renew: { name: 'Enerji merkezi', jobs: 40, text: '8000 birim temiz elektrik üretir.' },
  research: { name: 'Araştırma merkezi', jobs: 100, edu: true, text: 'Eğitimlilere iş, şehre itibar ve memnuniyet.' },
  forest: { name: 'Kent ormanı', jobs: 15, text: 'Şehrin büyük bölümünde meydan ve eğlence etkisi, kalıcı memnuniyet.' },
  stadium: { name: 'Stadyum', jobs: 30, text: 'Bütün şehir eğlence kapsamına girer; maç günleri bilet geliri getirir.' },
  victory: { name: 'Zafer anıtı', jobs: 4, text: 'Şehir genelinde kalıcı memnuniyet; geniş meydan etkisi ve ziyaretçi geliri.' },
  tower: { name: 'Saat kulesi', jobs: 6, text: 'Geniş bir alanda meydan etkisi verir; ziyaretçiler her ay hazineye gelir bırakır.' },
};
const isMultiCode = (code) => code === S_HAN || code === S_SANAYI || code === S_AVM || code === S_LOJ || code === S_SAHA || code === S_TAPINAK || code === S_SARAY || code === S_SQUARE || code === S_BIGSQ || code === S_HIPPO || code === S_BARRACKS || code === S_SITE || code === S_LANDMARK ||
  code === S_PSTATION || code === S_FSTATION || code === S_PORT || code === S_POWER || code === S_FACTORY || code === S_DUMP || code === S_RANCH || code === S_GAS || code === S_NUCLEAR || code === S_RECYCLE || code === S_TECH || code === S_SOLAR || code === S_FUSION;
const CODE2KEY = {}; for (const k in SVD) CODE2KEY[SVD[k].code] = k;

/* On yıllık görevler: merkezden gelir, şehirden kaynak toplanıp şantiyeye taşınır */
const PROJECTS = [
  { id: 'aqueduct', year: 1851, name: 'Su kemeri', desc: 'Dağlardaki kaynaktan şehre temiz su getir.', needs: { tas: 600, kereste: 250, para: 2000 }, years: 5,
    reward: 'Kemerin çevresindeki geniş bir alan suya kavuşur, salgın riski azalır.' },
  { id: 'rail', year: 1861, name: 'Demiryolu bağlantısı', desc: 'Şehri ana demiryolu hattına bağla.', needs: { demir: 500, kereste: 400, komur: 300, para: 5000 }, years: 6,
    reward: 'Bölgenin talebi büyük ölçüde artar, kaynaklar daha pahalıya satılır.' },
  { id: 'quay', year: 1871, name: 'Taş köprü ve rıhtım', desc: 'Nehir ticareti için sağlam bir köprü ve rıhtım yap.', needs: { tas: 900, demir: 260, para: 4000 }, years: 5,
    reward: 'Bölge talebi artar, halk memnun olur.' },
  { id: 'tower', year: 1881, name: 'Saat kulesi ve meydan', desc: 'Şehrin simgesi olacak bir saat kulesi dik.', needs: { tas: 700, demir: 180, kereste: 140, para: 4500 }, years: 4,
    reward: 'Şehir genelinde kalıcı memnuniyet artışı.' },
  // Elektrik çağı (1890–1930)
  { id: 'power', year: 1891, name: 'Belediye elektrik santrali', desc: 'Şehri elektrikle aydınlatacak büyük santrali kur.', needs: { tas: 700, demir: 400, komur: 400, para: 8000 }, years: 5,
    reward: 'Kömür istemeyen büyük bir santral: 1500 birim elektrik.' },
  { id: 'sewer', year: 1901, name: 'Kanalizasyon şebekesi', desc: 'Büyüyen şehrin atık suyunu yer altına al.', needs: { tas: 900, demir: 500, para: 10000 }, years: 6,
    reward: 'Salgın riski büyük ölçüde düşer, sağlık artar.' },
  { id: 'univ', year: 1911, name: 'Darülfünun', desc: 'Şehre bir üniversite kazandır.', needs: { tas: 1000, kereste: 400, demir: 300, para: 12000 }, years: 6,
    reward: 'Bütün şehir eğitim kapsamına girer.' },
  { id: 'victory', year: 1921, name: 'Zafer anıtı ve meydanı', desc: 'Şehrin kalbine büyük bir anıt ve tören meydanı yap.', needs: { tas: 1200, demir: 300, para: 10000 }, years: 5,
    reward: 'Şehir genelinde kalıcı memnuniyet ve ziyaretçi geliri.' },
  // Motor çağı (1930–1970)
  { id: 'dam', year: 1931, name: 'Baraj ve hidroelektrik', desc: 'Nehri bir barajla düzenle, şehre büyük elektrik sağla.', needs: { cimento: 1000, demir: 500, tas: 600, para: 15000 }, years: 6,
    reward: '2500 birim elektrik ve bütün şehirde selden korunma.' },
  { id: 'motorway', year: 1941, name: 'Otoyol bağlantısı', desc: 'Şehri ülkenin yeni otoyol ağına bağla.', needs: { cimento: 1400, demir: 400, para: 18000 }, years: 6,
    reward: 'Batı kenarında komşu şehirlere giden otoyol açılır; şehrin yollarını ona bağlayınca bölge talebi çok daha hızlı artar.' },
  { id: 'airport', year: 1951, name: 'Havalimanı', desc: 'Şehre yolcu ve kargo uçakları için bir havalimanı kazandır.', needs: { cimento: 1800, demir: 700, para: 25000 }, years: 6,
    reward: 'Büyük ziyaretçi geliri, bölge talebinde artış.' },
  { id: 'stadium', year: 1961, name: 'Şehir stadyumu', desc: 'Kırk bin kişilik bir stadyum inşa et.', needs: { cimento: 1600, demir: 600, kereste: 300, para: 22000 }, years: 5,
    reward: 'Bütün şehir eğlence kapsamına girer, bilet geliri.' },
  // Bilgi çağı (1970–2010)
  { id: 'metroline', year: 1971, name: 'Metro hattı', desc: 'Şehrin altına ilk metro hattını kaz.', needs: { cimento: 2200, demir: 1000, para: 40000 }, years: 6, reward: 'Bütün şehir ulaşım kapsamına girer.' },
  { id: 'osb', year: 1981, name: 'Organize sanayi bölgesi', desc: 'Sanayiyi tek bir planlı bölgede topla.', needs: { cimento: 1800, demir: 1400, para: 35000 }, years: 6, reward: 'Fabrikalar %50 daha çok gelir getirir, 200 kişiye iş.' },
  { id: 'techuni', year: 1991, name: 'Teknoloji üniversitesi', desc: 'Mühendis yetiştirecek bir üniversite kur.', needs: { cimento: 2000, demir: 700, para: 45000 }, years: 6, reward: 'Bütün şehir eğitim kapsamına girer.' },
  { id: 'expo', year: 2001, name: 'Kongre ve fuar merkezi', desc: 'Uluslararası fuarlar için büyük bir merkez inşa et.', needs: { cimento: 2400, demir: 900, para: 50000 }, years: 5, reward: 'Büyük ziyaretçi geliri.' },
  // Yeşil çağ ve gelecek (2010–2100)
  { id: 'smart', year: 2011, name: 'Akıllı şehir altyapısı', desc: 'Şehrin hizmetlerini tek bir dijital merkezden yönet.', needs: { demir: 1200, cimento: 1500, para: 60000 }, years: 5, reward: 'Bütün hizmet binalarının gideri %25 azalır.' },
  { id: 'hsr', year: 2021, name: 'Hızlı tren bağlantısı', desc: 'Şehri hızlı tren ağına bağla.', needs: { demir: 2200, cimento: 2200, para: 80000 }, years: 6, reward: 'Bölge talebi her ay çok daha hızlı artar.' },
  { id: 'climate', year: 2031, name: 'İklim uyum parkı', desc: 'Sıcak dalgalarına ve sellere karşı şehri koru.', needs: { cimento: 2600, kereste: 800, para: 70000 }, years: 6, reward: 'Bütün şehir selden korunur, geniş meydan etkisi.' },
  { id: 'renew', year: 2041, name: 'Yenilenebilir enerji merkezi', desc: 'Şehrin elektriğini tamamen temiz kaynaklardan üret.', needs: { demir: 1800, cimento: 1800, para: 90000 }, years: 6, reward: '8000 birim temiz elektrik.' },
  { id: 'research', year: 2051, name: 'Araştırma merkezi', desc: 'Geleceğin teknolojilerini geliştirecek bir merkez kur.', needs: { demir: 1500, cimento: 2500, para: 100000 }, years: 6, reward: 'Eğitimlilere iş, itibar ve memnuniyet.' },
  { id: 'forest', year: 2061, name: 'Kent ormanı', desc: 'Şehrin ortasına büyük bir orman ve gök bahçeleri kazandır.', needs: { kereste: 1500, cimento: 1200, para: 80000 }, years: 6, reward: 'Şehrin büyük bölümünde kalıcı memnuniyet.' },
];

/* Şu anki görev; ihtiyaçları şehrin görev başındaki büyüklüğüne göre (eski kayıtlarda sabit) */
const projOf = (G) => G.proj ? Object.assign({}, PROJECTS[G.proj.i], G.proj.needs ? { needs: G.proj.needs } : {}) : null;

/* ---------- yardımcılar ---------- */
function rng(G) { // mulberry32, durum G.rs içinde: kayıt yeniden yüklenince aynı sonuçlar
  let t = (G.rs = (G.rs + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, s) { // değer gürültüsü 0..1
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s) { return vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.15; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ramp = (P, a, b) => clamp((P - a) / (b - a), 0, 1);     // ihtiyaç şehir büyüdükçe belirir
const idx = (G, x, y) => y * G.N + x;
const inMap = (G, x, y) => x >= 0 && y >= 0 && x < G.N && y < G.N;
function neigh4(G, i) {
  const N = G.N, x = i % N, y = (i / N) | 0, r = [];
  if (x > 0) r.push(i - 1); if (x < N - 1) r.push(i + 1); if (y > 0) r.push(i - N); if (y < N - 1) r.push(i + N);
  return r;
}
function around(G, i, R, fn) {   // yarıçap içindeki kareler (daire)
  const N = G.N, x0 = i % N, y0 = (i / N) | 0;
  for (let y = y0 - R; y <= y0 + R; y++) for (let x = x0 - R; x <= x0 + R; x++)
    if (inMap(G, x, y) && (x - x0) ** 2 + (y - y0) ** 2 <= R * R + 1) fn(y * N + x);
}
const yearOf = (G) => G.startYear + Math.floor(G.day / DAYS_PER_MONTH / 12);

/* 0 = kolay başlangıç, 1 = tam denge */
function tight(G, P) { const e = B.ease; return ramp((G.day - (G.eco0 || 0)) / 360, e.from, e.to) * Math.sqrt(ramp(P, e.p0, e.p1)); }
function centerCut(G, P, s) { const [a, m] = B.ease.share, r = P * B.ease.rich; return s > 0 && r > 0 ? tight(G, P) * (a * s + (m - a) * (s - r * (1 - Math.exp(-s / r)))) : 0; }
/* İnşaat fiyat düzeyi: her ocakta yenilenir (G.pl). Ekranda görünen ve ödenen her inşaat bedeli priceOf'tan geçer. */
const priceMul = (G) => (G.pl || 1) * fv(G, 'imar', 'price');
function priceOf(G, v) { const m = priceMul(G); if (m === 1 || !v) return v; const x = v * m; return x >= 200 ? Math.round(x / 10) * 10 : Math.max(1, Math.round(x)); }

/* ---------- yeni oyun ---------- */
function newGame(opts) {
  opts = opts || {};
  const N = opts.N || 96, seed = opts.seed != null ? opts.seed : (Date.now() % 100000);
  const n = N * N, z = () => new Array(n).fill(0);
  const G = {
    v: VERSION, seed, rs: seed * 7919 + 1, N, map: opts.map || 'river', startYear: opts.year || 1850,
    day: 0, eco0: 0, pl: 1, ferman: {}, yb: {}, money: B.startMoney, taxRate: B.taxNeutral,
    t: z(), h: z(), r: z(), rq: z(), z: z(), lv: z(), pg: z(), pop: z(), sv: z(), dep: z(),
    gov: null, multi: [], grp: { c: 0, i: 0, e: 0, o: 0, v: 0 }, hap: { c: 60, i: 60, e: 60, o: 60, v: 60 }, hf: { c: {}, i: {}, e: {}, o: {}, v: {} },
    imm: 0, out: 0, born: 0, reg: B.regStart, food: { prod: 0, cons: 0, net: 0 },
    res: { kereste: 0, tas: 0, komur: 0, demir: 0, cimento: 0 }, made: {}, sold: {},
    proj: null, projNext: 0, done: [], itibar: 50, fx: {}, rl: z(), mark: {}, opt: { disasters: true }, tv: 0, ev: null, risk: {},
    last: { inc: {}, exp: {}, net: 0 }, hist: [], flags: {}, msgs: [],
  };
  genMap(G);
  // Arazi: 3×3 parsel (32×32); başlangıçta orta sıra şehrin, diğerleri satın alınır
  const S = N / 3; G.areas = [];
  for (let ay = 0; ay < 3; ay++) for (let ax = 0; ax < 3; ax++) G.areas.push({ x: ax * S, y: ay * S, w: S, h: S, own: ay === 1 ? 1 : 0 });
  G.own = new Array(n).fill(0); for (const a of G.areas) if (a.own) markOwn(G, a);
  G.bought = 0;
  ensureRock(G);
  genDeposits(G);
  G.forest0 = G.t.filter(t => t === T_FOREST).length;
  setupEra(G);
  if (!G.rq) G.rq = new Array(G.N * G.N).fill(0);    // yol sınıfları sonradan geldi: eski yollar toprak yol
  return G;
}

/* Geç başlangıç (1900, 1950): önceki dönemlerin görevleri tamamlanmış sayılır, kalıcı etkileri ve bağlantıları gelir */
function setupEra(G) {
  const y = G.startYear; if (y <= 1850) return;
  G.money = y >= 2026 ? 150000 : y >= 2000 ? 80000 : y >= 1950 ? 30000 : 12000;
  while (G.projNext < PROJECTS.length && PROJECTS[G.projNext].year < y) { const p = PROJECTS[G.projNext]; G.done.push({ id: p.id, year: p.year, late: 0, pre: 1 }); G.fx[p.id] = 1; G.projNext++; }
  if (G.fx.rail) addRailStub(G);
  if (G.fx.motorway) addMotorStub(G);
  G.msgs = [];
}

function genRiverMap(G) {
  const N = G.N, s = G.seed;
  // Nehir: kuzeyden güneye kıvrılarak akar, iki kare genişliğinde
  let x = Math.round(N * 0.58 + (hash2(1, 2, s) - 0.5) * 6);
  let prev = x;
  for (let y = 0; y < N; y++) {
    const drift = Math.sin(y / 9 + s) * 0.9 + (fbm(y / 7, 3, s) - 0.5) * 2.2;
    x = Math.round(clamp(x + drift * 0.55, N * 0.42, N * 0.74));
    const a = Math.min(prev, x), b = Math.max(prev, x) + 1;   // dönüşlerde kesintisiz
    for (let k = a; k <= b; k++) G.t[idx(G, k, y)] = T_WATER;
    prev = x;
  }
  for (let y = 0; y < N; y++) for (let x2 = 0; x2 < N; x2++) {
    const i = idx(G, x2, y);
    if (G.t[i] === T_WATER) continue;
    // Doğuda dağlar, kuzeybatıda tepeler
    const e = (x2 - (N - 9)) / 6 + (fbm(x2 / 6, y / 6, s + 3) - 0.5) * 1.6;
    const nw = (fbm(x2 / 8, y / 8, s + 11) - 0.68) * 4 - (x2 + y) / N * 0.6;
    if (e > 0.15 || nw > 0.3) { G.t[i] = T_ROCK; G.h[i] = Math.round(clamp(Math.max(e, nw) * 3 + fbm(x2 / 3, y / 3, s) * 2, 1, 6)); continue; }
    // Ormanlar
    if (fbm(x2 / 7, y / 7, s + 5) > 0.6) G.t[i] = T_FOREST;
  }
  entryRoad(G);
}

function entryRoad(G) {
  const N = G.N, s = G.seed;
  // Batıdan gelen dış yol (ticaret ve göç bunun üzerinden)
  const ry = Math.round(N / 2 + (hash2(4, 5, s) - 0.5) * 8);
  for (let k = 0; k <= 4; k++) { const i = idx(G, k, ry); G.t[i] = T_GRASS; G.h[i] = 0; G.r[i] = 2; }
  // Dış yolun çevresi açık olsun
  for (let y = ry - 3; y <= ry + 3; y++) for (let k = 0; k < 10; k++) if (inMap(G, k, y)) { const i = idx(G, k, y); if (G.t[i] !== T_WATER) { G.t[i] = G.r[i] ? T_GRASS : (G.t[i] === T_ROCK ? T_GRASS : G.t[i]); G.h[i] = 0; } }
  G.entry = { x: 0, y: ry };
}

/* Diğer haritalar: ova, dağlık, büyük göl, deniz kıyısı. Hepsinde dış yol batıdan gelir. */
function genMap(G) {
  const kind = G.map;
  if (!kind || kind === 'river') return genRiverMap(G);
  const N = G.N, s = G.seed, ry = Math.round(N / 2 + (hash2(4, 5, s) - 0.5) * 8);
  const W = (x, y) => { if (inMap(G, x, y)) G.t[idx(G, x, y)] = T_WATER; };
  // Su
  if (kind === 'lake') {
    const cx = N * 0.6, cy = N * 0.5;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot((x - cx) / (N * 0.2), (y - cy) / (N * 0.25)) + (fbm(x / 6, y / 6, s + 21) - 0.5) * 0.5;
      if (d < 1) W(x, y);
    }
  } else if (kind === 'sea') {
    for (let y = 0; y < N; y++) { const sh = N * 0.72 + (fbm(y / 8, 1, s + 21) - 0.5) * 10; for (let x = Math.round(sh); x < N; x++) W(x, y); }
  } else {      // ova ve dağlık: tek kare genişliğinde dere
    let x = Math.round(N * (kind === 'flat' ? 0.78 : 0.55)), prev = x;
    for (let y = 0; y < N; y++) {
      x = Math.round(clamp(x + Math.sin(y / 7 + s) * 0.8 + (fbm(y / 6, 2, s) - 0.5) * 1.6, N * 0.4, N - 4));
      for (let k = Math.min(prev, x); k <= Math.max(prev, x); k++) W(k, y);
      prev = x;
    }
  }
  // Dağ ve orman
  const forestAt = { flat: 0.67, mount: 0.55, lake: 0.6, sea: 0.6 }[kind];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(G, x, y); if (G.t[i] === T_WATER) continue;
    let r = -1;                                                   // >0 ise kaya, büyüdükçe yüksek
    if (kind === 'flat') r = (9 + (fbm(x / 5, y / 5, s + 3) - 0.5) * 7 - Math.hypot(x - (N - 5), y - 5)) / 4;       // kuzeydoğuda tek tepe
    else if (kind === 'lake') r = (x - (N - 7)) / 6 + (fbm(x / 6, y / 6, s + 3) - 0.5) * 1.6;
    else if (kind === 'sea') r = (8 - y) / 6 + (fbm(x / 6, y / 6, s + 3) - 0.5) * 1.6;                              // kuzeyde sıradağ
    else {                                                        // dağlık: vadi ve ortada bir düzlük dışında her yer dağ
      const valley = Math.abs(y - ry - Math.sin(x / 8 + s) * 4) - 3.5 - fbm(x / 5, y / 5, s + 9) * 3;
      const basin = Math.hypot(x - N * 0.36, y - ry) - 12, basin2 = Math.hypot(x - N * 0.74, y - ry + 6) - 8;
      r = Math.min((fbm(x / 7, y / 7, s + 3) - 0.4) * 5, valley / 2, basin / 3, basin2 / 3);
    }
    if (r > 0.15) { G.t[i] = T_ROCK; G.h[i] = Math.round(clamp(r * 3 + fbm(x / 3, y / 3, s) * 2, 1, 6)); continue; }
    if (fbm(x / 7, y / 7, s + 5) > forestAt) G.t[i] = T_FOREST;
  }
  entryRoad(G);
}

/* Kömür ve demir yatakları: dağların ova kenarındaki kayalarında, ulaşılabilir yerlerde.
   Her haritada en az birkaç yatak olur; tohumdan üretildiği için eski kayıtlarda da aynı çıkar. */
function genDeposits(G) {
  const N = G.N, s = G.seed, edge = [];
  G.dep = new Array(N * N).fill(0);
  for (let i = 0; i < N * N; i++) if (G.t[i] === T_ROCK && neigh4(G, i).some(j => G.t[j] === T_GRASS || G.t[j] === T_FOREST)) edge.push(i);
  const score = (i, k) => fbm((i % N) / 4, ((i / N) | 0) / 4, s + k);
  const pickTop = (k, n, code) => edge.filter(i => !G.dep[i]).sort((a, b) => score(b, k) - score(a, k)).slice(0, n).forEach(i => { G.dep[i] = code; });
  const n = Math.min(12, Math.max(4, Math.round(edge.length * 0.07)));
  pickTop(41, n, D_COAL);
  pickTop(53, Math.max(3, Math.round(n * 0.8)), D_IRON);
  // Şehrin kendi arazisinden ulaşılabilen en az iki kömür ve iki demir yatağı olsun
  if (G.own) for (const [code, k] of [[D_COAL, 41], [D_IRON, 53]]) {
    const reach = (i) => neigh4(G, i).some(j => G.own[j] && (G.t[j] === T_GRASS || G.t[j] === T_FOREST));
    let have = edge.filter(i => G.dep[i] === code && reach(i)).length;
    for (const i of edge.filter(i => !G.dep[i] && reach(i)).sort((a, b) => score(b, k) - score(a, k))) { if (have >= 2) break; G.dep[i] = code; have++; }
  }
}
/* Başlangıç tarafında (dış yoldan karadan, kendi arazimizde ulaşılan yerde) taş ocağı kurulacak kaya olmalı.
   Yoksa (büyük göl, deniz) yolun kuzeyine ya da güneyine küçük bir tepe kondurulur. */
function ensureRock(G) {
  const N = G.N, s = G.seed, seen = new Uint8Array(N * N), q = [];
  for (let k = 0; k < 10; k++) { const i = idx(G, k, G.entry.y); seen[i] = 1; q.push(i); }
  let rock = 0;
  while (q.length) { const i = q.pop(); for (const j of neigh4(G, i)) { if (seen[j] || !G.own[j] || G.t[j] === T_WATER) continue; seen[j] = 1; if (G.t[j] === T_ROCK) rock++; else q.push(j); } }
  if (rock >= 25) return;
  const ry = G.entry.y, S = N / 3;
  const spots = [[Math.round(N * 0.2), ry - 10], [Math.round(N * 0.2), ry + 10], [Math.round(N * 0.3), ry - 11], [Math.round(N * 0.3), ry + 11]]
    .map(([x, y]) => [x, clamp(y, S + 5, 2 * S - 6)]);
  let best = null, bs = -1;
  for (const [x, y] of spots) { let land = 0; for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) { const i = idx(G, x + dx, y + dy); if (seen[i] && G.t[i] !== T_WATER && !G.r[i]) land++; } if (land > bs) { bs = land; best = [x, y]; } }
  const [hx, hy] = best;
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const x = hx + dx, y = hy + dy; if (!inMap(G, x, y)) continue;
    const i = idx(G, x, y); if (G.t[i] === T_WATER || G.r[i] || Math.abs(y - ry) < 4) continue;
    const r = (4.2 - Math.hypot(dx, dy * 1.2) + (fbm(x / 3, y / 3, s + 31) - 0.5) * 2) / 2;
    if (r > 0.15) { G.t[i] = T_ROCK; G.h[i] = Math.round(clamp(r * 3 + 1, 1, 4)); }
  }
}

/* Banka kredisi: aynı anda bir kredi, 10 yıl eşit taksit. Sınır gelire ve itibara bağlı. */
function loanRate(G) { const y = dateOf(G).year; return y < 1900 ? 0.09 : y < 1950 ? 0.07 : y < 2000 ? 0.06 : 0.04; }
function loanLimit(G) {
  const inc = Object.values((G.last && G.last.inc) || {}).reduce((a, b) => a + b, 0);
  return Math.round((B.loan.base + inc * B.loan.months) * clamp(G.itibar / 50, 0.5, 1.5) / 500) * 500;
}
function loanPay(G, amt) { const r = loanRate(G) / 12, n = B.loan.term; return Math.round(amt * r / (1 - Math.pow(1 + r, -n))); }
function takeLoan(G, amt) {
  if (G.loan) return { err: 'Önce mevcut krediyi kapat.' };
  if (!G.gov) return { err: 'Önce Valilik kur.' };
  amt = Math.round(Math.min(amt, loanLimit(G)) / 100) * 100; if (amt < 500) return { err: 'Kredi sınırı çok düşük.' };
  G.loan = { amt, bal: amt, pay: loanPay(G, amt), left: B.loan.term, rate: loanRate(G) };
  G.money += amt; return { done: true, amt };
}
function payLoan(G) {
  if (!G.loan) return { err: 'Kredi yok.' };
  const b = Math.ceil(G.loan.bal); if (G.money < b) return { err: 'Hazine yetmiyor: ' + b + ' gerekir.' };
  G.money -= b; G.loan = null; G.itibar = Math.min(100, G.itibar + 2); return { done: true };
}

function markOwn(G, a) { for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) G.own[idx(G, x, y)] = 1; }
function areaAt(G, i) { const x = i % G.N, y = (i / G.N) | 0; return (G.areas || []).find(a => x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h); }
function landPrice(G) { return Math.round(3000 * priceMul(G) * Math.pow(1.7, G.bought || 0) / 100) * 100; }

/* Eski 64×64 kayıtları 96×96'ya genişletir: şehir batı kenarında ortalanır (y + 16),
   çevresine yeni arazi eklenir: su ve dağ kenardan devam eder, ötesi yeni çayır, orman ve tepeler. */
function enlarge(G) {
  const oN = G.N, N = 96, oy = 16, n = N * N, s = G.seed;
  const keys = ['t', 'h', 'r', 'rq', 'z', 'lv', 'pg', 'pop', 'sv', 'dep', 'rl'];
  const old = {}; for (const k of keys) old[k] = G[k] || new Array(oN * oN).fill(0);
  for (const k of keys) G[k] = new Array(n).fill(0);
  const oi = (x, y) => y * oN + x;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, inside = x < oN && y >= oy && y < oy + oN;
    if (inside) { const j = oi(x, y - oy); for (const k of keys) G[k][i] = old[k][j]; continue; }
    // Kaynak kare: eski haritanın en yakın kenarı; kenardan uzaklık
    const sx = Math.min(x, oN - 1), sy = clamp(y - oy, 0, oN - 1), j = oi(sx, sy);
    const dist = Math.max(x - (oN - 1), y < oy ? oy - y : y - (oy + oN - 1), 0);
    const st = old.t[j], noise = fbm(x / 7, y / 7, s + 61);
    if (st === T_WATER && (x < oN || old.t[oi(oN - 1, sy)] === T_WATER)) { G.t[i] = T_WATER; continue; }       // nehir, göl ve deniz devam eder
    if (st === T_ROCK && dist <= 3) { G.t[i] = T_ROCK; G.h[i] = old.h[j] || 2; continue; }                      // sıradağ kenarda biter
    const hill = fbm(x / 6, y / 6, s + 73);
    if (hill > 0.68) { G.t[i] = T_ROCK; G.h[i] = Math.round(clamp((hill - 0.68) * 18 + 1, 1, 5)); continue; }
    G.t[i] = noise > 0.6 ? T_FOREST : T_GRASS;
  }
  G.N = N;
  if (G.gov) G.gov.y += oy;
  for (const m of G.multi || []) m.y += oy;
  if (G.entry) G.entry.y += oy;
  if (G.railEntry) G.railEntry.y += oy;
  const shift = (o) => { const r = {}; for (const k in o || {}) { const v = +k; r[((v / oN) | 0) * N + oy * N + (v % oN)] = o[k]; } return r; };
  G.mark = shift(G.mark); G.up = shift(G.up); G.yb = shift(G.yb);
  // Yeni arazideki kayalara birkaç yatak
  const edge = []; for (let i = 0; i < n; i++) { const x = i % N, y = (i / N) | 0; if ((x >= oN || y < oy || y >= oy + oN) && G.t[i] === T_ROCK && neigh4(G, i).some(k => G.t[k] === T_GRASS || G.t[k] === T_FOREST)) edge.push(i); }
  edge.sort((a, b) => fbm((a % N) / 4, ((a / N) | 0) / 4, s + 7) - fbm((b % N) / 4, ((b / N) | 0) / 4, s + 7));
  edge.slice(0, 5).forEach(i => { G.dep[i] = D_COAL; }); edge.slice(-4).forEach(i => { if (!G.dep[i]) G.dep[i] = D_IRON; });
  G.areas = [{ x: 0, y: oy, w: oN, h: oN, own: 1 }, { x: 0, y: 0, w: oN, h: oy, own: 0 }, { x: 0, y: oy + oN, w: oN, h: N - oy - oN, own: 0 },
    { x: oN, y: 0, w: N - oN, h: 32, own: 0 }, { x: oN, y: 32, w: N - oN, h: 32, own: 0 }, { x: oN, y: 64, w: N - oN, h: 32, own: 0 }];
  G.own = new Array(n).fill(0); markOwn(G, G.areas[0]); G.bought = 0;
  G.forest0 = G.t.filter(t => t === T_FOREST).length;
  G.tv = (G.tv || 0) + 1;
  touch(G);
}

/* Eski (v1) kayıtları yeni sürüme taşır: şehir olduğu gibi kalır, yeni alanlar eklenir */
function upgradeSave(G) {
  if (G.v === 1) {
    genDeposits(G);
    Object.assign(G, { multi: [], res: { kereste: 0, tas: 0, komur: 0, demir: 0 }, made: {}, sold: {}, proj: null, projNext: 0, done: [], itibar: 50, fx: {} });
    G.v = 2;
  }
  if (G.v === 2) {
    Object.assign(G, { rl: new Array(G.N * G.N).fill(0), mark: {}, opt: { disasters: true }, tv: 0, ev: null, risk: {} });
    const H = { N: G.N, seed: G.seed, t: new Array(G.N * G.N).fill(0), h: new Array(G.N * G.N).fill(0), r: new Array(G.N * G.N).fill(0) };
    genRiverMap(H); G.forest0 = H.t.filter(t => t === T_FOREST).length;      // haritanın ilk ormanı
    for (const m of G.multi) { m.w = m.w || 2; m.h = m.h || 2; }
    if (G.fx.rail) addRailStub(G);
    G.v = 3;
  }
  if (G.v === 3) {
    if (G.N === 64) enlarge(G);
    if (!G.own) { G.own = new Array(G.N * G.N).fill(1); G.areas = []; G.bought = 0; }
    G.v = 4;
    if (!G.rq) G.rq = new Array(G.N * G.N).fill(0);
    msg(G, 'land', 'Harita büyüdü: şehrinin çevresine yeni araziler eklendi. Arazi aracıyla gri alanlara dokunup satın alabilirsin.');
  }
  return G;
}

/* ---------- önbellek: bağlantı, kapsama, toplamlar ---------- */
const CACHE = new WeakMap();
function cache(G) {
  let c = CACHE.get(G);
  if (!c || c.dirty) c = rebuild(G);
  return c;
}
function touch(G) { const c = CACHE.get(G); if (c) c.dirty = true; }

function rebuild(G) {
  const N = G.N, n = N * N;
  const U = () => new Uint8Array(n);
  const c = { dirty: false, net: U(), served: U(), water: U(), police: U(), school: U(), clinic: U(), square: U(), dirt: U(),
    fire: U(), fun: U(), flood: U(), mill: U(), transit: U(), metro: U(), line: U(), stopLink: {}, freight: U(), rnet: U(), railOut: false, station: -1,
    outside: false, roads: 0, roadW: 0, bridges: 0, rails: 0, levees: 0, cnt: {}, svcJobs: 0, eduJobs: 0, ind: [], work: [], zones: { 1: [], 2: [], 3: [] } };
  // Yol ağı: Valiliğe değen yollardan başlayan arama
  const q = [];
  if (G.gov) for (const i of govTiles(G)) for (const j of neigh4(G, i)) if (G.r[j] && !c.net[j]) { c.net[j] = 1; q.push(j); }
  while (q.length) { const i = q.pop(); if (G.r[i] === 2) c.outside = true; if (G.r[i] === 3) { c.outside = true; c.motorOut = true; } for (const j of neigh4(G, i)) if (G.r[j] && !c.net[j]) { c.net[j] = 1; q.push(j); } }
  for (let i = 0; i < n; i++) {
    if (G.r[i] === 1) { if (G.t[i] === T_WATER) c.bridges++; else { c.roads++; c.roadW += B.roadGrade[(G.rq && G.rq[i]) || 0].up; } }
    if (!G.r[i] && G.t[i] !== T_WATER) for (const j of neigh4(G, i)) if (c.net[j]) { c.served[i] = 1; break; }
    if (G.z[i]) c.zones[G.z[i]].push(i);
  }
  // Demiryolu ağı: istasyona (demiryolu anıtı) değen raylardan
  // Demiryolu ağı: gardan ya da yolcu/yük istasyonlarından başlar (geç dönem başlangıçlarında gar olmayabilir)
  const sts = G.multi.filter(m => (m.k === S_LANDMARK && m.pid === 'rail') || m.k === S_PSTATION || m.k === S_FSTATION);
  if (sts.length) {
    const rq = [];
    c.station = idx(G, sts[0].x, sts[0].y);
    for (const st of sts) for (const i of multiTiles(G, st)) for (const j of neigh4(G, i)) if (G.rl[j] && !c.rnet[j]) { c.rnet[j] = 1; rq.push(j); }
    while (rq.length) { const i = rq.pop(); if (G.rl[i] === 2) c.railOut = true; for (const j of neigh4(G, i)) if (G.rl[j] && !c.rnet[j]) { c.rnet[j] = 1; rq.push(j); } }
  }
  for (let i = 0; i < n; i++) if (G.rl[i] === 1) c.rails++;
  // Tekil binalar: kapsama, iş, üretim
  c.upExtra = 0; c.wear = {}; c.worn = 0;
  c.act = {};      // yola bağlı, çalışan santral, fabrika, durak ve çöp alanları
  const stops = [];
  const unit = (key, i, ok, center) => {
    const d = SVD[key], wr = wearOf(G, i, key); if (wr) { c.wear[i] = wr; c.worn++; }
    c.cnt[key] = (c.cnt[key] || 0) + 1;
    if (d.cover && d.radius) around(G, center, Math.round(d.radius * RADM[lvOf(G, i)] * wRad(wr)), j => { c[d.cover][j] = 1; });
    const lv = lvOf(G, i), mul = UP.out[lv] * wOut(wr);
    if (d.jobs && ok) { const cap = Math.round(d.jobs * UP.jobs[lv]); c[d.edu ? 'eduJobs' : 'svcJobs'] += cap; c.work.push({ i, key, cap, g: d.edu ? 'o' : 'i' }); }
    if (d.upkeep) c.upExtra += d.upkeep * (lv * wUp(wr) - 1);
    if (d.dirty) around(G, center, d.dirty, j => { c.dirt[j] = 1; });
    if (d.route && ok) stops.push({ i, key, L: Math.round(d.route * RADM[lv] * wRad(wr)) });
    if (key === 'metro') around(G, center, Math.round(d.radius * RADM[lv] * wRad(wr)), j => { c.metro[j] = 1; });
    if ((d.year || key === 'ranch') && ok) c.act[key] = (c.act[key] || 0) + mul;
    if (d.out) {
      const f = ok ? resourceFactor(G, i, d.need) : 0;
      c.ind.push({ i, key, f: f * mul, rail: false });
      around(G, i, 3, j => { c.dirt[j] = 1; });                  // toz ve gürültü
    }
  };
  for (let i = 0; i < n; i++) {
    const code = G.sv[i]; if (!code || code === S_GOV || isMultiCode(code)) continue;
    const key = CODE2KEY[code]; if (!key) continue;
    if (code === S_LEVEE) { c.levees++; around(G, i, 2, j => { c.flood[j] = 1; }); continue; }
    unit(key, i, c.served[i] || !!SVD[key].onWater, i);
  }
  for (const m of G.multi) {
    const key = CODE2KEY[m.k]; if (!key || m.k === S_SITE) continue;
    const tiles = multiTiles(G, m);
    unit(key, tiles[0], tiles.some(j => c.served[j]), idx(G, m.x + (m.w >> 1), m.y + (m.h >> 1)));
  }
  routes(G, c, stops);
  // Görev anıtları da çalışır: iş verir ve şehre hizmet eder
  c.tourism = 0; c.air = 0; c.stadium = 0; c.expo = 0; c.hsr = 0;
  c.hippos = G.multi.filter(m => m.k === S_HIPPO && multiTiles(G, m).some(j => c.served[j])).length;
  for (const m of G.multi) {
    if (m.k !== S_LANDMARK) continue;
    const tiles = multiTiles(G, m), ok = tiles.some(j => c.served[j]), ctr = idx(G, m.x + 1, m.y + 1), L = LANDMARK[m.pid];
    if (!L) continue;
    if (ok) { const g = L.edu || m.pid === 'univ' ? 'o' : 'i'; c[g === 'o' ? 'eduJobs' : 'svcJobs'] += L.jobs; c.work.push({ i: tiles[0], key: 'lm:' + m.pid, cap: L.jobs, g }); }
    if (m.pid === 'aqueduct') around(G, ctr, 9, j => { c.clinic[j] = 1; });                 // su idaresi: temiz su, sağlık
    if (m.pid === 'rail') { around(G, ctr, 9, j => { c.transit[j] = 1; }); around(G, ctr, 8, j => { c.freight[j] = 1; }); }
    if (m.pid === 'quay') c.cnt.port = (c.cnt.port || 0) + 1;                                 // hazır nehir limanı
    if (m.pid === 'tower') { around(G, ctr, 10, j => { c.square[j] = 1; }); if (ok) c.tourism = 1; }
    if (m.pid === 'victory') { around(G, ctr, 12, j => { c.square[j] = 1; }); if (ok) c.tourism = 1; }
    if (m.pid === 'univ') c.school.fill(1);
    if (m.pid === 'power' && ok) c.act.lmPower = 1;
    if (m.pid === 'dam') { if (ok) c.act.lmDam = 1; c.flood.fill(1); }
    if (m.pid === 'airport' && ok) c.air = 1;
    if (m.pid === 'stadium') { c.fun.fill(1); if (ok) c.stadium = 1; }
    if (m.pid === 'metroline') { c.transit.fill(1); c.metro.fill(1); }
    if (m.pid === 'techuni') c.school.fill(1);
    if (m.pid === 'climate') { c.flood.fill(1); around(G, ctr, 14, j => { c.square[j] = 1; }); }
    if (m.pid === 'renew' && ok) c.act.lmRenew = 1;
    if (m.pid === 'expo' && ok) c.expo = 1;
    if (m.pid === 'hsr' && ok) c.hsr = 1;
    if (m.pid === 'forest') around(G, ctr, 18, j => { c.square[j] = 1; c.fun[j] = 1; });
  }
  if (c.cnt.barracks) c.police.fill(1);                          // ordu bütün haritada asayişi sağlar
  // Raya ya da yük istasyonunun kapsamına yakın ocak ve madenler demiryoluyla satar
  for (const b of c.ind) b.rail = c.railOut && (neigh8(G, b.i).some(j => c.rnet[j]) || !!c.freight[b.i]);
  // Tamamlanmış su kemeri geniş bir alana su verir
  for (const m of G.multi) if (m.k === S_LANDMARK && m.pid === 'aqueduct') around(G, idx(G, m.x, m.y) + G.N + 1, 16, j => { c.water[j] = 1; });
  CACHE.set(G, c);
  return c;
}

/* Otobüs, tramvay ve fayton hatları: aynı türden iki durak yol üzerinden menzil içindeyse aradaki yollar hat olur.
   Hattın iki yanındaki iki kare ulaşım kapsamına girer. Tek başına duran durak işe yaramaz. */
// Ambar sınırı: temel 600 + her depo (seviyesiyle) 1000
function stockCap(G, c) { c = c || cache(G); return B.ambar[G.ambarLv || 0] + Math.round(((c.act || {}).depo || 0) * B.depoCap); }
function ambarNext(G) { const l = (G.ambarLv || 0) + 1; return l < B.ambar.length ? { lv: l, cap: B.ambar[l], cost: priceOf(G, Math.round(B.ambar[l] * B.ambarCost)) } : null; }
function upgradeAmbar(G) {
  const n = ambarNext(G); if (!n) return { err: 'Ambar en büyük seviyede.' };
  if (G.money < n.cost) return { err: 'Hazine yetmiyor: ' + n.cost.toLocaleString('tr-TR') + ' gerekir.' };
  G.money -= n.cost; G.ambarLv = n.lv; return { done: true };
}
/* Görev için elindekini hemen yatır (aylık taşıma sınırı olmadan). Para her zaman; kaynaklar yola bağlı şantiye varsa. */
function invest(G, which) {
  const P = G.proj; if (!P) return { err: 'Şu an görev yok.' };
  const p = projOf(G), c = cache(G), m = G.multi.find(q => q.k === S_SITE);
  const linked = !!(m && multiTiles(G, m).some(j => c.served[j]));
  const out = {}; let any = false;
  for (const k in p.needs) {
    if (which && which !== k) continue;
    const rest = p.needs[k] - (P.got[k] || 0); if (rest <= 0) continue;
    if (k !== 'para' && !linked) continue;
    const a = Math.floor(Math.min(rest, Math.max(0, k === 'para' ? G.money : G.res[k] || 0)));
    if (a <= 0) continue;
    if (k === 'para') G.money -= a; else G.res[k] -= a;
    P.got[k] = (P.got[k] || 0) + a; out[k] = a; any = true;
  }
  if (!any) return { err: !linked && Object.keys(p.needs).some(k => k !== 'para' && P.got[k] < p.needs[k]) ? 'Kaynak yatırmak için önce yola bağlı bir şantiye kur.' : 'Yatıracak bir şey yok.' };
  if (linked && Object.keys(p.needs).every(k => P.got[k] >= p.needs[k] - 0.01)) finishProject(G, m);
  return { done: true, out };
}
// Dışarıdan alım fiyat katı: demiryolu < liman < karayolu; bağlantı yoksa alınamaz
function buyMul(G, c) { c = c || cache(G); return c.railOut ? B.imp.rail : c.cnt.port ? B.imp.port : c.outside ? B.imp.road : 0; }

function routes(G, c, stops) {
  const N = G.N, n = N * N, isR = (j) => G.r[j] && c.net[j];
  const maxL = {}; for (const s of stops) maxL[s.key] = Math.max(maxL[s.key] || 0, s.L);
  const runs = stops.map(s => {
    const dist = new Int16Array(n).fill(-1), list = [];
    for (const j of neigh4(G, s.i)) if (isR(j) && dist[j] < 0) { dist[j] = 0; list.push(j); }
    const L = maxL[s.key];
    for (let h = 0; h < list.length; h++) { const i = list[h]; if (dist[i] >= L) continue; for (const j of neigh4(G, i)) if (isR(j) && dist[j] < 0) { dist[j] = dist[i] + 1; list.push(j); } }
    return { s, dist, list };
  });
  for (let a = 0; a < runs.length; a++) for (let b = a + 1; b < runs.length; b++) {
    const A = runs[a], Q = runs[b]; if (A.s.key !== Q.s.key) continue;
    const lim = Math.max(A.s.L, Q.s.L);
    if (Math.abs(A.s.i % N - Q.s.i % N) + Math.abs(((A.s.i / N) | 0) - ((Q.s.i / N) | 0)) > lim + 2) continue;
    let d = 1e9; for (const j of Q.list) { if (Q.dist[j] > 0) break; if (A.dist[j] >= 0) d = Math.min(d, A.dist[j]); }
    if (d > lim) continue;
    for (const j of A.list) if (Q.dist[j] >= 0 && A.dist[j] + Q.dist[j] <= d + 2) c.line[j] = 1;
    c.stopLink[A.s.i] = (c.stopLink[A.s.i] || 0) + 1; c.stopLink[Q.s.i] = (c.stopLink[Q.s.i] || 0) + 1;
  }
  for (let j = 0; j < n; j++) if (c.line[j]) around(G, j, 2, k => { c.transit[k] = 1; });
}

/* Trafik: her konut ve dükkân yolculuk üretir (dönemle otomobil artar, toplu taşıma azaltır).
   Bir yerin yoğunluğu = çevresindeki 7×7 alanda yolculuk / (yol karesi × kapasite). Ara yollar ve hatlar yoğunluğu düşürür. */
function traffic(G, c) {
  c = c || cache(G);
  const N = G.N, n = N * N, M = N + 1, car = 0.25 + 0.75 * ramp(yearOf(G), 1910, 1970), w = B.traffic.win;
  // Büyük şehirde yolculuk uzar: aynı yoldan daha çok kişi geçer (1000 kişide ×1, 10 bin ×1,7, 40 bin ×2,6)
  let pop = 0; for (let i = 0; i < n; i++) pop += G.pop[i];
  const ride = fv(G, 'ulasim', 'ride'), len = clamp(0.7 + 0.3 * Math.sqrt(pop / 1000), 0.8, 3.2);
  const ST = new Float64Array(M * M), SR = new Float64Array(M * M);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; let t = 0, r = 0;
    if (G.r[i] && c.net[i]) r = G.r[i] === 3 ? 6 : G.r[i] === 2 ? 2 : B.roadGrade[(G.rq && G.rq[i]) || 0].cap;
    if (G.z[i] === Z_RES) t = G.pop[i] * car * len * (1 - (c.metro[i] ? Math.min(0.85, 0.7 * ride) : c.transit[i] ? 0.4 * ride : 0));
    else if (G.z[i] === Z_COM && G.pg[i] >= 1) t = B.comJobs[G.lv[i]] * 0.6 * car * len * (1 - (c.transit[i] ? 0.25 * ride : 0));
    else if (G.sv[i] && SVD[CODE2KEY[G.sv[i]]] && SVD[CODE2KEY[G.sv[i]]].jobs) { const d = SVD[CODE2KEY[G.sv[i]]]; t = d.jobs / ((d.w || 1) * (d.h || 1)) * 0.5 * car * len; }   // fabrika, maden, okul… işe gidenler
    const k = (y + 1) * M + x + 1;
    ST[k] = t + ST[k - 1] + ST[k - M] - ST[k - M - 1]; SR[k] = r + SR[k - 1] + SR[k - M] - SR[k - M - 1];
  }
  const box = (S, x, y) => { const x0 = Math.max(0, x - w), y0 = Math.max(0, y - w), x1 = Math.min(N, x + w + 1), y1 = Math.min(N, y + w + 1); return S[y1 * M + x1] - S[y0 * M + x1] - S[y1 * M + x0] + S[y0 * M + x0]; };
  const jam = new Float32Array(n), jp = new Float32Array(n); let pen = 0, P = 0, roads = 0, jammed = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, isRoad = G.r[i] && c.net[i]; if (!isRoad && G.z[i] !== Z_RES) continue;
    const g = box(ST, x, y) / (Math.max(1, box(SR, x, y)) * B.traffic.cap);
    if (isRoad) { jam[i] = g; roads++; if (g > 1) jammed++; }
    if (G.z[i] === Z_RES && G.pop[i]) { jp[i] = clamp((g - 0.8) / 1.2, 0, 1); P += G.pop[i]; pen += G.pop[i] * jp[i]; }
  }
  c.jam = jam; c.jpen = jp;
  return { pen: P ? Math.round(pen / P * 1000) / 1000 : 0, jammed: roads ? Math.round(jammed / roads * 1000) / 1000 : 0 };
}

function govTiles(G) { if (!G.gov) return []; const { x, y } = G.gov; return [idx(G, x, y), idx(G, x + 1, y), idx(G, x, y + 1), idx(G, x + 1, y + 1)]; }
function multiAt(G, i) { const x = i % G.N, y = (i / G.N) | 0; return G.multi.find(m => x >= m.x && x < m.x + (m.w || 2) && y >= m.y && y < m.y + (m.h || 2)); }
function multiTiles(G, m) { const r = []; for (let y = m.y; y < m.y + (m.h || 2); y++) for (let x = m.x; x < m.x + (m.w || 2); x++) r.push(idx(G, x, y)); return r; }
function neigh8(G, i) { const r = []; around(G, i, 1, j => { if (j !== i) r.push(j); }); return r; }

/* Üretim binasının çevresindeki kaynak: 0..1 */
function resourceFactor(G, i, need) {
  let k = 0;
  if (need === 'forest') { around(G, i, 2, j => { if (j !== i && G.t[j] === T_FOREST) k++; }); /* kendi karesi sayılmaz */ return k >= 3 ? Math.min(1, k / 6) : 0; }
  around(G, i, 1, j => {
    if (need === 'rock' && G.t[j] === T_ROCK) k++;
    if (need === 'coal' && G.dep[j] === D_COAL) k++;
    if (need === 'iron' && G.dep[j] === D_IRON) k++;
  });
  return k ? Math.min(1, 0.6 + k * 0.2) : 0;
}

/* Bir çiftçi ailesinin bu karede aylık ürünü: toprak, değirmen ve tarım yöntemi */
function farmYield(G, c, i) { return B.foodPerFarmer * fv(G, 'tohum', 'yield') * (G.map === 'flat' ? 1.2 : G.map === 'mount' ? 0.9 : 1) * (1 + (c.mill[i] ? B.millBoost : 0) + farmTechOf(G, i).bonus); }      // ovada toprak verimli, dağda zayıf
function farmTechOf(G, i) { return B.farmTech[Math.min(4, (G.up && G.up[i]) || 1)]; }

/* Toplamlar her gün yeniden sayılır (4096 kare, ucuz) */
function totals(G) {
  const c = cache(G), n = G.N * G.N;
  let vSlots = 0, P = 0, cap = 0, farmJobs = 0, farmFood = 0, farmUp = 0, comJobs = 0, building = 0, cov = { water: 0, police: 0, school: 0, clinic: 0, square: 0, dirt: 0, fire: 0, fun: 0, transit: 0 };
  for (let i = 0; i < n; i++) {
    const z = G.z[i]; if (!z) continue;
    if (G.pg[i] < 1 && G.lv[i] > 0) { building++; }
    const done = G.pg[i] >= 1 ? G.lv[i] : G.lv[i] - 1;   // inşaattaki seviye henüz sayılmaz
    if (z === Z_RES) {
      const p = G.pop[i]; P += p; cap += B.resCap[Math.max(0, done)];
      if (done >= 3 && (c.square[i] || c.fun[i]) && !c.dirt[i]) vSlots += B.resCap[done] * 0.2;      // varlıklılar için uygun konak ve apartmanlar
      if (p) for (const k in cov) if (c[k][i]) cov[k] += p;
    }
    else if (z === Z_FARM) { const j = B.farmJobs[Math.max(0, done)]; farmJobs += j; farmFood += j * farmYield(G, c, i); farmUp += farmTechOf(G, i).up; }
    else if (z === Z_COM) comJobs += B.comJobs[Math.max(0, done)];
  }
  comJobs += ((c.act || {}).avm || 0) * SVD.avm.com;
  const govJobs = G.gov ? B.govJobs : 0, svcJobs = c.svcJobs;
  regroup(G, comJobs, govJobs + c.eduJobs);
  // Her grubun geçim kaynağı: çiftçi tarla, işçi üretim ve hizmet, esnaf dükkân, eğitimli kamu görevi, varlıklı uygun konut
  const jobs = { c: farmJobs, i: svcJobs, e: comJobs, o: govJobs + c.eduJobs, v: Math.round(vSlots) };
  const vac = {}, un = {}; let vacAll = 0, unAll = 0;
  for (const g of GRP) { vac[g] = Math.max(0, jobs[g] - G.grp[g]); un[g] = Math.max(0, G.grp[g] - jobs[g]); if (g !== 'v') vacAll += vac[g]; unAll += un[g]; }
  const workJobs = jobs.i;
  const free = Math.max(0, cap - P);
  const reg = c.outside ? G.reg : 0;
  const want = c.outside ? vacAll + (avgHap(G) > 55 ? 3 : 0) : 0;     // gelmek isteyen
  const dRes = want - free;
  const yieldPP = farmJobs ? farmFood / farmJobs : B.foodPerFarmer;      // değirmenler kişi başı verimi artırır
  const army = c.cnt.barracks ? B.barracks.food * c.cnt.barracks : 0;
  const fish = (c.cnt.pier || 0) * B.pierFood + ((c.act || {}).ranch || 0) * B.ranchFood + ((c.act || {}).vfarm || 0) * 600;      // balık ve hayvancılık
  // Elektrik ve çöp (1890 sonrası): şehir geneli kapasite ve tüketim
  const yr = yearOf(G), A = c.act || {};
  const pcap = yr < 1890 ? 0 : (A.power || 0) * B.power.plant * (G.flags.noCoal ? 0.3 : 1) + (A.hydro || 0) * B.power.hydro + (A.lmPower ? B.power.landmark : 0) + (A.lmDam ? 2500 : 0) + (A.gas || 0) * 2000 + (A.nuclear || 0) * 6000 + (A.solar || 0) * 1500 + (A.wind || 0) * 450 + (A.fusion || 0) * 25000 + (A.lmRenew ? 8000 : 0);
  const puse = yr < 1890 ? 0 : Math.round(fv(G, 'yesil', 'watt') * P * (ramp(yr, 1890, 1915) + 0.6 * ramp(yr, 1930, 1965) + 0.5 * ramp(yr, 1970, 2005) - 0.3 * ramp(yr, 2020, 2060)) + (A.vfarm || 0) * 80 + (A.tech || 0) * 300 + (A.metro || 0) * 60 + (A.avm || 0) * 200 + (A.sanayi || 0) * 150 + (A.lojistik || 0) * 120 + (A.sinema || 0) * 20 + (A.factory || 0) * B.power.factoryUse + (A.tram || 0) * B.power.tramUse);
  const power = puse ? Math.min(1, pcap / puse) : (pcap ? 1 : 0);
  const waste = P ? Math.min(1, ((A.dump || 0) * B.dumpCap + (A.recycle || 0) * 7000) / P) : 1;
  const dFarm = Math.ceil(((P + want) * B.foodPerPerson + army - fish + reg * 0.6 * B.foodPerFarmer) / yieldPP) - farmJobs;
  const dCom = P >= 20 ? Math.round((P + want) * B.comShare + reg * 0.4) - comJobs : -1;
  for (const k in cov) cov[k] = P ? cov[k] / P : 0;
  return { yr, pcap, puse, power, waste, P, cap, free, farmJobs, farmUp, yieldPP, army, fish, comJobs, govJobs, svcJobs, workJobs, jobs, vac, un, vacAll, unAll, want, dRes, dFarm, dCom, building, cov, watered: cov.water * P, reg, outside: c.outside };
}

function avgHap(G) { let P = 0, s = 0; for (const g of GRP) { const n = G.grp[g] || 0; P += n; s += n * (G.hap[g] == null ? 60 : G.hap[g]); } return P ? s / P : 60; }
/* Eski kayıtlar: iki gruplu nüfusu beş gruba dağıtır (işçilerin bir kısmı esnaf ve eğitimli olur) */
function regroup(G, comJobs, eduJobs) {
  if (G.grp.e != null) return;
  const g = G.grp, e = Math.min(g.i, comJobs); g.i -= e;
  const o = Math.min(g.i, eduJobs); g.i -= o;
  g.e = e; g.o = o; g.v = 0;
  for (const k of ['e', 'o', 'v']) { G.hap[k] = k === 'v' ? 60 : G.hap.i; G.hf[k] = {}; }
}

/* ---------- oyuncu eylemleri ---------- */
const TOOLS = ['gov', 'road', 'roadup', 'res', 'farm', 'com', 'bulldoze', ...Object.keys(SVD)];

const isLand = (t) => t === T_GRASS || t === T_FOREST;
const freeTile = (G, i) => i >= 0 && isLand(G.t[i]) && !G.r[i] && !G.rl[i] && !G.sv[i] && !(G.z[i] && G.lv[i] > 0);

/* Bir aracın verilen kareler için maliyeti ve geçerliliği (önizleme ve uygulama aynı kuralı kullanır) */
function quote(G, tool, cells) {
  const res = { ok: [], bad: [], cost: 0, err: null };
  const d = SVD[tool];
  if (d && d.year && lockYear(G) < d.year) { res.err = `${d.name} ${d.year} yılında açılır`; res.bad = cells.slice(0, 1); return res; }
  if (d && d.unique && (cache(G).cnt[tool] || 0) > 0) { res.err = `Şehirde zaten bir ${d.name.toLocaleLowerCase('tr')} var`; res.bad = cells.slice(0, 1); return res; }
  if (d && d.res) for (const k in d.res) if ((G.res[k] || 0) < d.res[k]) { res.err = `${d.name} için ambarda ${d.res[k]} ${RES_NAME[k].toLocaleLowerCase('tr')} gerekir`; res.bad = cells.slice(0, 1); return res; }
  if (d && d.unique) cells = cells.slice(0, 1);
  if (tool === 'gov' || (d && (d.w > 1 || d.h > 1))) {
    if (tool === 'gov' && G.gov) { res.err = 'Valilik zaten kurulu'; return res; }
    if (tool !== 'gov' && !G.gov) { res.err = 'Önce Valilik binasını kur'; res.bad = cells.slice(0, 1); return res; }
    if (tool === 'site' && !(G.proj && !G.proj.site)) { res.err = G.proj ? 'Şantiye zaten kurulu' : 'Şu an görev yok'; res.bad = cells.slice(0, 1); return res; }
    const [w, h] = tool === 'gov' ? [2, 2] : dimsR(G, d);
    const i = cells[0], x = i % G.N, y = (i / G.N) | 0;
    for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) {
      const j = inMap(G, a, b) ? idx(G, a, b) : -1;
      if (j < 0 || !freeTile(G, j) || (G.own && !G.own[j])) res.bad.push(j); else res.ok.push(j);
    }
    const P = tool === 'gov' ? 0 : totals(G).P;
    const edge = []; for (const j of res.ok) for (const k of neigh4(G, j)) if (!res.ok.includes(k)) edge.push(k);
    const cc = cache(G);
    if (d && d.minP && P < d.minP && !freeBuild(G)) { res.err = `${d.name} için en az ${d.minP} nüfus gerekir`; res.bad = res.ok.concat(res.bad); res.ok = []; }
    else if (d && d.needRail && !G.fx.rail && !freeBuild(G)) { res.err = 'Demiryolu görevi bitince açılır'; res.bad = res.ok.concat(res.bad); res.ok = []; }
    else if (d && d.needRail && !res.bad.length && !edge.some(k => G.rl[k])) { res.err = `${d.name} bir rayın yanına kurulur`; res.bad = res.ok; res.ok = []; }
    else if (d && d.needWater && !res.bad.length && edge.filter(k => G.t[k] === T_WATER).length < 2) { res.err = d.name + ' su kıyısına kurulur'; res.bad = res.ok; res.ok = []; }
    else if (d && d.needFarm && !res.bad.length && !edge.some(k => G.z[k] === Z_FARM)) { res.err = d.name + ' bir tarlanın yanına kurulur'; res.bad = res.ok; res.ok = []; }
    else if (res.bad.length) res.err = (tool === 'gov' ? 'Valilik' : d.name) + ` için ${w}×${h} boş arazi gerekir`;
    else res.cost = tool === 'gov' ? 0 : priceOf(G, d.cost);
    return res;
  }
  if (!G.gov) { res.err = 'Önce Valilik binasını kur'; res.bad = cells.slice(); return res; }
  if (tool === 'buy') {
    const a = areaAt(G, cells[0]);
    if (!a || (G.own && G.own[cells[0]])) { res.err = 'Bu arazi zaten şehrin'; res.bad = cells.slice(0, 1); return res; }
    for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) res.ok.push(idx(G, x, y));
    res.cost = landPrice(G); return res;
  }
  for (const i of cells) {
    const t = G.t[i];
    let ok = true, cost = 0;
    if (G.own && !G.own[i]) { res.bad.push(i); res.err = 'Bu arazi henüz şehrin değil: Arazi aracıyla satın al'; continue; }
    if (tool === 'road') {
      if (G.r[i] || G.sv[i] || (G.z[i] && G.lv[i] > 0)) ok = false;   // boş alanın üstünden geçer, binayı yıkmaz; dağda tünel olur
      else cost = t === T_ROCK ? B.cost.tunnel : t === T_WATER ? B.cost.bridge : G.rl[i] ? B.cost.overpass : t === T_FOREST ? B.cost.roadForest : B.cost.road;
    } else if (tool === 'roadup') {
      const g = (G.rq && G.rq[i]) || 0, nx = B.roadGrade[g + 1];
      if (G.r[i] !== 1) ok = false;
      else if (!nx) { ok = false; res.err = 'Bu yol zaten bulvar'; }
      else if (lockYear(G) < nx.year) { ok = false; res.err = `${nx.name} ${nx.year} yılında açılır`; }
      else cost = nx.cost * (t === T_WATER || t === T_ROCK ? 2 : 1);     // köprü ve tünel iki kat
    } else if (tool === 'rail') {
      if (!G.fx.rail && !freeBuild(G)) { ok = false; res.err = 'Demiryolu görevi bitince açılır'; }
      else if (G.rl[i] || G.sv[i] || (G.z[i] && G.lv[i] > 0)) ok = false;     // yolla kesişebilir (hemzemin geçit)
      else cost = t === T_ROCK ? B.cost.tunnelRail : t === T_WATER ? B.cost.railBridge : G.r[i] ? B.cost.overpass : B.cost.rail;
    } else if (tool === 'res' || tool === 'farm' || tool === 'com') {
      const zt = tool === 'res' ? 1 : tool === 'farm' ? 2 : 3;
      if (!isLand(t) || G.r[i] || G.rl[i] || G.sv[i] || G.z[i] === zt) ok = false;
      else cost = t === T_FOREST ? B.cost.zoneForest : B.cost.zone;
    } else if (d && d.onWater) {
      if (d.code === S_PIER && !cache(G).cnt.port) { ok = false; res.err = 'İskele için önce nehir limanı kur'; }
      else if (t !== T_WATER || G.r[i] || G.rl[i] || G.sv[i] || !neigh4(G, i).some(j => isLand(G.t[j]))) { ok = false; res.err = d.name + ' kıyıya bitişik suya kurulur'; }
      else cost = d.cost;
    } else if (d) {
      if (!isLand(t) || G.r[i] || G.rl[i] || G.sv[i] || (G.z[i] && (d.line ? G.lv[i] > 0 : true))) ok = false;
      else if (d.need && !resourceFactor(G, i, d.need)) { ok = false; res.err = needText(d.need); }
      else cost = d.cost;
    } else if (tool === 'bulldoze') {
      const s = G.sv[i];
      if (G.r[i] >= 2 || G.rl[i] === 2 || s === S_GOV || s === S_SITE || s === S_LANDMARK || !(G.r[i] || G.rl[i] || G.z[i] || s)) ok = false; else cost = B.cost.bulldoze;
    } else ok = false;
    if (ok) { res.ok.push(i); res.cost += priceOf(G, cost); } else res.bad.push(i);
  }
  if (!res.ok.length && !res.err) res.err = 'Buraya yapılamaz';
  return res;
}
/* Büyük bir alan çizildiğinde araya sokak yerleşimi: her iki sıra binadan sonra bir sokak.
   Sokaklar uzun kenara paralel uzanır; mevcut yola değen kenardan başlanır ve uçtan bir ara yolla ağa bağlanır. */
function autoRoads(G, x0, y0, x1, y1) {
  const N = G.N, w = x1 - x0 + 1, h = y1 - y0 + 1, out = [];
  const horiz = w >= h, depth = horiz ? h : w;
  if (depth < 3) return out;
  const road = (x, y) => inMap(G, x, y) && !!G.r[idx(G, x, y)];
  let before = false, after = false, sideA = false, sideB = false;     // kenarlarda yol var mı
  if (horiz) { for (let x = x0; x <= x1; x++) { before = before || road(x, y0 - 1); after = after || road(x, y1 + 1); } for (let y = y0; y <= y1; y++) { sideA = sideA || road(x0 - 1, y); sideB = sideB || road(x1 + 1, y); } }
  else { for (let y = y0; y <= y1; y++) { before = before || road(x0 - 1, y); after = after || road(x1 + 1, y); } for (let x = x0; x <= x1; x++) { sideA = sideA || road(x, y0 - 1); sideB = sideB || road(x, y1 + 1); } }
  const fromEnd = !before && after;                 // yola değen kenardan başla
  const lines = [];
  for (let k = 0; k < depth; k++) {
    const d = fromEnd ? depth - 1 - k : k;
    if ((before || after) ? k % 3 === 2 : k % 3 === 0) lines.push(d);
  }
  // Uzak kenarda iki sıra kaldıysa ve orada yol yoksa en dış sıra da sokak olur, yoksa o sıra yola değmez
  const far = fromEnd ? before : after, lastK = depth - 1 - (fromEnd ? depth - 1 - lines[lines.length - 1] : lines[lines.length - 1]);
  if (!far && lines.length && lastK === 2) lines.push(fromEnd ? 0 : depth - 1);
  for (const d of lines) {
    if (horiz) for (let x = x0; x <= x1; x++) out.push(idx(G, x, y0 + d));
    else for (let y = y0; y <= y1; y++) out.push(idx(G, x0 + d, y));
  }
  // Ara yol: yandaki yol varsa oradan zaten bağlanır, yoksa bir kenar boyunca
  if (!sideA && !sideB) {
    if (horiz) for (let y = y0; y <= y1; y++) out.push(idx(G, x0, y));
    else for (let x = x0; x <= x1; x++) out.push(idx(G, x, y0));
  }
  return [...new Set(out)];
}

/* Hipodromun aylık bilet geliri: şehir ve çevre büyüdükçe artar */
function hippoIncome(G, c, P) { const h = B.hippo; return c.hippos ? c.hippos * (h.base + Math.sqrt(P) * h.perRoot + (Math.min(G.reg, 1000) + Math.max(0, G.reg - 1000) * 0.25) * h.perReg) : 0; }

/* ---------- mahalleler ----------
   Harita, sınırları hiç değişmeyen mahallelere bölünür (tohumdan). Gruplar şehir geneli sayılır (G.grp);
   evlere dağıtım her grubun aradığı yere göre yapılır ve toplamı her zaman G.grp ile aynıdır.
   G.oc: evde ay başında en kalabalık grup (taşınma ağır olsun diye saklanır), G.qh: mahalle memnuniyeti. */
const QCELL = 14, QNAMES = ['Çınarlı', 'Pınarbaşı', 'Hisar', 'Söğütlü', 'Taşköprü', 'Gülbahçe', 'Yenimahalle', 'Kavaklı', 'Tepebaşı', 'Ihlamur', 'Bağlar', 'Karşıyaka', 'Değirmenönü', 'Çarşıbaşı', 'Bahçeli', 'Kaleiçi', 'Sarayönü', 'Zeytinli', 'Akpınar', 'Dereboyu', 'Fidanlık', 'Yeşiltepe', 'Kocaçeşme', 'Arasta', 'Kestanelik', 'Menekşe', 'Güneyce', 'Harmanlık', 'Selvili', 'Kuyubaşı', 'Demirkapı', 'Ortaköy', 'Yukarı Mahalle', 'Aşağı Mahalle', 'Çayırlı', 'Narlı', 'Taşlık', 'Cevizli', 'Ağaçlı', 'Kemerönü', 'Bademlik', 'Kuzkaya', 'Güllük', 'Yoncalı', 'Bozkır', 'Kiremitli', 'Sazlık', 'Mimoza', 'Nergis', 'Elmalı', 'Dutluk', 'Turnalı', 'Leylak', 'Çamlık', 'Kızılcık', 'Asmalı', 'Alacalı', 'Karaağaç', 'Uluçınar', 'Sakarlı', 'Kumluk', 'Turgutlu', 'Eskihan', 'Yelkenli'];
const QMAP = new Map();
function quarterMap(G) {
  const key = G.N + ':' + G.seed; let q = QMAP.get(key); if (q) return q;
  const N = G.N, K = Math.ceil(N / QCELL), pt = []; q = new Uint8Array(N * N);
  for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) pt.push([(a + 0.2 + 0.6 * hash2(a, b, G.seed + 301)) * QCELL, (b + 0.2 + 0.6 * hash2(b, a, G.seed + 302)) * QCELL]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let bd = 1e9, bi = 0; const wx = x + (fbm(x / 5, y / 5, G.seed + 303) - 0.5) * 5, wy = y + (fbm(x / 5, y / 5, G.seed + 304) - 0.5) * 5;
    for (let k = 0; k < pt.length; k++) { const d = (pt[k][0] - wx) ** 2 + (pt[k][1] - wy) ** 2; if (d < bd) { bd = d; bi = k; } }
    q[y * N + x] = bi;
  }
  if (QMAP.size > 6) QMAP.clear(); QMAP.set(key, q); return q;
}
const quarterOf = (G, i) => quarterMap(G)[i];
function quarterName(G, id) { return (G.qn && G.qn[id]) || QNAMES[(id * 23 + (G.seed % 64)) % 64]; }
const homeHap = (G, i) => { const v = G.qh && G.qh[quarterOf(G, i)]; return v == null ? avgHap(G) : v; };

/* Grupların evlere dağılımı: { c: Int16Array, ... } (kare başına kişi). Aynı gün ve aynı nüfusla bir kez hesaplanır. */
function living(G, c) {
  c = c || cache(G);
  const homes = c.zones[Z_RES].filter(i => G.pop[i] > 0), sig = G.day + ':' + homes.length + ':' + GRP.map(g => G.grp[g]).join();
  if (c.liv && c.liv.sig === sig) return c.liv;
  const N = G.N, n = N * N, M = N + 1;
  if (!c.pull) {      // evin çevresinde (9×9) hangi işler var: 0..1
    const W = { farm: new Float32Array(n), com: new Float32Array(n), i: new Float32Array(n), o: new Float32Array(n) }, full = { farm: 14, com: 5, i: 30, o: 14 };
    for (const i of c.zones[Z_FARM]) if (G.lv[i]) W.farm[i] = 1;
    for (const i of c.zones[Z_COM]) if (G.lv[i]) W.com[i] = G.lv[i];
    for (const w of c.work) W[w.g][w.i] = w.cap;
    c.pull = {};
    for (const k in W) {
      const S = new Float64Array(M * M), o = c.pull[k] = new Float32Array(n);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = (y + 1) * M + x + 1; S[q] = W[k][y * N + x] + S[q - 1] + S[q - M] - S[q - M - 1]; }
      for (const i of c.zones[Z_RES]) { const x = i % N, y = (i / N) | 0, x0 = Math.max(0, x - 4), y0 = Math.max(0, y - 4), x1 = Math.min(N, x + 5), y1 = Math.min(N, y + 5); o[i] = Math.min(1, (S[y1 * M + x1] - S[y0 * M + x1] - S[y1 * M + x0] + S[y0 * M + x0]) / full[k]); }
    }
  }
  const p = c.pull, want = {
    v: (i) => 3 * c.square[i] + 2 * c.fun[i] - 6 * c.dirt[i] + (G.lv[i] >= 3 ? 3 : 0) + c.police[i] + c.clinic[i] - 2 * p.farm[i] - 2 * p.i[i],
    o: (i) => 3 * p.o[i] + 2 * c.school[i] + c.square[i] + c.transit[i] - 3 * c.dirt[i] + (G.lv[i] >= 2 ? 1 : 0),
    e: (i) => 5 * p.com[i] + c.transit[i] + c.police[i] - c.dirt[i],
    c: (i) => 6 * p.farm[i] - (G.lv[i] >= 3 ? 2 : 0) - p.com[i],
  };
  const left = {}, by = { sig }; for (const i of homes) left[i] = G.pop[i];
  for (const g of GRP) by[g] = new Int16Array(n);
  const k9 = { v: 1, o: 2, e: 3, c: 4 };
  for (const g of ['v', 'o', 'e', 'c']) {
    let k = G.grp[g] || 0; if (!k) continue;
    // Aynı gruptan komşular bir arada oturur (yumuşak gürültü), evini değiştirmek istemez (G.oc)
    const L = homes.filter(i => left[i] > 0).map(i => [want[g](i) + fbm((i % N) / 6, ((i / N) | 0) / 6, G.seed + 400 + k9[g]) * 4 + (G.oc && G.oc[i] === g ? 2.5 : 0), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (const [, i] of L) { if (k <= 0) break; const a = Math.min(k, left[i]); by[g][i] = a; left[i] -= a; k -= a; }
  }
  for (const i of homes) by.i[i] = left[i];      // işçiler geri kalan evlerde
  return (c.liv = by);
}
const COVK = ['water', 'police', 'school', 'clinic', 'square', 'dirt', 'fire', 'fun', 'transit'];
/* Grup × mahalle sayımı: kişi, kapsam payları, trafik */
function census(G, c) {
  c = c || cache(G); if (!c.jam) traffic(G, c);
  const liv = living(G, c); if (c.cen && c.cen.liv === liv) return c.cen;
  const qm = quarterMap(G), Q = {}, all = {};
  const blank = () => { const o = { n: 0, pen: 0 }; for (const k of COVK) o[k] = 0; return o; };
  for (const g of GRP) all[g] = blank();
  for (const i of c.zones[Z_RES]) {
    if (!(G.pop[i] > 0)) continue;
    const id = qm[i], q = Q[id] || (Q[id] = { id, P: 0, sx: 0, sy: 0, homes: 0, g: {} }); q.P += G.pop[i]; q.homes++; q.sx += (i % G.N) * G.pop[i]; q.sy += ((i / G.N) | 0) * G.pop[i];
    for (const g of GRP) { const n = liv[g][i]; if (!n) continue; for (const o of [all[g], q.g[g] || (q.g[g] = blank())]) { o.n += n; o.pen += n * (c.jpen[i] || 0); for (const k of COVK) if (c[k][i]) o[k] += n; } }
  }
  const norm = (o) => { if (o.n) { o.pen /= o.n; for (const k of COVK) o[k] /= o.n; } };
  // Komşuluk: küçük kasabada herkes iç içedir, etkisi şehir büyüdükçe belirir
  let P = 0; for (const id in Q) P += Q[id].P; const w = ramp(P, 300, 2000);
  for (const g of GRP) { norm(all[g]); all[g].near = 0; }
  for (const id in Q) for (const g in Q[id].g) { const o = Q[id].g[g]; norm(o); o.near = 0; for (const h in NEAR[g]) if (Q[id].g[h]) o.near += NEAR[g][h] * Q[id].g[h].n / Q[id].P * w; all[g].near += o.near * o.n / all[g].n; }
  return (c.cen = { liv, Q, all });
}
/* Bir grubun memnuniyet etkenleri: v = o grubun yaşadığı yerin kapsamları (şehir geneli ya da tek mahalle), E = ayın genel durumu */
function feel(G, T, c, g, v, E) {
  const n = G.grp[g] || 0, P = T.P, w = (k) => (GW[g] && GW[g][k]) || 1, unemp = n ? Math.max(0, n - T.jobs[g]) / n : 0, clean = Math.min(fv(G, 'sanayi', 'dirt'), fv(G, 'yesil', 'dirt'));
  let fer = 0; for (const k in G.ferman || {}) fer += FERMAN[k].hap[g] || 0;
  return {
        base: 50,
        water: Math.round((v.water * 15 - (1 - v.water) * 12) * Math.min(1, P / 120)),
        jobs: -Math.round(unemp * 45),
        tax: Math.round((B.taxNeutral - G.taxRate) * (G.taxRate > B.taxNeutral ? 2 : 1.4) * w('tax')),
        food: -Math.round(E.deficit * (c.outside ? 18 : 45)),
        market: g === 'e' ? Math.round(E.fill * 10 - 3) : g === 'c' ? (c.outside && E.net > 0 ? 4 : 0) : (T.comJobs > 0 ? 5 : -Math.round(4 * Math.min(1, P / 60))),
        safety: Math.round((v.police * 5 - (1 - v.police) * 12 * ramp(P, 150, 600)) * w('safety')),
        health: Math.round(v.clinic * 6 - (1 - v.clinic) * 10 * ramp(P, 250, 900)) + (G.fx.aqueduct ? 3 : 0) + (G.fx.sewer ? 4 : 0),
        edu: Math.round((v.school * 6 - (1 - v.school) * 8 * ramp(P, 200, 800)) * w('edu')),
        square: Math.round(v.square * 6 * w('square')) + (G.fx.tower ? 6 : 0) + (G.fx.quay ? 2 : 0),
        dirt: -Math.round(v.dirt * 10 * clean * w('dirt')),
        fun: Math.round(v.fun * 6 * w('fun')) + (G.raceUntil > G.day ? B.hippo.raceHap : 0),
        transit: Math.round(v.transit * 5 * w('transit')),
        traffic: -Math.round(v.pen * 14 * w('traffic') * ramp(P, 400, 1500)),
        power: T.yr >= 1890 ? Math.round((T.power * 6 - (1 - T.power) * 10 * ramp(T.yr, 1895, 1910)) * w('power')) : 0,
        waste: -Math.round((1 - T.waste) * 10 * ramp(T.yr, 1900, 1912)),
        army: c.cnt.barracks ? 3 : 0,
        event: G.ev && G.day < G.ev.until ? -G.ev.hit : 0,
        expect: -Math.round(B.expect.size * Math.sqrt(ramp(P, 200, 9000)) + B.expect.era * ramp(T.yr, 1880, 1990)),
        debt: -Math.min(15, G.debtM || 0),
        req: G.bon && G.bon[g] && G.day < G.bon[g].until ? G.bon[g].v : 0,
        gov: 3 + (G.fx.victory ? 5 : 0) + (G.fx.forest ? 6 : 0) + (G.fx.research ? 2 : 0),
        near: Math.round(v.near || 0),
        ferman: fer,
  };
}
/* Mahalle listesi: nüfus, grupların payı, memnuniyet ve en çok eksik olanlar. Ağırlıklı ortalaması şehir memnuniyetini verir. */
function quarters(G) {
  const c = cache(G), T = totals(G), S = census(G, c), E = G.env || { deficit: 0, fill: 0, net: 0 }, r = [];
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), city = {};
  for (const g of GRP) if (S.all[g].n) city[g] = feel(G, T, c, g, S.all[g], E);
  for (const id in S.Q) {
    const q = S.Q[id], f = {}; let hap = 0, top = null; const cov = {};
    for (const g in q.g) {
      const o = q.g[g], fq = feel(G, T, c, g, o, E); q.g[g].hap = G.cheat && G.cheat.hap ? 100 : clamp(G.hap[g] + sum(fq) - sum(city[g]), 0, 100);
      hap += q.g[g].hap * o.n / q.P; if (!top || o.n > q.g[top].n) top = g;
      for (const k in fq) f[k] = (f[k] || 0) + fq[k] * o.n / q.P; for (const k of COVK) cov[k] = (cov[k] || 0) + o[k] * o.n / q.P;
    }
    const lack = Object.keys(f).filter(k => LOCAL.includes(k) && Math.round(f[k]) < 0).sort((a, b) => f[a] - f[b]);
    r.push({ id: +id, name: quarterName(G, id), P: q.P, homes: q.homes, x: Math.round(q.sx / q.P), y: Math.round(q.sy / q.P), g: q.g, top, hap, f, cov, lack });
  }
  return r.sort((a, b) => b.P - a.P);
}
const LOCAL = ['water', 'safety', 'health', 'edu', 'traffic', 'dirt', 'near'];      // mahallede değiştirilebilecekler
/* Ay sonunda: kim nerede oturuyor ve mahalleler ne kadar memnun */
function settleQuarters(G, T, c) {
  c.cen = null; c.liv = null;
  const liv = living(G, c), oc = {}; for (const i of c.zones[Z_RES]) if (G.pop[i] > 0) { let b = 'i'; for (const g of GRP) if (liv[g][i] > liv[b][i]) b = g; oc[i] = b; }
  G.oc = oc; const L = quarters(G); G.qh = {}; for (const q of L) G.qh[q.id] = Math.round(q.hap);
  const bad = L.filter(q => q.P >= 150 && q.hap < 35).sort((a, b) => a.hap - b.hap)[0];
  if (bad && G.day >= (G.unrestAt || 0)) {
    G.unrestAt = G.day + 24 * DAYS_PER_MONTH; G.itibar = Math.max(0, G.itibar - 1);
    msg(G, 'unrest', `${bad.name} mahallesinde huzursuzluk var${bad.lack.length ? ': en çok ' + bad.lack.slice(0, 2).map(k => LACK[k]).join(' ve ') + ' yakınılıyor' : ''}. İtibar −1.`);
  }
}
const LACK = { water: 'susuzluktan', safety: 'asayişten', health: 'sağlık hizmetinden', edu: 'okul eksiğinden', traffic: 'trafikten', dirt: 'kirlilikten', near: 'komşuluk gerginliğinden' };

/* ---------- eskime ve yenileme ----------
   G.yb: binanın ilk karesi → kurulduğu, yükseltildiği ya da yenilendiği gün. wearOf: 0 (sağlam) … 1 (tamamen eski). */
const lifeOf = (key) => LIFE[key] == null ? B.wear.life : LIFE[key];
function wearOf(G, i, key) {
  const L = lifeOf(key), t = G.yb && G.yb[i]; if (!L || t == null) return 0;
  return clamp(((G.day - t) / 360 - L) / (L * B.wear.late), 0, 1);
}
const wOut = (w) => 1 - B.wear.out * w, wRad = (w) => 1 - B.wear.rad * w, wUp = (w) => 1 + B.wear.up * w;
/* Eskiyen her yapı: [ilk kare, tür, eskime], en eskisi başta */
function anchors(G) {
  const r = [], n = G.N * G.N;
  for (let i = 0; i < n; i++) { const c = G.sv[i]; if (c && c !== S_GOV && !isMultiCode(c) && CODE2KEY[c]) r.push([i, CODE2KEY[c]]); }
  for (const m of G.multi) if (m.k !== S_LANDMARK && m.k !== S_SITE && CODE2KEY[m.k]) r.push([idx(G, m.x, m.y), CODE2KEY[m.k]]);
  return r;
}
function wornList(G) { return anchors(G).map(([i, k]) => [i, k, wearOf(G, i, k)]).filter(a => a[2] > 0).sort((a, b) => b[2] - a[2]); }
function renewCost(G, i, key) { let v = 1; for (let l = 2; l <= lvOf(G, i); l++) v += UP.cost[l]; return priceOf(G, Math.round(SVD[key].cost * v * B.wear.renew)); }
/* from: tek bina; yoksa eskilerin hepsi, para yettiği kadar. budget verilirse en çok o kadar harcanır */
function renew(G, from, run, budget) {
  let L = wornList(G); if (from != null) L = L.filter(a => a[0] === from);
  const max = budget == null ? G.money : budget; let cost = 0, full = 0, n = 0; const done = [];
  for (const [i, k] of L) { const c = renewCost(G, i, k); full += c; if (cost + c <= max) { cost += c; n++; done.push(i); } }
  if (run && n) { for (const i of done) G.yb[i] = G.day; if (budget == null) G.money -= cost; touch(G); }
  return { n, total: L.length, cost, full };
}
/* Eski kayıtlarda binaların yaşı bilinmez: hiçbiri hemen eskimiş sayılmaz, sıraları şehre yayılır */
function guessAges(G) { G.yb = {}; for (const [i, k] of anchors(G)) { const L = lifeOf(k); if (L) G.yb[i] = G.day - Math.min(G.day, Math.floor(hash2(i, 3, G.seed) * 0.8 * L * 360)); } }

/* Seviye: tek kareli yapıda karenin, çok karelide sol üst karenin numarasıyla tutulur */
function lvOf(G, i) { return (G.up && G.up[i]) || 1; }
function upInfo(G, i) {
  const m = isMultiCode(G.sv[i]) ? multiAt(G, i) : null, a = m ? idx(G, m.x, m.y) : i, key = CODE2KEY[G.sv[i]];
  if (!key || !UPGRADABLE.includes(key)) return null;
  const lv = lvOf(G, a), d = SVD[key];
  return { key, anchor: a, lv, mul: UP.out[lv], jmul: UP.jobs[lv], cost: lv < UP.max ? priceOf(G, Math.round(d.cost * UP.cost[lv + 1])) : 0, nextMul: UP.out[lv + 1], max: UP.max };
}
function upgrade(G, i) {
  const u = upInfo(G, i);
  if (!u || u.lv >= UP.max) return { done: false, err: 'Daha fazla yükseltilemez' };
  if (G.money < u.cost) return { done: false, err: 'Hazinede yeterli para yok' };
  G.money -= u.cost; G.up = G.up || {}; G.up[u.anchor] = u.lv + 1; G.yb = G.yb || {}; G.yb[u.anchor] = G.day; touch(G);
  return { done: true, cost: u.cost, lv: u.lv + 1 };
}

function needText(need) {
  return { forest: 'Oduncu için çevrede en az 3 kare orman gerekir', rock: 'Dağın dibine kurulur', coal: 'Kömür ocağı kömür yatağının (kara kayalar) yanına kurulur', iron: 'Demir madeni demir yatağının (pas renkli kayalar) yanına kurulur' }[need];
}

function apply(G, tool, cells) {
  const q = quote(G, tool, cells);
  const d = SVD[tool];
  const whole = tool === 'gov' || (d && (d.w > 1 || d.h > 1));
  if (!q.ok.length || (whole && q.bad.length)) return { done: false, err: q.err || 'Buraya yapılamaz' };
  if (q.cost > G.money) return { done: false, err: 'Hazinede yeterli para yok' };
  G.money -= q.cost;
  if (d && d.res) for (const k in d.res) G.res[k] -= d.res[k];
  if (tool === 'buy') {
    const a = areaAt(G, cells[0]); a.own = 1; markOwn(G, a); G.bought = (G.bought || 0) + 1; G.tv = (G.tv || 0) + 1; touch(G);
    msg(G, 'land', 'Yeni arazi satın alındı.'); return { done: true, cost: q.cost, n: q.ok.length };
  }
  if (tool === 'gov') {
    const i = cells[0]; G.gov = { x: i % G.N, y: (i / G.N) | 0 };
    for (const j of q.ok) { clearTile(G, j); G.t[j] = T_GRASS; G.sv[j] = S_GOV; }
    msg(G, 'gov', 'Valilik kuruldu. Şimdi batıdaki dış yola bir yol bağla.');
  } else if (whole) {
    const i = cells[0], [w, h] = dimsR(G, d), m = { k: d.code, x: i % G.N, y: (i / G.N) | 0, w, h };
    if (w !== dims(d)[0]) m.r = 1;
    if (tool === 'site') { m.pid = PROJECTS[G.proj.i].id; G.proj.site = 1; msg(G, 'site', 'Şantiye kuruldu. Kaynaklar yol ağıyla her ay buraya taşınır.'); }
    G.multi.push(m); if (tool !== 'site') (G.yb = G.yb || {})[i] = G.day;
    for (const j of q.ok) { clearTile(G, j); G.t[j] = T_GRASS; G.sv[j] = d.code; }
  } else for (const i of q.ok) {
    if (tool === 'road') { clearTile(G, i); G.r[i] = 1; if (G.rq) G.rq[i] = 0; if (G.t[i] === T_FOREST) G.t[i] = T_GRASS; }
    else if (tool === 'roadup') { if (!G.rq) G.rq = new Array(G.N * G.N).fill(0); G.rq[i] = (G.rq[i] || 0) + 1; }
    else if (tool === 'rail') { clearTile(G, i); G.rl[i] = 1; if (G.t[i] === T_FOREST) G.t[i] = T_GRASS; }
    else if (tool === 'res' || tool === 'farm' || tool === 'com') { clearTile(G, i); G.z[i] = tool === 'res' ? 1 : tool === 'farm' ? 2 : 3; if (G.t[i] === T_FOREST) G.t[i] = T_GRASS; }
    else if (d) { clearTile(G, i); G.sv[i] = d.code; (G.yb = G.yb || {})[i] = G.day; if (G.t[i] === T_FOREST) G.t[i] = T_GRASS; }
    else if (tool === 'bulldoze') {
      if (G.r[i] === 1) { G.r[i] = 0; if (G.rq) G.rq[i] = 0; }
      else if (G.rl[i] === 1) G.rl[i] = 0;
      if (G.up) delete G.up[i];
      if (isMultiCode(G.sv[i])) { const m = multiAt(G, i); if (m) { if (G.up) delete G.up[idx(G, m.x, m.y)]; if (G.yb) delete G.yb[idx(G, m.x, m.y)]; for (const j of multiTiles(G, m)) G.sv[j] = 0; G.multi.splice(G.multi.indexOf(m), 1); } }
      else if (G.sv[i] && G.sv[i] !== S_GOV) { G.sv[i] = 0; if (G.yb) delete G.yb[i]; }
      clearTile(G, i);
    }
  }
  const wasOut = cache(G).outside;
  touch(G);
  if (!wasOut && cache(G).outside && !G.flags.connected) { G.flags.connected = 1; msg(G, 'conn', 'Şehir dış yola bağlandı. Yolların yanına konut ve tarla alanı çiz.'); }
  return { done: true, cost: q.cost, n: q.ok.length };
}

/* Bölgeyi ve üzerindeki binayı kaldırır; sakinler şehirden ayrılır */
function clearTile(G, i) {
  if (G.pop[i]) evict(G, G.pop[i], i);
  G.z[i] = 0; G.lv[i] = 0; G.pg[i] = 0; G.pop[i] = 0; if (G.up) delete G.up[i];
}
function evict(G, k, i) {
  // Giden kişiler gruplardan düşülür (gruplar şehir geneli sayılır, evler kişi sayısı tutar)
  for (let n = 0; n < k; n++) {
    let b = 'c'; for (const g of GRP) if ((G.grp[g] || 0) > (G.grp[b] || 0)) b = g;
    if (G.grp[b] > 0) G.grp[b]--;
  }
  if (i != null) G.pop[i] = Math.max(0, G.pop[i] - k);
}

/* ---------- fermanlar ---------- */
function fermanCost(G, T, k) { const d = FERMAN[k]; return d.farm ? T.farmJobs * d.farm : (d.per || 0) * T.P * (d.cov ? T.cov[d.cov] : 1); }
const fermanSlots = (G) => B.itibarSlots.filter(x => G.itibar >= x).length;
const fermanWord = (G) => yearOf(G) < 1923 ? 'Ferman' : 'Kararname';
/* Yürürlüğe koy ya da kaldır. İlk yıl içinde vazgeçmek itibar kaybettirir. */
function ferman(G, k) {
  const d = FERMAN[k]; if (!d || !G.gov) return { err: 'Önce Valiliği kur.' };
  G.ferman = G.ferman || {};
  if (has(G, k)) {
    const early = G.day - G.ferman[k] < 360; delete G.ferman[k]; if (early) G.itibar = Math.max(0, G.itibar - 3);
    return { done: true, on: false, text: `${d.name} kaldırıldı.${early ? ' Bir yıl dolmadan vazgeçildiği için itibar −3.' : ''}` };
  }
  if (lockYear(G) < d.year) return { err: `${d.name} ${d.year} yılında çıkarılabilir.` };
  const n = Object.keys(G.ferman).length, cap = fermanSlots(G), nx = B.itibarSlots[cap];
  if (n >= cap) return { err: `Aynı anda en çok ${cap} tane yürürlükte olabilir.${nx ? ' Bir tane daha için itibar ' + nx + ' olmalı.' : ''}` };
  G.ferman[k] = G.day; return { done: true, on: true, text: `${d.name} ilan edildi.` };
}

/* Grupların toplamı evlerde oturanlara eşit olmalı; eski kayıtlardaki farkı kapatır */
function reconcile(G) {
  let P = 0; for (const p of G.pop) P += p; const S = GRP.reduce((a, g) => a + (G.grp[g] || 0), 0); if (S === P || !S) return;
  let left = P; for (const g of GRP) { G.grp[g] = Math.floor((G.grp[g] || 0) * P / S); left -= G.grp[g]; }
  G.grp.i += left;
}

/* ---------- simülasyon ---------- */
function msg(G, k, text) { G.msgs.push({ k, text, d: G.day }); }

/* Bir oyun günü */
/* ---------- hileler ----------
   Menüdeki sürüm yazısına 7 kez dokununca açılır. Süreklilerin (money, hap, all) durumu G.cheat'te, kaç kez kullanıldığı G.hile'de. */
const freeBuild = (G) => !!(G.cheat && G.cheat.all), lockYear = (G) => freeBuild(G) ? 9999 : yearOf(G);
function keepCheats(G) {
  if (G.cheat.money) G.money = Math.max(G.money, 1e7);
  if (G.cheat.hap) for (const g of GRP) G.hap[g] = 100;
}
const CHEATS = {
  HAZINE: ['Hazineye 100.000', (G) => { G.money += 1e5; return 'Hazineye 100.000 geldi.'; }],
  PADISAH: ['Bitmeyen hazine (aç/kapa)', (G) => flip(G, 'money', 'Hazine artık hiç bitmez.', 'Bitmeyen hazine kapandı.')],
  AMBAR: ['Ambarı ağzına kadar doldurur', (G) => { const cap = stockCap(G, cache(G)); for (const r of RES) G.res[r] = Math.max(G.res[r], cap); return 'Ambar ağzına kadar doldu.'; }],
  BAYRAM: ['Herkes hep mutlu (aç/kapa)', (G) => flip(G, 'hap', 'Şehirde bayram var, herkes mutlu.', 'Bayram bitti.')],
  MIMAR: ['Bütün binalar ve yollar açık (aç/kapa)', (G) => { const t = flip(G, 'all', 'Bütün binalar açıldı: yıl, nüfus ve görev beklemez.', 'Bina kilitleri geri geldi.'); if (G.cheat.all) { addRailStub(G); touch(G); } return t; }],
  ARAZI: ['Bütün harita senin', (G) => { if (!G.own || G.own.every(Boolean)) return { err: 'Bütün arazi zaten şehrin.' }; for (const a of G.areas || []) a.own = 1; G.own.fill(1); touch(G); return 'Haritanın tamamı artık şehrin.'; }],
  GOREV: ['Süren görevi hemen bitirir', (G) => { if (!G.proj) return { err: 'Şu an görev yok.' }; const m = G.multi.find(q => q.k === S_SITE); if (!m) return { err: 'Önce şantiyeyi kur, sonra kodu yaz.' }; const n = projOf(G).name; finishProject(G, m); return n + ' bir gecede bitti.'; }],
  ZAMAN: ['Takvim 10 yıl ileri', (G) => { const D = 3600; G.day += D; if (G.proj) { G.proj.start += D; G.proj.due += D; } if (G.req) G.req.due += D; if (G.raceUntil) G.raceUntil += D; if (G.ev) G.ev.until += D; for (const k in G.bon || {}) G.bon[k].until += D; for (const k in G.yb || {}) G.yb[k] += D; for (const k in G.ferman || {}) G.ferman[k] += D; if (G.reqAt) G.reqAt += D; if (G.unrestAt) G.unrestAt += D; for (const k in G.mark || {}) G.mark[k].until += D; return `Takvim ${yearOf(G)} yılına geldi, şehir aynı kaldı.`; }],
  NAZAR: ['Şehre bir afet gönderir', (G) => { const T = totals(G), n = G.msgs.length; for (const k of ['fire', 'flood', 'plague'].sort(() => Math.random() - 0.5)) { disasters(G, T, cache(G), k); if (G.msgs.length > n) return 'Nazar değdi!'; } return { err: 'Şehir daha çok küçük, nazar değmedi.' }; }],
};
function flip(G, k, on, off) { G.cheat = G.cheat || {}; G.cheat[k] = G.cheat[k] ? 0 : 1; keepCheats(G); return G.cheat[k] ? on : off; }
function cheat(G, text) {
  const key = String(text || '').toLocaleUpperCase('tr').replace(/[İIı]/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/[^A-Z]/g, '');
  if (!Object.hasOwn(CHEATS, key)) return { err: 'Böyle bir kod yok.' };
  if (!G.gov) return { err: 'Önce Valiliği kur.' };
  const r = CHEATS[key][1](G); if (r.err) return r; G.hile = (G.hile || 0) + 1; return { done: true, key, text: r };
}

function step(G) {
  if (!G.gov) { G.day++; if (G.day % DAYS_PER_MONTH === 0) monthEnd(G); return; }
  const c = cache(G), N = G.N;
  // 1) İnşaatlar ilerler
  for (let i = 0; i < N * N; i++) if (G.z[i] && G.lv[i] > 0 && G.pg[i] < 1) {
    G.pg[i] = Math.min(1, G.pg[i] + 1 / B.buildDays[G.z[i]]);
  }
  // 2) Bölgeler talebe göre gelişir (aynı anda sınırlı inşaat: ustalar ve malzeme)
  let T = totals(G);
  const maxBuild = 3 + Math.floor(T.P / 80);
  if (T.building < maxBuild) {
    develop(G, Z_FARM, T.dFarm, c, T);
    develop(G, Z_RES, T.dRes, c, T);
    develop(G, Z_COM, T.dCom, c, T);
  }
  // 3) Göç ve nüfus
  T = totals(G);
  migrate(G, T);
  employ(G);
  G.day++;
  if (G.day % DAYS_PER_MONTH === 0) monthEnd(G);
  if (G.cheat) keepCheats(G);
}

/* İşyerlerinde kimin çalıştığı (G.emp: binanın ilk karesi → çalışan sayısı, aileleriyle).
   Grubun kişi sayısı sabittir; burada yalnızca işyerlerine dağıtılır:
   çalışan yerinde kalır, işsizler boş işlere girer, kişi azalırsa işyerlerinden orantılı eksilir.
   Yeni ya da yükseltilmiş işyeri bu yüzden boş açılır ve gelen göçle dolar. */
function employ(G) {
  const c = cache(G), old = G.emp || {}, emp = {};
  for (const g of ['i', 'o']) {
    const L = c.work.filter(w => w.g === g);
    let W = G.grp[g] || 0;
    if (g === 'o' && G.gov) {        // Valilik memurları önce
      emp.gov = Math.min(B.govJobs, W); W -= emp.gov;
    }
    let sum = 0; for (const w of L) { const e = Math.min(w.cap, old[w.i] || 0); emp[w.i] = e; sum += e; }
    if (sum > W) {                    // kişi azaldı: her işyerinden orantılı
      const f = W / sum; let left = W;
      for (const w of L) { emp[w.i] = Math.floor(emp[w.i] * f); left -= emp[w.i]; }
      for (const w of L) { if (left <= 0) break; if (emp[w.i] < w.cap) { emp[w.i]++; left--; } }
    } else {                          // işsizler boş işlere: boşluğa göre orantılı
      let free = W - sum, vac = 0; for (const w of L) vac += w.cap - emp[w.i];
      if (free > 0 && vac > 0) {
        const f = Math.min(1, free / vac);
        for (const w of L) { const a = Math.min(w.cap - emp[w.i], Math.floor((w.cap - emp[w.i]) * f)); emp[w.i] += a; free -= a; }
        for (const w of L) { if (free <= 0) break; if (emp[w.i] < w.cap) { emp[w.i]++; free--; } }
      }
    }
  }
  G.emp = emp;
}
// Bir binanın çalışanı ve kapasitesi (çok kareli binada herhangi bir karesi verilebilir)
function staffOf(G, i) {
  const c = cache(G); let a = i;
  if (G.sv[i] && (isMultiCode(G.sv[i]) || G.sv[i] === S_LANDMARK)) { const m = G.multi.find(m => i % G.N >= m.x && i % G.N < m.x + (m.w || 2) && ((i / G.N) | 0) >= m.y && ((i / G.N) | 0) < m.y + (m.h || 2)); if (m) a = multiTiles(G, m)[0]; }
  const w = c.work.find(w => w.i === a); if (!w) return null;
  return { n: (G.emp || {})[a] || 0, cap: w.cap, g: w.g };
}

function develop(G, z, demand, c, T) {
  if (demand <= 0) return;
  const list = c.zones[z].filter(i => c.served[i]);
  if (!list.length) return;
  // Talebin büyüklüğüne göre bugün kaç deneme
  const tries = Math.min(4, Math.ceil(demand / (z === Z_RES ? 6 : z === Z_FARM ? 3 : 5)));
  for (let k = 0; k < tries; k++) {
    if (rng(G) > 0.65) continue;
    const i = list[(rng(G) * list.length) | 0];
    if (G.pg[i] < 1 && G.lv[i] > 0) continue;                 // inşaat sürüyor
    const lv = G.lv[i];
    if (lv === 0) { G.lv[i] = 1; G.pg[i] = 0; continue; }       // yeni bina
    if (canUpgrade(G, i, z, lv, c, T)) { G.lv[i] = lv + 1; G.pg[i] = 0; }
  }
}

function canUpgrade(G, i, z, lv, c, T) {
  if (z === Z_RES) {
    if (lv >= 6) return false;
    if (lv === 5) return T.yr >= 1980 && T.power >= 0.9 && c.transit[i] && c.clinic[i] && c.school[i] && !c.dirt[i] && homeHap(G, i) > 62;     // gökdelen
    if (lv === 4) return T.yr >= 1950 && T.power >= 0.9 && c.transit[i] && c.clinic[i] && !c.dirt[i] && homeHap(G, i) > 60;     // blok apartman
    if (lv === 3) return T.yr >= 1890 && T.power >= 0.9 && c.transit[i] && c.water[i] && !c.dirt[i] && homeHap(G, i) > 58;   // apartman: elektrik ve ulaşım ister
    if (!c.water[i] || c.dirt[i]) return false;                   // su yoksa ya da maden dibindeyse ev büyümez
    if (lv === 2) return homeHap(G, i) > 56 && (c.square[i] || c.school[i]) && nearZone(G, i, Z_COM, 6);
    return true;
  }
  if (z === Z_FARM) return lv < 2 && T.P >= 80 && countAround(G, i, Z_FARM) >= 2;
  if (z === Z_COM) return (lv === 1 && T.P >= 120) || (lv === 2 && T.P >= 400 && avgHap(G) > 58) ||
    (lv === 3 && T.yr >= 1890 && T.power >= 0.9 && c.transit[i]) || (lv === 4 && T.yr >= 1950 && T.power >= 0.9 && c.transit[i] && avgHap(G) > 60) || (lv === 5 && T.yr >= 1980 && T.power >= 0.9 && c.transit[i] && avgHap(G) > 62);     // iş hanı, mağazalar
  return false;
}
function nearZone(G, i, z, r) {
  const N = G.N, x0 = i % N, y0 = (i / N) | 0;
  for (let y = y0 - r; y <= y0 + r; y++) for (let x = x0 - r; x <= x0 + r; x++) if (inMap(G, x, y) && G.z[idx(G, x, y)] === z && G.lv[idx(G, x, y)] > 0) return true;
  return false;
}
function countAround(G, i, z) { let k = 0; for (const j of neigh4(G, i)) if (G.z[j] === z) k++; return k; }

function migrate(G, T) {
  const P = T.P;
  // Gelenler: dış bağlantı, boş konut ve iş ya da toprak arayan aileler
  if (T.outside && T.free > 0 && avgHap(G) > 30) {
    const lim = fv(G, 'iskan', 'grow') * (B.growth.base + P * B.growth.per) * (1 + 1.5 * ramp(yearOf(G), 1950, 2020));      // ulaşım geliştikçe göç hızlanır
    const monthly = Math.min(T.free, lim, fv(G, 'iskan', 'grow') * T.vacAll * 0.7 + 2.5 + Math.max(0, avgHap(G) - 50) * 0.08 * Math.sqrt(P + 16));
    G.imm += monthly / DAYS_PER_MONTH;
  } else G.imm *= 0.9;
  // Doğal artış: 1850'de yılda yaklaşık %1
  G.born += P * 0.01 / 12 / DAYS_PER_MONTH;
  // Gidenler: işsizlik ve mutsuzluk
  const leave = (T.unAll * 0.25 + Math.max(0, 40 - avgHap(G)) * P * 0.004) / DAYS_PER_MONTH;
  G.out += leave;
  while (G.imm >= 1 || G.born >= 1) {
    const fromBirth = G.born >= 1;
    if (fromBirth) G.born -= 1; else G.imm -= 1;
    if (!settle(G, T)) { G.imm = 0; G.born = Math.min(G.born, 0.99); break; }
  }
  while (G.out >= 1 && P > 0) {
    G.out -= 1;
    // İşsiz grubun bir üyesi ayrılır
    let g = null;
    for (const k of GRP) if (T.un[k] > 0 && (!g || T.un[k] > T.un[g])) g = k;                 // önce geçimi olmayanlar
    if (!g) for (const k of GRP) if (G.grp[k] > 0 && (!g || G.hap[k] < G.hap[g])) g = k;       // yoksa en mutsuz grup
    if (!g || !G.grp[g]) break;
    const homes = []; for (let i = 0; i < G.N * G.N; i++) if (G.pop[i] > 0) homes.push(i);
    if (!homes.length) break;
    let h = homes[(rng(G) * homes.length) | 0]; const h2 = homes[(rng(G) * homes.length) | 0]; if (homeHap(G, h2) < homeHap(G, h)) h = h2;      // mutsuz mahalleden daha çok giden olur
    G.pop[h]--; G.grp[g]--;
    T.un[g] = Math.max(0, T.un[g] - 1);
  }
  if (G.out > 3) G.out = 3;
}

/* Yeni bir kişiyi boş bir eve yerleştirir ve mesleğini işe göre seçer */
function settle(G, T) {
  const c = cache(G), homes = [];
  for (const i of c.zones[Z_RES]) if (G.pg[i] >= 1 && G.lv[i] > 0 && G.pop[i] < B.resCap[G.lv[i]]) homes.push(i);
  if (!homes.length) return false;
  let h = homes[(rng(G) * homes.length) | 0]; const h2 = homes[(rng(G) * homes.length) | 0]; if (homeHap(G, h2) > homeHap(G, h)) h = h2;      // yeni gelen memnun mahalleyi seçer
  G.pop[h]++;
  let g = null;
  const can = (k) => k !== 'o' || G.grp.o < B.govJobs || T.cov.school > 0.15;      // eğitimliler mektebi olan şehre gelir
  for (const k of ['c', 'i', 'e', 'o']) if (T.vac[k] > 0 && can(k) && (!g || T.vac[k] > T.vac[g])) g = k;
  if (T.vac.v > 0 && avgHap(G) > 55 && rng(G) < 0.3) g = 'v';                       // varlıklılar memnun şehre yerleşir
  if (!g) { g = 'c'; for (const k of ['i', 'e']) if (T.jobs[k] && G.grp[k] / T.jobs[k] < (T.jobs[g] ? G.grp[g] / T.jobs[g] : 9)) g = k; }
  G.grp[g]++; if (T.vac[g] > 0) T.vac[g]--;
  T.P++; T.free--;
  return true;
}

/* Ay sonu: üretim, bütçe, gıda, memnuniyet, görevler, kayıtlar */
function monthEnd(G) {
  // Eskime yılda bir yenilenir; kendiliğinden yenileme açıksa her ay hazinenin elverdiği kadarı yapılır
  if (dateOf(G).month === 0) touch(G);
  let renewed = 0;
  if (G.opt.renew && cache(G).worn) { const keep = Math.max(500, Object.values(G.last.exp).reduce((a, b) => a + b, 0) - (G.last.exp.renew || 0)); renewed = renew(G, null, true, Math.max(0, G.money - keep)).cost; }
  const T = totals(G), c = cache(G), P = T.P;
  const emp = {}; for (const g of GRP) emp[g] = g === 'v' ? G.grp.v : Math.min(G.grp[g], T.jobs[g]);
  const ec = emp.c, ei = emp.i;
  const r = G.taxRate / 100;
  // Gıda
  const prod = ec * T.yieldPP + T.fish, cons = P * B.foodPerPerson + T.army, net = prod - cons;
  G.food = { prod: Math.round(prod), cons: Math.round(cons), net: Math.round(net) };
  // Kaynak üretimi: işçi bulunduğu ölçüde
  if (!G.emp) employ(G);
  const E = G.emp || {}, wf = {};       // binada çalışan oranı ve tür bazında toplam
  const wkey = {}; for (const w of c.work) { const e = Math.min(w.cap, E[w.i] || 0); wf[w.i] = w.cap ? e / w.cap : 0; const s = wkey[w.key] || (wkey[w.key] = [0, 0]); s[0] += e; s[1] += w.cap; }
  const sf = (k) => wkey[k] && wkey[k][1] ? wkey[k][0] / wkey[k][1] : 0;
  const made = {}, sold = {};
  let sales = 0;
  const pm = (G.fx.rail ? 1.3 : 1) * (c.cnt.port ? B.port.res * (G.map === 'sea' ? 1.2 : 1) : 1);
  const railMade = {};
  for (const b of c.ind) { const d = SVD[b.key], k = d.out, a = d.rate * b.f * (wf[b.i] || 0); made[k] = (made[k] || 0) + a; G.res[k] += a; if (b.rail) railMade[k] = (railMade[k] || 0) + a; }
  const before = { komur: G.res.komur, demir: G.res.demir };
  if (c.cnt.barracks) { const need = B.barracks.coal * c.cnt.barracks; G.res.komur = Math.max(0, G.res.komur - need); }
  // Santraller kömür yakar; fabrikalar kömür ve demir işler
  const A = c.act || {};
  if (A.power) {
    const need = B.power.coal * A.power, had = G.res.komur >= need;
    G.res.komur = Math.max(0, G.res.komur - need);
    if (!had && !G.flags.noCoal) msg(G, 'nocoal', 'Santrale kömür yetişmiyor, şehirde karartma var. Kömür üretimini artır.');
    G.flags.noCoal = had ? 0 : 1;
  } else G.flags.noCoal = 0;
  // Fabrikalar, görev şantiyesinin bu ay alacağı payı ambarda bırakır: önce görev, sonra fabrika
  const pj = G.proj && G.proj.site ? projOf(G) : null;
  const rsv = (k) => pj && pj.needs[k] ? Math.max(0, Math.min(pj.needs[k] - (G.proj.got[k] || 0), B.deliverPerMonth * (c.railOut ? 2 : 1))) : 0;
  // Fabrikalar (seviyeye göre ağırlıklı birim): hammadde yettiği oranda tam gelir
  // Hammadde işleyen yerler: önce ambar, eksik kalan dışarıdan alınır (demiryolu/liman/karayolu)
  const fu = A.factory || 0, users = { factory: { komur: B.factory.coal, demir: B.factory.iron }, marangoz: SVD.marangoz.use, dokum: SVD.dokum.use };
  const need = {}; for (const k in users) for (const r in users[k]) need[r] = (need[r] || 0) + (A[k] || 0) * users[k][r];
  const fr = {};
  for (const r in need) { if (!need[r]) { fr[r] = 1; continue; } const local = clamp(G.res[r] - rsv(r), 0, need[r]); G.res[r] -= local; fr[r] = local / need[r]; }
  // Valinin aylık alım siparişleri: ambardaki boş yer ve hazine kadar alınır, gelecek ay kullanılır
  const cap = stockCap(G, c), mul = buyMul(G, c), imp = {}; let impCost = 0;
  if (mul) for (const r of RES) {
    const want = Math.min((G.buy || {})[r] || 0, B.imp.max, Math.max(0, cap - G.res[r])), unit = B.price[r] * mul;
    const amt = Math.floor(Math.min(want, Math.max(0, G.money - impCost) / unit));
    if (amt > 0) { G.res[r] += amt; imp[r] = amt; impCost += amt * unit; }
  }
  const fedOf = (k) => Math.min(...Object.keys(users[k]).map(r => fr[r] ?? 1));
  const frac = fu ? fedOf('factory') : 0;
  const techInc = (A.tech || 0) * 500 * (0.4 + 0.6 * T.power) * sf('tech');
  const workInc = (A.atolye || 0) * SVD.atolye.inc * sf('atolye') + (A.marangoz || 0) * SVD.marangoz.inc * fedOf('marangoz') * sf('marangoz') + (A.dokum || 0) * SVD.dokum.inc * fedOf('dokum') * sf('dokum') + ((A.sanayi || 0) * SVD.sanayi.inc * sf('sanayi') + (A.lojistik || 0) * SVD.lojistik.inc * sf('lojistik')) * (0.4 + 0.6 * T.power);
  const mkt = (k, v) => { const [a, p, q] = B.market[k], m = (a + P * p * (1 + ramp(T.yr, 1950, 2050)) + G.reg * q); return v > 0 ? m * (1 - Math.exp(-v / m)) : 0; };
  const facRaw = fv(G, 'sanayi', 'goods') * (workInc + techInc + (G.fx.osb ? 1.5 : 1) * B.factory.income * fu * sf('factory') * (0.3 + 0.7 * T.power) * (0.4 + 0.6 * frac)), facInc = mkt('goods', facRaw);
  G.used = { komur: Math.round(before.komur - G.res.komur + (imp.komur || 0)), demir: Math.round(before.demir - G.res.demir + (imp.demir || 0)), kereste: Math.round(before.kereste - G.res.kereste + (imp.kereste || 0)) || undefined, fed: frac, fac: fu, imp, impCost: Math.round(impCost) };
  for (const k of RES) {
    if (G.res[k] > cap) {
      const over = G.res[k] - cap; G.res[k] = cap;
      // Demiryoluna bağlı ocak ve madenlerin malı daha pahalıya satılır
      const share = made[k] ? Math.min(1, (railMade[k] || 0) / made[k]) : 0;
      if (c.outside || c.railOut) { sold[k] = over; sales += over * B.price[k] * pm * (1 + share * B.railPrice); }
    }
  }
  for (const k of RES) { made[k] = Math.round(made[k] || 0); sold[k] = Math.round(sold[k] || 0); }
  G.made = made; G.sold = sold;
  // Gelir
  const race = c.hippos > 0 && dateOf(G).month === B.hippo.raceMonth;   // ayın sonunda tarih bir sonraki aya geçmiş olur
  const fill = T.comJobs ? Math.min(1, (P * (1 + 0.3 * T.cov.transit) + G.reg) / (T.comJobs * 4)) : 0;   // müşteri: şehir (istasyon yakınında daha çok) + bölge
  G.sat = { goods: facRaw > 0 ? facInc / facRaw : 1, res: sales > 0 ? mkt('res', sales) / sales : 1 };
  const vis = Math.min(G.reg, 1000) + Math.max(0, G.reg - 1000) * 0.25;      // ziyaretçi: bölge büyüdükçe artışı yavaşlar
  const inc = {
    taxC: ec * B.wage.c * r,
    taxI: ei * B.wage.i * r,
    taxE: emp.e * B.wage.e * r * fv(G, 'pazar', 'cut'), taxO: emp.o * B.wage.o * r, taxV: emp.v * B.wage.v * r * fv(G, 'luks', 'tax'),
    taxCom: emp.e * B.comProfit * fill * r * fv(G, 'pazar', 'cut'),
    trade: c.outside && net > 0 ? mkt('food', net * B.exportPrice * (c.cnt.port ? B.port.food * (G.map === 'sea' ? 1.2 : 1) : 1)) : 0,
    sales: mkt('res', sales),
    tourism: (c.tourism ? 40 + vis * 0.15 : 0) + (c.air ? 150 + vis * 0.35 : 0) + (c.expo ? 300 + vis * 0.4 : 0) + (A.han || 0) * 12 + ['gozcu', 'kizkule', 'saray', 'tapinak'].reduce((a, k) => a + (A[k] ? SVD[k].tour[0] + vis * SVD[k].tour[1] : 0), 0),      // anıtlar ve havalimanı
    tickets: hippoIncome(G, c, P) * (race ? B.hippo.raceMul : 1) + (c.stadium ? 60 + Math.sqrt(P) * 2.5 : 0) + (A.saha || 0) * (20 + Math.sqrt(P) * 0.8),
    factory: facInc,
  };
  const svcUp = (Object.keys(c.cnt).reduce((a, k) => a + (SVD[k].upkeep || 0) * c.cnt[k], 0) + c.upExtra) * (G.fx.smart ? 0.75 : 1);
  const exp = {
    roads: (c.roadW || c.roads) * B.upkeep.road + c.rails * B.upkeep.rail + c.levees * B.upkeep.levee,
    bridges: c.bridges * B.upkeep.bridge,
    gov: G.gov ? B.upkeep.gov : 0,
    services: svcUp,
    farm: T.farmUp,
    city: P * B.cityCost * ramp(P, 600, 20000) * (1 + 0.8 * ramp(T.yr, 1900, 2050)),
    ferman: Object.keys(G.ferman || {}).reduce((a, k) => a + fermanCost(G, T, k), 0),
    import: impCost,
    loan: G.loan ? Math.min(G.loan.pay, G.loan.bal * (1 + G.loan.rate / 12)) : 0,
  };
  if (race) { G.raceUntil = G.day + 2 * DAYS_PER_MONTH; msg(G, 'race', `Büyük yarış günü! Hipodrom bu ay ${Math.round(inc.tickets).toLocaleString('tr-TR')} bilet geliri getirdi, halk bayram ediyor.`); }
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  // Merkeze giden pay: yalnızca ay fazla verdiyse, büyüyen şehirde artan oranda
  const surplus = sum(inc) - sum(exp); exp.renew = renewed;
  const cut = centerCut(G, P, surplus), shareRate = surplus > 0 ? cut / surplus : 0;
  exp.share = cut;
  const netMoney = surplus - exp.share - renewed;
  if (G.gov) G.money += netMoney;
  // Bölge talebi: memnun, itibarlı ve bağlantılı şehir çevresinde ün kazanır
  if (c.outside) G.reg = Math.max(0, G.reg + B.regGrowth * clamp((avgHap(G) - 35) / 30, -1, 1.5) * (0.75 + G.itibar / 200) * (G.fx.rail ? 1.4 : 1) + (has(G, 'pazar') ? FERMAN.pazar.reg : 0) + (c.railOut ? 1.5 : 0) + (c.cnt.port ? B.port.reg : 0) + Math.min(3, c.cnt.pstation || 0) * 0.5 + (A.factory || 0) * 0.8 + (c.motorOut ? 4 : 0) + (c.air ? 3 : 0) + (G.fx.osb ? 3 : 0) + (c.hsr ? 6 : 0) + Math.min(3, A.han || 0) + (A.avm ? 2 : 0) + (A.lojistik ? (c.motorOut ? 3 : 1) : 0));
  G.reg = Math.min(G.reg, 150 + P * 0.5);      // bölge talebi şehrin büyüklüğüyle sınırlı
  G.last = { inc, exp, net: netMoney, share: shareRate };
  if (shareRate >= 0.03 && !G.flags.eco) { G.flags.eco = 1; msg(G, 'eco', 'Şehir kendi ayakları üstünde duruyor: merkez artık aylık fazladan pay istiyor, işçilik ve arsa da pahalanıyor. İkisi de şehirle birlikte yavaşça artar (Bütçe).'); }
  if (G.loan) { const L = G.loan; L.bal = L.bal * (1 + L.rate / 12) - exp.loan; L.left--; if (L.left <= 0 || L.bal < 1) { G.loan = null; msg(G, 'loan', 'Banka kredisi bitti, son taksit ödendi.'); } }
  // Memnuniyet: ihtiyaçlar şehir büyüdükçe belirir
  G.tr = traffic(G, c);
  if (P > 0) {
    const deficit = net < 0 ? -net / Math.max(1, cons) : 0;
    G.env = { deficit, fill, net }; const S = census(G, c);
    for (const g of GRP) {
      const n = G.grp[g] || 0;
      const f = feel(G, T, c, g, n ? S.all[g] : { ...T.cov, pen: (G.tr || {}).pen || 0, near: 0 }, G.env);
      const target = clamp(Object.values(f).reduce((a, b) => a + b, 0), 0, 100);
      G.hf[g] = f;
      G.hap[g] = Math.round((G.hap[g] + (target - G.hap[g]) * 0.35) * 10) / 10;
    }
  }
  if (dateOf(G).month === 0) G.pl = Math.round((1 + B.ease.price * tight(G, P)) * 20) / 20;
  retrain(G, T);
  settleQuarters(G, T, c);
  debts(G);
  projects(G, c);
  requests(G, T);
  report(G, T);
  regrow(G);
  if (G.opt.disasters) disasters(G, T, c);
  riskOf(G, T, c);
  for (const k in G.mark) if (G.mark[k].until <= G.day) delete G.mark[k];
  G.hist.push({ m: G.day / DAYS_PER_MONTH | 0, P, money: Math.round(G.money), net: Math.round(netMoney), hap: Math.round(avgHap(G)) });
  if (G.hist.length > 240) G.hist.shift();
  // Uyarılar
  if (P > 30 && net < -3 && !G.flags.foodWarn) { G.flags.foodWarn = 1; msg(G, 'food', 'Gıda yetmiyor. Daha fazla tarla alanı aç.'); }
  if (net >= 0) G.flags.foodWarn = 0;
  if (dateOf(G).month === 0 && !G.opt.renew) {      // yılda bir bakılır; sayı artmadıkça tekrar söylenmez
    const old = Object.keys(c.wear).length; if (old > (G.flags.worn || 0) + Math.max(0, Math.floor((G.flags.worn || 0) * 0.5))) msg(G, 'worn', `${old} bina eskidi: daha az iş görüyor, daha çok bakım istiyor. Şehir › Altyapı sekmesinden yenileyebilirsin.`);
    G.flags.worn = old;
  }
  if (P >= 25 && !c.cnt.fountain && !G.flags.waterTip) { G.flags.waterTip = 1; msg(G, 'water', 'Evlerin büyümesi için su gerek: konutların yakınına çeşme kur.'); }
  if (P >= 200 && !c.cnt.police && !G.flags.policeTip) { G.flags.policeTip = 1; msg(G, 'police', 'Kasaba büyüdükçe asayiş önem kazanıyor. Bir karakol kur.'); }
  if (P >= 300 && !c.cnt.school && !G.flags.schoolTip) { G.flags.schoolTip = 1; msg(G, 'school', 'Aileler çocukları için mektep istiyor.'); }
  if (P >= 400 && !c.cnt.clinic && !G.flags.clinicTip) { G.flags.clinicTip = 1; msg(G, 'clinic', 'Kalabalık arttıkça hastalık riski büyüyor. Bir hekimhane kur.'); }
  if (G.money < 0 && !G.flags.debt) { G.flags.debt = 1; msg(G, 'debt', 'Hazine eksiye düştü. Borç sürdükçe itibar ve memnuniyet azalır; bir yıl sürerse merkez el koyar.'); }
  if (G.money >= 0) G.flags.debt = 0;
  let top = 0; for (const m of [100, 250, 500, 1000, 2000, 5000, 10000, 25000, 50000, 100000]) if (P >= m && !G.flags['p' + m]) { G.flags['p' + m] = 1; top = m; }
  if (top) msg(G, 'pop', `Nüfus ${top.toLocaleString('tr-TR')} kişiyi geçti.`);
  if (T.yr >= 1970 && !G.flags.era4) { G.flags.era4 = 1; msg(G, 'era', 'Yeni dönem: Bilgi çağı (1970–2010). Metro, nükleer santral, geri dönüşüm ve teknopark açılıyor; 1980’den sonra gökdelen ve ofis kuleleri.'); }
  if (T.yr >= 2010 && !G.flags.era5) { G.flags.era5 = 1; msg(G, 'era', 'Yeni dönem: Yeşil çağ (2010–2050). Güneş tarlası ve rüzgâr türbini açıldı; 2030’da dikey tarım, 2060’ta füzyon.'); }
  if (T.yr >= 2050 && !G.flags.era6) { G.flags.era6 = 1; msg(G, 'era', 'Gelecek (2050–2100): şehir daha az enerjiyle daha çok iş yapıyor. Son görevler araştırma merkezi ve kent ormanı.'); }
  if (T.yr >= 1930 && !G.flags.era3) { G.flags.era3 = 1; msg(G, 'era', 'Yeni dönem: Motor çağı (1930–1970). Otobüs durağı, lise, hastane ve çimento fabrikası açıldı; konaklar ve apartmanlar 1950’den sonra blok apartmana dönüşebilir.'); }
  if (T.yr >= 1890 && !G.flags.era2) { G.flags.era2 = 1; msg(G, 'era', 'Yeni dönem: Elektrik çağı (1890–1930). Üretim menüsünde santral ve fabrika, Hizmet menüsünde tramvay durağı ve çöp alanı açıldı.'); }
  if (T.yr >= 1896 && T.power < 0.5 && !G.flags.powerTip) { G.flags.powerTip = 1; msg(G, 'power', 'Halk elektrik istiyor: Üretim menüsünden santral kur.'); }
  if (T.yr >= 1901 && T.waste < 0.5 && !G.flags.wasteTip) { G.flags.wasteTip = 1; msg(G, 'waste', 'Çöpler birikiyor: Hizmet menüsünden çöp alanı kur.'); }
  msg(G, 'month', '');
}

/* Hazine eksideyse: her ay itibar düşer, halk huzursuzlanır. Bir yıl sürerse merkez borcu kapatır, itibar çok düşer. */
function debts(G) {
  if (G.money >= 0) { G.debtM = 0; return; }
  G.debtM = (G.debtM || 0) + 1; G.itibar = Math.max(0, G.itibar - 1);
  if (G.debtM >= 12) { G.money = 500; G.debtM = 0; G.itibar = Math.max(0, G.itibar - 20); msg(G, 'debt', 'Merkez şehrin borcunu kapattı. İtibar çok düştü; giderleri azalt ya da geliri artır.'); }
}

/* ---------- halkın talepleri ---------- */
/* Yaklaşık iki yılda bir, bir nüfus grubu eksik gördüğü bir hizmeti ister. Süresinde karşılanırsa ödül ve itibar gelir. */
const REQ = {
  water: ['temiz su', 'Çeşme'], police: ['daha çok asayiş', 'Karakol'], fire: ['yangına karşı güvence', 'İtfaiye'], school: ['okul', 'Mektep ya da lise'], clinic: ['sağlık hizmeti', 'Hekimhane ya da hastane'],
  square: ['meydan ve yeşil alan', 'Meydan'], fun: ['eğlence yeri', 'Tiyatro, sinema ya da saha'], transit: ['toplu taşıma', 'Durak hattı ya da metro'],
};
const REQ_W = { police: 'safety', clinic: 'health', school: 'edu' };
/* Meslek değiştirme: işsizlerin bir kısmı her ay boş iş olan gruba geçer (eğitimli işi için okul gerekir) */
function retrain(G, T) {
  for (const g of ['c', 'i', 'e', 'o']) {
    const un = Math.max(0, G.grp[g] - T.jobs[g]), sch = has(G, 'egitim') ? FERMAN.egitim.school : 0.5; let k = Math.ceil(un * (has(G, 'egitim') && T.cov.school >= sch ? FERMAN.egitim.rate : 0.12));
    for (const h of ['i', 'e', 'c', 'o']) {
      if (h === g || k <= 0 || (h === 'o' && T.cov.school < sch)) continue;
      const m = Math.min(k, Math.max(0, T.jobs[h] - G.grp[h])); G.grp[g] -= m; G.grp[h] += m; k -= m;
    }
  }
}
function requests(G, T) {
  const R = G.req, P = T.P;
  if (R) {
    if (T.cov[R.k] >= R.goal) {
      const pay = Math.round((150 + P * 0.3) / 10) * 10;
      G.money += pay; G.itibar = Math.min(100, G.itibar + 4); G.bon = G.bon || {}; G.bon[R.g] = { v: 6, until: G.day + 24 * DAYS_PER_MONTH };
      msg(G, 'req', `${GRP_NAME[R.g]} memnun: istedikleri hizmet geldi. Bağış ${pay}, itibar +4.`); G.reqN = (G.reqN || 0) + 1;
    } else if (G.day >= R.due) {
      G.itibar = Math.max(0, G.itibar - 3); G.bon = G.bon || {}; G.bon[R.g] = { v: -4, until: G.day + 12 * DAYS_PER_MONTH };
      msg(G, 'req', `${GRP_NAME[R.g]} beklediği hizmeti alamadı: ${REQ[R.k][0]}. İtibar düştü.`);
    } else return;
    G.req = null; G.reqAt = G.day + (12 + ((rng(G) * 12) | 0)) * DAYS_PER_MONTH; return;
  }
  if (P < 200 || G.day < (G.reqAt || 0)) return;
  let best = null, bs = 0;
  for (const g of GRP) {
    const n = G.grp[g] || 0; if (n < 20) continue;
    for (const k in REQ) {
      const cv = T.cov[k] || 0; if (cv > 0.88 || (k === 'fun' && P < 450) || (k === 'transit' && P < 500)) continue;
      const s = (1 - cv) * ((GW[g] && GW[g][REQ_W[k] || k]) || 1) * (0.4 + Math.sqrt(n / P)) * (0.6 + rng(G) * 0.8);
      if (s > bs) { bs = s; best = [g, k, cv]; }
    }
  }
  if (!best) return;
  const [g, k, cv] = best, goal = Math.min(0.95, Math.ceil((cv + 0.15) * 20) / 20);
  const wq = quarters(G).map(q => [q.P * (1 - q.cov[k]), q]).sort((a, b) => b[0] - a[0])[0];      // hizmetten en çok kişinin yoksun kaldığı mahalle
  G.req = { g, k, from: cv, goal, q: wq ? wq[1].id : null, due: G.day + 24 * DAYS_PER_MONTH };
  msg(G, 'req', `${GRP_NAME[g]} ${REQ[k][0]} istiyor: iki yıl içinde halkın en az %${Math.round(goal * 100)} kadarı kapsansın.${wq ? ' En büyük eksik ' + wq[1].name + ' mahallesinde.' : ''}`);
}

/* On yılda bir merkezin karnesi: büyüme, memnuniyet, hizmet, hazine ve görevler üzerinden not ve ödenek */
function report(G, T) {
  const d = dateOf(G); if (d.month !== 0 || d.day !== 0 || d.year % 10 !== 0 || d.year - G.startYear < 5) return;
  const K = G.karne = G.karne || [], prev = K.length ? K[K.length - 1].P : 0, cv = T.cov;
  const svc = (cv.water + cv.police + cv.school + cv.clinic + cv.square) / 5;
  const parts = {
    grow: clamp(prev ? (T.P / prev - 0.9) / 0.35 : T.P / 800, 0, 1), hap: clamp((avgHap(G) - 35) / 45, 0, 1), svc: clamp(svc / 0.9, 0, 1),
    money: G.money < 0 ? 0 : clamp(0.4 + (G.last.net + (G.last.exp.renew || 0)) / Math.max(200, T.P * 0.15), 0, 1), proj: G.proj && G.proj.late ? 0 : 1,
  };
  const s = parts.grow * 25 + parts.hap * 25 + parts.svc * 20 + parts.money * 15 + parts.proj * 15;
  const note = s >= 85 ? 'A' : s >= 70 ? 'B' : s >= 55 ? 'C' : s >= 40 ? 'D' : 'E';
  const pay = Math.round((400 + T.P * 0.8) * { A: 3, B: 2, C: 1, D: 0, E: 0 }[note] / 50) * 50, it = { A: 8, B: 4, C: 0, D: -4, E: -8 }[note];
  G.money += pay; G.itibar = clamp(G.itibar + it, 0, 100);
  K.push({ y: d.year, P: T.P, s: Math.round(s), note, pay, parts });
  msg(G, 'karne', `${d.year} karnesi: ${note} (${Math.round(s)} puan).${pay ? ' Merkezden ödenek: ' + pay.toLocaleString('tr-TR') + '.' : ''} Ayrıntısı Görev panelinde.`);
}

/* Bütün yolları bir sınıf yükselt: o sınıfın altındaki her yol karesi için toplam bedel */
function bulkRoad(G, run) {
  const y = lockYear(G); let g = 0; for (let k = 1; k < B.roadGrade.length; k++) if (y >= B.roadGrade[k].year) g = k;
  if (!G.rq) G.rq = new Array(G.N * G.N).fill(0);
  let low = 9; for (let i = 0; i < G.N * G.N; i++) if (G.r[i] === 1 && (!G.own || G.own[i])) low = Math.min(low, G.rq[i] || 0);
  if (low >= g) return null;                         // hepsi dönemin en iyisi
  const to = low + 1, cells = [];
  for (let i = 0; i < G.N * G.N; i++) if (G.r[i] === 1 && (!G.own || G.own[i]) && (G.rq[i] || 0) === low) cells.push(i);
  const q = quote(G, 'roadup', cells), r = { name: B.roadGrade[to].name, cost: q.cost, n: q.ok.length };
  if (run) { if (G.money < q.cost) return { err: 'Hazine yetmiyor.' }; return apply(G, 'roadup', q.ok); }
  return r;
}

/* Tarlaları bir sonraki yönteme geçir. from verilirse o kareye bitişik, aynı yöntemdeki tarlalar; verilmezse şehirde en geride kalanlar.
   Para hepsine yetmezse yettiği kadarı (önce ucuz olanlar) */
function farmUp(G, from, run) {
  const N = G.N, lvl = (i) => Math.min(4, (G.up && G.up[i]) || 1), farm = (i) => G.z[i] === Z_FARM && G.lv[i] > 0 && (!G.own || G.own[i]); let lv = 9, cells = [];
  if (from != null) { if (!farm(from)) return null; lv = lvl(from); const seen = new Set([from]); cells = [from]; for (let k = 0; k < cells.length; k++) for (const j of neigh8(G, cells[k])) if (!seen.has(j) && farm(j) && lvl(j) === lv) { seen.add(j); cells.push(j); } }
  else { for (let i = 0; i < N * N; i++) if (farm(i)) { if (lvl(i) < lv) { lv = lvl(i); cells = []; } if (lvl(i) === lv) cells.push(i); } }
  const nx = B.farmTech[lv + 1]; if (!cells.length || !nx) return null;
  if (lockYear(G) < nx.year) return { name: nx.name, year: nx.year, n: 0, total: cells.length, cost: 0 };
  const wet = (i) => { const x = i % N, y = (i / N) | 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (inMap(G, x + a, y + b) && G.t[idx(G, x + a, y + b)] === T_WATER) return true; return false; };
  const list = cells.map(i => [i, priceOf(G, lv === 1 && wet(i) ? nx.cost / 2 : nx.cost)]).sort((a, b) => a[1] - b[1]), full = list.reduce((a, q) => a + q[1], 0);
  let n = 0, cost = 0; while (n < list.length && cost + list[n][1] <= G.money) cost += list[n++][1];
  if (run && n) { G.money -= cost; G.up = G.up || {}; for (let k = 0; k < n; k++) G.up[list[k][0]] = lv + 1; touch(G); }
  return { name: nx.name, n, total: list.length, cost, full, bonus: nx.bonus, up: nx.up };
}

/* ---------- on yıllık görevler ---------- */
/* Batı kenarından komşu şehirlere giden otoyol (dış yolun birkaç sıra kuzeyi ya da güneyi) */
function addMotorStub(G) {
  if (G.motorEntry) return;
  const N = G.N, e = G.entry.y;
  const okRow = (y) => y > 1 && y < N - 2 && [0, 1, 2, 3, 4, 5].every(k => { const i = idx(G, k, y); return G.t[i] !== T_WATER && !G.r[i] && !G.rl[i] && !isMultiCode(G.sv[i]) && G.sv[i] !== S_GOV && (!G.own || G.own[i]); });
  const y = [e - 3, e - 4, e + 4, e - 5, e + 5, e - 6, e + 6, e - 8, e + 8].find(okRow);
  if (y == null) return;
  for (let k = 0; k <= 5; k++) { const i = idx(G, k, y); clearTile(G, i); G.sv[i] = 0; G.t[i] = T_GRASS; G.h[i] = 0; G.r[i] = 3; }
  G.motorEntry = { x: 0, y }; G.tv = (G.tv || 0) + 1; touch(G);
  msg(G, 'motor', 'Batı kenarında otoyol açıldı. Şehrin yollarını otoyola bağla.');
}

function projects(G, c) {
  if (G.fx.motorway && !G.motorEntry) addMotorStub(G);      // eski kayıtlar
  const y = yearOf(G);
  // Yeni görev: yılı geldiyse ve şehir dış yola bağlıysa
  if (!G.proj && G.projNext < PROJECTS.length && y >= PROJECTS[G.projNext].year && c.outside) {
    const p = PROJECTS[G.projNext];
    G.proj = { i: G.projNext, start: G.day, due: G.day + p.years * 12 * DAYS_PER_MONTH, got: {}, site: 0, late: 0 };
    // Büyük şehirden daha büyük eser istenir: hazine payı ve malzeme nüfusla artar
    const P0 = totals(G).P, fm = clamp(P0 / 6000, 1, 6), fr = clamp(Math.sqrt(P0 / 6000), 1, 2.5);
    G.proj.needs = {}; for (const k in p.needs) { const u = k === 'para' ? 500 : 50; G.proj.needs[k] = Math.round(p.needs[k] * (k === 'para' ? fm : fr) / u) * u || p.needs[k]; }
    for (const k in p.needs) G.proj.got[k] = 0;
    msg(G, 'proj', `Merkezden yeni görev: ${p.name}. ${p.years} yıl içinde ${needsText(G.proj.needs)} topla ve şantiyeye taşı.`);
  }
  const P = G.proj; if (!P) return;
  const p = projOf(G);
  // Teslimat: şantiye yol ağına bağlıysa ambardan her ay taşınır
  if (P.site) {
    const m = G.multi.find(q => q.k === S_SITE);
    const linked = m && multiTiles(G, m).some(j => c.served[j]);
    P.linked = linked ? 1 : 0;
    for (const k in p.needs) P.got[k] = P.got[k] || 0;      // eski kayıtlarda yeni kalemler
    if (linked) for (const k in p.needs) {
      if (k === 'para') { const a = Math.min(Math.max(0, G.money), p.needs[k] - P.got[k], B.deliverMoney); if (a > 0) { G.money -= a; P.got[k] += a; } continue; }
      const a = Math.min(G.res[k], p.needs[k] - P.got[k], B.deliverPerMonth * (c.railOut ? 2 : 1));
      if (a > 0) { G.res[k] -= a; P.got[k] += a; }
    }
    if (Object.keys(p.needs).every(k => P.got[k] >= p.needs[k] - 0.01)) return finishProject(G, m);
  }
  if (G.day > P.due && !P.late) {
    P.late = 1; G.itibar = Math.max(0, G.itibar - 15);
    msg(G, 'late', `${p.name} için verilen süre doldu. İtibar düştü; görevi yine de bitirebilirsin.`);
  }
}
function finishProject(G, m) {
  const P = G.proj, p = PROJECTS[P.i];
  if (m) { m.k = S_LANDMARK; for (const j of multiTiles(G, m)) G.sv[j] = S_LANDMARK; }
  const early = G.day < P.start + (P.due - P.start) / 2;
  G.itibar = clamp(G.itibar + (P.late ? 5 : 15) + (early ? 5 : 0), 0, 100);
  const half = P.late ? 0.5 : 1;
  G.fx[p.id] = 1;
  if (p.id === 'rail') { G.reg += 60 * half; addRailStub(G); }
  if (p.id === 'motorway') addMotorStub(G);
  if (p.id === 'quay') G.reg += 30 * half;
  G.done.push({ id: p.id, year: yearOf(G), late: P.late });
  G.proj = null; G.projNext++;
  touch(G);
  msg(G, 'projDone', `${p.name} tamamlandı! ${p.reward}`);
  if (p.id === 'rail') msg(G, 'rail', 'Ulaşım menüsünde Ray açıldı. İstasyondan batıdaki ana hatta ray döşe; trenler gelip gitmeye başlar, ocak ve madenler malını daha pahalıya satar.');
}

/* Batı kenarından gelen ana demiryolu hattı (dış yolun iki sıra güneyi) */
function addRailStub(G) {
  if (G.railEntry) return;
  const N = G.N; let y = G.entry.y + 2;
  for (const dy of [0, 1, -4, 2, 3]) { const yy = G.entry.y + 2 + dy; if (inMap(G, 0, yy) && [0, 1, 2, 3, 4].every(k => G.t[idx(G, k, yy)] !== T_WATER && !G.r[idx(G, k, yy)])) { y = yy; break; } }
  for (let k = 0; k <= 4; k++) { const i = idx(G, k, y); clearTile(G, i); if (G.sv[i] && !isMultiCode(G.sv[i]) && G.sv[i] !== S_GOV) G.sv[i] = 0; G.t[i] = T_GRASS; G.h[i] = 0; G.rl[i] = 2; }
  G.railEntry = { x: 0, y }; G.tv++;
  touch(G);
}

/* ---------- orman yenilenmesi ---------- */
function regrow(G) {
  const N = G.N; let n = 0, have = 0;
  for (let i = 0; i < N * N; i++) if (G.t[i] === T_FOREST) have++;
  if (have >= (G.forest0 || 0)) return;                 // orman ilk hâlinden fazla büyümez
  for (let i = 0; i < N * N; i++) {
    if (G.t[i] !== T_GRASS || G.r[i] || G.rl[i] || G.sv[i] || G.z[i]) continue;
    let f = 0; for (const j of neigh4(G, i)) if (G.t[j] === T_FOREST) f++;
    if (f >= 2 && rng(G) < B.regrow * (f - 1)) { G.t[i] = T_FOREST; n++; }
  }
  if (n) { G.tv++; touch(G); }
}

/* ---------- afetler ve önlemler ----------
   Yangın: itfaiye kapsamı dışındaki mahallelerde yayılır.  Sel: ilkbaharda nehir kenarında, setler korur.
   Salgın: su ve hekimhane eksik kalabalık şehirlerde. Su kemeri riski yarıya indirir. */
const fireP = (G, P) => fv(G, 'imar', 'fire') * (0.02 + 0.06 * ramp(P, 100, 4000));      // ayda bir yangın çıkma olasılığı; itfaiye kapsamındaysa söndürülür
function riskOf(G, T, c) {
  const P = T.P, near = floodTiles(G, c);
  G.risk = {
    fire: P < 60 ? 0 : clamp(Math.round((1 - Math.pow(1 - fireP(G, P) * (1 - T.cov.fire), 12)) * 100), 0, 100),      // bir yıl içinde yayılan yangın çıkma olasılığı
    flood: Math.min(100, near.exposed * 3),
    plague: P < 120 ? 0 : clamp(Math.round(((1 - T.cov.water) * 0.03 + (1 - T.cov.clinic) * 0.025 * ramp(P, 200, 800)) * (G.fx.aqueduct ? 0.5 : 1) * (G.fx.sewer ? 0.3 : 1) * (1 + (1 - T.waste) * ramp(T.yr, 1900, 1912)) * 1200), 0, 100),
  };
}
function floodTiles(G, c) {
  const N = G.N, list = []; let exposed = 0;
  for (let i = 0; i < N * N; i++) {
    if (!(G.z[i] && G.lv[i] > 0)) continue;
    let w = false; around(G, i, 2, j => { if (G.t[j] === T_WATER) w = true; });
    if (w) { list.push(i); if (!c.flood[i]) exposed++; }
  }
  return { list, exposed };
}
function disasters(G, T, c, force) {
  const P = T.P, m = dateOf(G).month;
  const roll = (p) => force || rng(G) < p;
  const hit = (k, h, months) => { G.ev = { k, hit: h, until: G.day + months * DAYS_PER_MONTH }; };
  if ((force === 'fire' || !force) && P >= 60 && roll(fireP(G, P))) {
    const built = []; for (let i = 0; i < G.N * G.N; i++) if ((G.z[i] === Z_RES || G.z[i] === Z_COM) && G.lv[i] > 0) built.push(i);
    if (built.length) {
      const s = built[(rng(G) * built.length) | 0];
      if (c.fire[s]) { G.lv[s] = Math.max(1, G.lv[s] - 1); G.pg[s] = 1; if (G.z[s] === Z_RES && G.pop[s] > B.resCap[G.lv[s]]) evict(G, G.pop[s] - B.resCap[G.lv[s]], s); msg(G, 'fire', 'Bir evde yangın çıktı; itfaiye yayılmadan söndürdü.'); }
      else {
        const burn = [s], seen = new Set([s]), max = 3 + ((rng(G) * 5) | 0);
        for (let k = 0; k < burn.length && burn.length < max; k++) for (const j of neigh8(G, burn[k])) if (!seen.has(j) && G.z[j] && G.lv[j] > 0 && G.z[j] !== Z_FARM && burn.length < max) { seen.add(j); burn.push(j); }
        for (const i of burn) { const z = G.z[i]; clearTile(G, i); G.z[i] = z; G.mark[i] = { k: 'burn', until: G.day + 90 }; }
        hit('fire', 6, 6);
        msg(G, 'fire', `Büyük yangın! ${burn.length} bina yandı. İtfaiye kur: kapsadığı yerde yangın yayılmaz.`);
      }
      touch(G);
    }
  }
  if ((force === 'flood' || (!force && (G.map === 'sea' ? m >= 8 && m <= 10 : m >= 2 && m <= 4))) && roll(0.07)) {
    const { list } = floodTiles(G, c);
    let n = 0;
    for (const i of list) {
      if (c.flood[i]) continue;
      n++; G.mark[i] = { k: 'wet', until: G.day + 45 };
      if (G.z[i] === Z_RES && G.lv[i] > 1) { G.lv[i]--; if (G.pop[i] > B.resCap[G.lv[i]]) evict(G, G.pop[i] - B.resCap[G.lv[i]], i); }
      else if (G.z[i] === Z_COM && G.lv[i] > 1) G.lv[i]--;
    }
    if (n) { G.food.net -= n * 3; hit('flood', 4, 4); msg(G, 'flood', `${{ lake: 'Göl taştı', sea: 'Fırtına kıyıyı vurdu', flat: 'Dere taştı', mount: 'Dere taştı' }[G.map] || 'Nehir taştı'}: ${n} kare sular altında kaldı. Kıyıya Set çek (Ulaşım menüsü).`); touch(G); }
  }
  const pp = ((1 - T.cov.water) * 0.03 + (1 - T.cov.clinic) * 0.025 * ramp(P, 200, 800)) * (G.fx.aqueduct ? 0.5 : 1) * (G.fx.sewer ? 0.3 : 1) * (1 + (1 - T.waste) * ramp(T.yr, 1900, 1912));
  if ((force === 'plague' || !force) && P >= 120 && roll(pp)) {
    const k = Math.round(P * (0.03 + 0.05 * (1 - T.cov.clinic)));
    for (let n = 0; n < k; n++) {
      const homes = []; for (let i = 0; i < G.N * G.N; i++) if (G.pop[i] > 0) homes.push(i);
      if (!homes.length) break;
      evict(G, 1, homes[(rng(G) * homes.length) | 0]);
    }
    hit('plague', 8, 6);
    msg(G, 'plague', `Salgın! ${k} kişi hayatını kaybetti ya da kenti terk etti. Temiz su ve hekimhane salgını önler.`);
  }
}
function needsText(needs) { return Object.keys(needs).map(k => needs[k] + ' ' + RES_NAME[k].toLocaleLowerCase('tr')).join(', '); }

/* ---------- tarih ---------- */
function dateOf(G) { const m = Math.floor(G.day / DAYS_PER_MONTH); return { year: G.startYear + Math.floor(m / 12), month: m % 12, day: G.day % DAYS_PER_MONTH }; }
function dateText(G) { const d = dateOf(G); return MONTHS[d.month] + ' ' + d.year; }

/* ---------- kayıt ---------- */
function serialize(G) { return JSON.stringify(Object.assign({}, G, { msgs: [] })); }
function deserialize(s) {
  const G = JSON.parse(s);
  if (!G || !Array.isArray(G.t) || !(G.v >= 1 && G.v <= VERSION)) return null;
  upgradeSave(G);
  for (const k of RES) if (G.res[k] == null) G.res[k] = 0;
  if (G.eco0 == null) G.eco0 = G.day - Math.min(G.day, B.ease.from * 360);      // eski şehirler de yeni dengeye 15 yılda, yavaşça geçer
  G.pl = G.pl || 1; G.ferman = G.ferman || {}; if (!G.yb) guessAges(G);
  if (G.grp.e != null) reconcile(G);
  G.msgs = [];
  return G;
}

const API = { centerCut, quarterMap, quarterOf, quarterName, quarters, living, census, homeHap, wearOf, wOut, wRad, wUp, lifeOf, wornList, renew, renewCost, FERMAN, ferman, fermanCost, fermanSlots, fermanWord, has, priceOf, priceMul, tight, cheat, CHEATS, freeBuild, lockYear, farmUp, farmYield, farmTechOf, projOf, REQ, bulkRoad, invest, upgradeAmbar, ambarNext, employ, staffOf, stockCap, buyMul, S_DEPO, S_MARANGOZ, S_DOKUM, traffic, S_FAYTON, S_ATOLYE, S_HAN, S_SANAYI, S_AVM, S_LOJ, S_TIYATRO, S_SAHA, S_SINEMA, S_TAPINAK, S_KIZKULE, S_SARAY, S_GOZCU, loanLimit, loanPay, loanRate, takeLoan, payLoan, ensureRock, S_METRO, S_RECYCLE, S_NUCLEAR, S_TECH, S_SOLAR, S_WIND, S_VFARM, S_FUSION, RADM, landPrice, areaAt, enlarge, S_BUS, S_CEMENT, S_LYCEUM, S_HOSPITAL, S_GAS, GRP, GRP_NAME, UP, upInfo, upgrade, lvOf, S_RANCH, S_POWER, S_HYDRO, S_FACTORY, S_TRAM, S_DUMP, genMap, VERSION, B, SVD, PROJECTS, hippoIncome, LANDMARK, autoRoads, S_PSTATION, S_FSTATION, S_PORT, S_PIER, S_SMALLSQ, S_BIGSQ, S_HIPPO, S_FIRE, S_LEVEE, S_MILL, S_BARRACKS, isMultiCode, multiTiles, disasters, riskOf, RES, RES_NAME, MONTHS, DAYS_PER_MONTH, T_GRASS, T_WATER, T_FOREST, T_ROCK, Z_RES, Z_FARM, Z_COM,
  S_FOUNTAIN, S_POLICE, S_SCHOOL, S_CLINIC, S_LUMBER, S_QUARRY, S_COAL, S_IRON, S_GOV, S_SQUARE, S_SITE, S_LANDMARK, D_COAL, D_IRON, CODE2KEY, TOOLS,
  newGame, step, quote, apply, totals, cache, touch, avgHap, dateOf, dateText, yearOf, serialize, deserialize, upgradeSave, govTiles, multiAt, neigh4, idx, hash2, fbm,
  resourceFactor, needsText };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else self.Vali = API;
