/* Sipariş Hazırlama – uygulama kodu (web + Android ortak) */
(function () {
  'use strict';

  // Kendi kayıtlarımız
  const KEY_DURUM = 'siparis.durum.v1';      // açık sipariş sekmeleri
  const KEY_ESKI_AKTARILAN = 'siparis.aktarilan.v1'; // eski sürümlerin Excel aktarımı (artık kullanılmaz, silinir)
  // Diğer programların kayıtları (web'de aynı adreste: deenizacar.github.io)
  const KEY_MARKA = 'mk_marka';              // Markalar:    [{ id, ad, pasif }]
  const KEY_PERSONEL = 'ps_personel';        // Personel:    [{ id, ad, gorevId, pasif }]
  const KEY_GOREV = 'ps_gorev';              // Personel:    [{ id, ad }]
  const KEY_ARAC = 'ar_arac';                // Araçlar:     [{ id, plaka, sevkiyat }]
  const KEY_URUN = 'urunler:katalog';        // Ürünler:     { kategoriler: [{ id, ad, urunler: [{ id, ad }] }] }
  const KARISIK = '__karisik__';
  const NATIVE = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' &&
    window.Capacitor.isNativePlatform());

  // ===================================================================
  // Yardımcılar
  // ===================================================================
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = s => (s == null ? '' : String(s)).replace(/[&<>"']/g, c => ESC[c]);
  const bosluk = s => (s == null ? '' : String(s)).replace(/\s+/g, ' ').trim();
  const collator = new Intl.Collator('tr', { numeric: true, sensitivity: 'base' });
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const dokunmatik = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const pad = n => (n < 10 ? '0' : '') + n;

  const FOLD = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
  const FOLD_RE = /[çğıöşüâîû]/g;
  function fold(s) {
    s = s == null ? '' : String(s);
    let l = s.toLocaleLowerCase('tr');
    if (l.length !== s.length) {
      l = '';
      for (let i = 0; i < s.length; i++) {
        const c = s[i].toLocaleLowerCase('tr');
        l += c.length === 1 ? c : c[0];
      }
    }
    return l.replace(FOLD_RE, c => FOLD[c]);
  }

  function oku(k) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function yaz(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('Kayıt yapılamadı!'); return false; }
  }

  const IKON = {
    yukari: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 15l8-8 8 8" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    asagi: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9l8 8 8-8" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    carpi: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>',
    genislet: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 9l5-5 5 5M7 15l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    daralt: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 4l5 5 5-5M7 20l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    kucukX: '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="#000" stroke-width="3.2" stroke-linecap="round"/></svg>'
  };

  // Çift dokunma / çift tıklama (aynı satıra 450 ms içinde ikinci dokunuş)
  let sonDokunma = { anahtar: null, zaman: 0 };
  function ciftDokunma(anahtar) {
    const simdi = Date.now();
    const cift = sonDokunma.anahtar === anahtar && simdi - sonDokunma.zaman < 450;
    sonDokunma = cift ? { anahtar: null, zaman: 0 } : { anahtar, zaman: simdi };
    return cift;
  }

  // ===================================================================
  // Kaynak veriler: Markalar, Ürünler, Personel ve Araçlar programları
  // ===================================================================
  // Cari seçimi bu programda yapılmaz: Cari Arama programının kendisi açılır (js/cari-sec.js).
  // Şoför ve Plaka, Teslim Formu programındaki gibi:
  //   Şoför = Personel'de aktif ve görevi Şoför olanlar, Plaka = Araçlar'da Sevkiyat Aracı işaretli olanlar.
  let kaynak = { markalar: [], kategoriler: [], soforler: [], plakalar: [], disari: { marka: false, urun: false, personel: false, arac: false } };

  // Android: veriler o uygulamaların paylaşım sağlayıcılarından okunur.
  // Web'de aynı adresteki (deenizacar.github.io) localStorage kayıtları doğrudan okunur.
  const UYGULAMA = {
    marka: { yetki: 'com.deenizacar.markalar.paylasim', ad: 'Markalar' },
    urun: { yetki: 'com.babamaku.urunler.paylasim', ad: 'Ürünler' },
    personel: { yetki: 'com.deenizacar.personel.puantaj', ad: 'Personel' },
    arac: { yetki: 'com.deenizacar.araclar.paylasim', ad: 'Araçlar' }
  };
  const paylasilan = { marka: null, urun: null, personel: null, arac: null };
  const paylasimDurum = { marka: '', urun: '', personel: '', arac: '' };
  async function paylasimOku() {
    const K = NATIVE && window.Capacitor.Plugins && window.Capacitor.Plugins.Kaynak;
    if (!K) return;
    await Promise.all(Object.keys(UYGULAMA).map(async t => {
      try {
        const r = await K.oku({ yetki: UYGULAMA[t].yetki });
        paylasimDurum[t] = r.durum;
        paylasilan[t] = r.veri ? JSON.parse(r.veri) : null;
      } catch (e) {
        paylasimDurum[t] = 'yok';
        paylasilan[t] = null;
      }
    }));
  }
  function yenile() {
    return paylasimOku().then(() => {
      kaynakYukle();
      siparisCiz();
    });
  }
  // Veri bulunamayınca gösterilecek açıklama
  function kaynakNotu(t) {
    const ad = UYGULAMA[t].ad;
    if (!NATIVE) return ad + ' programında kayıt yok (aynı tarayıcıda kullanılmalı).';
    if (paylasimDurum[t] === 'yok') return ad + ' uygulaması bu telefonda kurulu değil ya da güncel değil. Güncel sürümü kurun.';
    if (paylasimDurum[t] === 'izin') return ad + ' uygulaması verilerini paylaşmadı.';
    return ad + ' uygulamasında kayıt yok. Varsa ' + ad + ' uygulamasını bir kez açıp kapatın.';
  }

  function kaynakYukle() {
    const m = NATIVE ? paylasilan.marka : oku(KEY_MARKA);
    const u = NATIVE ? paylasilan.urun : oku(KEY_URUN);
    const markaVar = Array.isArray(m);
    const urunVar = !!(u && Array.isArray(u.kategoriler));

    // Personel: Android'de görev adı kayıtta (gorev), web'de ps_gorev'den bulunur
    const pl = NATIVE ? paylasilan.personel : oku(KEY_PERSONEL);
    const gorevAd = {};
    if (!NATIVE) (oku(KEY_GOREV) || []).forEach(g => { if (g && g.id != null) gorevAd[g.id] = g.ad; });
    const personelVar = Array.isArray(pl);
    const soforler = (personelVar ? pl : []).filter(p => p && bosluk(p.ad) && !p.pasif &&
      fold(p.gorev != null ? p.gorev : gorevAd[p.gorevId]).includes('sofor'))
      .map(p => ({ id: String(p.id), ad: bosluk(p.ad) }))
      .sort((a, b) => collator.compare(a.ad, b.ad));
    const al = NATIVE ? paylasilan.arac : oku(KEY_ARAC);
    const aracVar = Array.isArray(al);
    const plakalar = (aracVar ? al : []).filter(a => a && a.sevkiyat && bosluk(a.plaka))
      .map(a => ({ id: bosluk(a.plaka), ad: bosluk(a.plaka) }));

    const markalar = (markaVar ? m : [])
      .filter(x => x && x.ad && !x.pasif).map(x => ({ id: String(x.id), ad: bosluk(x.ad) }));

    const kategoriler = (urunVar ? u.kategoriler : []).filter(k => k && k.ad).map(k => ({
      id: String(k.id), ad: bosluk(k.ad),
      urunler: (Array.isArray(k.urunler) ? k.urunler : []).filter(x => x && x.ad).map(x => ({ id: String(x.id), ad: bosluk(x.ad) }))
    }));

    kaynak = { markalar, kategoriler, soforler, plakalar, disari: { marka: markaVar, urun: urunVar, personel: personelVar, arac: aracVar } };
  }

  // ===================================================================
  // Sipariş sekmeleri
  // ===================================================================
  // sekme: { id, tarih: 'YYYY-MM-DD', cari: {id, kod, isim, yer}, soforId, sofor, plaka, markaId, katId, urunSecili: {katId: urunId},
  //          sepet: [{ id, urunId, katId, ad, katAd, markaId?, markaAd?, adet }], sepetSecili }
  // Ekranda yalnızca üstte seçili tarihte hazırlanan siparişler gösterilir.
  // Marka: sekmeye geçildiğinde / yeni sekmede hep KARIŞIK seçili gelir.
  const tarihStr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const bugun = () => tarihStr(new Date());
  const TARIH_RE = /^\d{4}-\d{2}-\d{2}$/;
  let seciliTarih = bugun(); // program her açılışta bugünle başlar
  // Aktif sekme dışındakiler normalde yerlerinde 3 boyutlu çizgi olarak durur;
  // "sekmeleri genişlet" ile hepsi tam boyuta gelir, bir sekme seçilince yine çizgiye döner.
  let sekmelerGenis = false;

  function durumYukle() {
    const d = oku(KEY_DURUM);
    if (d && Array.isArray(d.sekmeler)) {
      d.sekmeler.forEach(s => {
        if (!Array.isArray(s.sepet)) s.sepet = [];
        if (!s.urunSecili || typeof s.urunSecili !== 'object') s.urunSecili = {};
        if (!TARIH_RE.test(s.tarih || '')) s.tarih = bugun(); // eski sürümün siparişleri bugüne
      });
      return d;
    }
    return { sekmeler: [], aktifId: null };
  }
  let durum = durumYukle();
  const kaydet = () => yaz(KEY_DURUM, durum);
  const gunSekmeleri = () => durum.sekmeler.filter(s => s.tarih === seciliTarih);
  const aktif = () => gunSekmeleri().find(s => s.id === durum.aktifId) || null;
  // Aktif sekme seçili tarihte değilse o tarihin ilk siparişine konumlanılır
  function aktifDuzelt() {
    if (aktif()) return;
    const ilk = gunSekmeleri()[0];
    durum.aktifId = ilk ? ilk.id : null;
    if (ilk) ilk.markaId = KARISIK;
  }

  // Sipariş Ekle: önce Cari Arama açılır. Cari seçilirse en sona yeni sekme açılıp ona geçilir;
  // seçmeden dönülürse sekme açılmaz, en baştaki sekmeye konumlanılır.
  async function siparisEkle() {
    if (cariSecimSuruyor) return;
    cariSecimSuruyor = true;
    let c = null;
    try {
      c = await window.CariArama.sec({ seciliId: null });
    } catch (e) {
      bilgi('Cari Arama Açılamadı', '<p>' + esc(e && e.message ? e.message : 'Cari Arama açılamadı.') + '</p>');
      return;
    } finally {
      cariSecimSuruyor = false;
    }
    if (!c) {
      const ilk = gunSekmeleri()[0];
      if (ilk) sekmeyeGec(ilk.id); else hepsiniCiz();
      return;
    }
    const s = { id: uid(), tarih: seciliTarih, cari: { id: c.id, kod: c.kod, isim: c.isim, yer: cariYer(c) },
      soforId: '', sofor: '', plaka: '', markaId: KARISIK, katId: null, urunSecili: {}, sepet: [], sepetSecili: null };
    durum.sekmeler.push(s); // her zaman en sona
    durum.aktifId = s.id;
    sekmelerGenis = false;
    kaydet();
    hepsiniCiz();
    const el = $('#sekmeler .sekme.aktif');
    if (el) el.scrollIntoView({ block: 'nearest' });
  }

  // Sekmeye geçiş: marka her geçişte KARIŞIK olur
  function sekmeyeGec(id) {
    const s = durum.sekmeler.find(x => x.id === id);
    if (!s) return;
    durum.aktifId = id;
    s.markaId = KARISIK;
    sekmelerGenis = false;
    kaydet();
    hepsiniCiz();
    const el = $('#sekmeler .sekme.aktif');
    if (el) el.scrollIntoView({ block: 'nearest' });
  }

  // Sekmedeki × : onay alınarak silinir (cari seçilmemiş ve sepet boşsa sormadan)
  async function sekmeSil(id) {
    const s = durum.sekmeler.find(x => x.id === id);
    if (!s) return;
    if (s.cari || s.sepet.length) {
      const ok = await onayla('Siparişi Sil',
        '<p>' + (s.cari ? '<b>' + esc(s.cari.isim) + '</b> carisinin siparişi' : 'Bu sipariş') + ' silinecek.</p>' +
        (s.sepet.length ? '<p>Sepette <b>' + s.sepet.length + '</b> kalem var.</p>' : '') + '<p>Emin misiniz?</p>', 'Sil', 'Vazgeç');
      if (!ok) return;
    }
    const gun = gunSekmeleri();
    const j = gun.indexOf(s);
    const i = durum.sekmeler.indexOf(s);
    if (i < 0) return;
    durum.sekmeler.splice(i, 1);
    if (durum.aktifId === s.id) {
      const komsu = gun[j + 1] || gun[j - 1]; // sağdaki, yoksa soldaki sekmeye geçilir
      durum.aktifId = komsu ? komsu.id : null;
      if (komsu) komsu.markaId = KARISIK;
    }
    kaydet();
    hepsiniCiz();
    toast('Sipariş silindi.');
  }

  // Aktif sekmeyi aynı tarihteki üst / alt komşusuyla yer değiştirir
  function sekmeTasi(yon) {
    const gun = gunSekmeleri();
    const i = gun.findIndex(s => s.id === durum.aktifId);
    const j = i + yon;
    if (i < 0 || j < 0 || j >= gun.length) return;
    const l = durum.sekmeler, a = l.indexOf(gun[i]), b = l.indexOf(gun[j]);
    [l[a], l[b]] = [l[b], l[a]];
    kaydet();
    sekmeleriCiz();
  }

  function sekmeleriCiz() {
    const gun = gunSekmeleri();
    const n = gun.length;
    $('#sekmeler').hidden = !n;
    $('#sekmeler').classList.toggle('genis', sekmelerGenis);
    const gb = $('#sekmeGenislet');
    gb.disabled = n < 2;
    gb.innerHTML = sekmelerGenis ? IKON.daralt : IKON.genislet;
    gb.title = sekmelerGenis ? 'Sekmeleri daralt' : 'Sekmeleri genişlet';
    gb.setAttribute('aria-label', gb.title);
    gb.setAttribute('aria-pressed', String(sekmelerGenis));
    $('#sekmeler').innerHTML = gun.map((s, i) => {
      const on = s.id === durum.aktifId;
      const ad = s.cari ? s.cari.isim : 'Cari seçilmedi';
      const yer = s.cari ? s.cari.yer : '';
      return '<div class="sekme' + (on ? ' aktif' : '') + '" role="tab" aria-selected="' + on + '" data-id="' + esc(s.id) + '" title="' + esc(ad + (yer ? ' - ' + yer : '')) + '">' +
        '<span class="etiket"><span class="s-ad">' + esc(ad) + '</span><span class="s-yer">' + (yer ? esc(yer) : '&nbsp;') + '</span></span>' +
        (on ? '<button type="button" class="tasi" data-tasi="-1" title="Yukarı taşı" aria-label="Yukarı taşı"' + (i === 0 ? ' disabled' : '') + '>' + IKON.yukari + '</button>' +
          '<button type="button" class="tasi" data-tasi="1" title="Aşağı taşı" aria-label="Aşağı taşı"' + (i === n - 1 ? ' disabled' : '') + '>' + IKON.asagi + '</button>' : '') +
        '<button type="button" class="sekme-sil" data-sekme-sil title="Siparişi sil" aria-label="Siparişi sil">' + IKON.kucukX + '</button>' +
        '</div>';
    }).join('');
  }

  // ---------- Tarih ----------
  const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const tarihNesne = t => { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d); };
  function tarihYaz() {
    const d = tarihNesne(seciliTarih);
    $('#tarih').textContent = pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear();
    $('#gunAd').textContent = GUNLER[d.getDay()];
    $('#tarihSec').value = seciliTarih;
  }
  function tarihSec(t) {
    if (!TARIH_RE.test(t || '') || t === seciliTarih) { tarihYaz(); return; }
    seciliTarih = t;
    sekmelerGenis = false;
    tarihYaz();
    aktifDuzelt();
    kaydet();
    hepsiniCiz();
  }
  function gunKaydir(n) {
    const d = tarihNesne(seciliTarih);
    d.setDate(d.getDate() + n);
    tarihSec(tarihStr(d));
  }
  function takvimAc() {
    const inp = $('#tarihSec');
    try { inp.showPicker(); } catch (e) { inp.focus(); inp.click(); }
  }

  // ===================================================================
  // Sipariş ekranı
  // ===================================================================
  function cariYer(c) {
    return [c.semt, c.ilce, c.il].filter(Boolean).join(' / ');
  }

  function markaCiz(s) {
    const satirlar = [{ id: KARISIK, ad: 'KARIŞIK' }].concat(kaynak.markalar.map(m => ({ id: m.id, ad: m.ad })));
    if (!satirlar.some(m => m.id === s.markaId)) s.markaId = KARISIK;
    $('#markaBody').innerHTML = satirlar.map(m => {
      const on = s.markaId === m.id;
      return '<tr data-id="' + esc(m.id) + '" class="' + (on ? 'sel' : '') + (m.id === KARISIK ? ' karisik' : '') + '">' +
        '<td class="radio"><input type="radio" name="marka" tabindex="-1" aria-label="' + esc(m.ad) + '"' + (on ? ' checked' : '') + '></td>' +
        '<td class="m-ad" title="' + esc(m.ad) + '">' + esc(m.ad) + '</td></tr>';
    }).join('');
  }

  // Altında ürün tanımlı olmayan ürün sekmeleri gösterilmez
  const urunluKategoriler = () => kaynak.kategoriler.filter(k => k.urunler.length);
  function aktifKategori(s) {
    const l = urunluKategoriler();
    return l.find(k => k.id === s.katId) || l[0] || null;
  }

  function urunCiz(s) {
    const kat = aktifKategori(s);
    const kats = urunluKategoriler();
    $('#katSekmeler').innerHTML = kats.map(k =>
      '<button type="button" class="kat-sekme' + (kat && k.id === kat.id ? ' aktif' : '') + '" role="tab" data-kat="' + esc(k.id) + '">' + esc(k.ad) + '</button>').join('');
    $('#katSekmeler').hidden = !kats.length;
    const bos = $('#urunBos');
    if (!kat || !kat.urunler.length) {
      $('#urunBody').innerHTML = '';
      bos.hidden = false;
      bos.innerHTML = 'Ürün bulunamadı.<br><small>' + esc(kaynakNotu('urun')) + '</small>';
      return;
    }
    bos.hidden = true;
    let secili = s.urunSecili[kat.id];
    if (!kat.urunler.some(u => u.id === secili)) secili = kat.urunler[0].id; // ilk satır seçili gelir
    s.urunSecili[kat.id] = secili;
    $('#urunBody').innerHTML = kat.urunler.map(u =>
      '<tr data-id="' + esc(u.id) + '"' + (u.id === secili ? ' class="sel"' : '') + '><td>' + esc(u.ad) + '</td></tr>').join('');
  }

  // Sepetteki ad: KARIŞIK dışında bir marka seçiliyken atıldıysa "Ürün - Marka"
  const sepetAd = x => x.markaAd ? x.ad + ' - ' + x.markaAd : x.ad;

  function sepetCiz(s, parlatId) {
    const body = $('#sepetBody');
    $('#sepetBos').hidden = s.sepet.length > 0;
    // Sepette satır varsa her zaman biri seçili olur
    if (!s.sepet.some(x => x.id === s.sepetSecili)) s.sepetSecili = s.sepet.length ? s.sepet[0].id : null;
    body.innerHTML = s.sepet.map(x =>
      '<tr data-id="' + esc(x.id) + '" class="' + (x.id === s.sepetSecili ? 'sel' : '') + (x.id === parlatId ? ' flash' : '') + '">' +
      '<td><div class="u-ad">' + esc(sepetAd(x)) + '</div>' + (x.katAd ? '<div class="u-kat">' + esc(x.katAd) + '</div>' : '') + '</td>' +
      '<td class="num adet-td"><div class="adet-hucre"><span class="adet-deger" data-adet><span class="adet-sayi">' + x.adet + '</span> <b class="adet-yazi">adet</b></span>' +
      '<span class="arti-eksi"><button type="button" data-adim="1" title="Artır" aria-label="Artır">+</button>' +
      '<button type="button" data-adim="-1" title="Azalt" aria-label="Azalt"' + (x.adet <= 1 ? ' disabled' : '') + '>&minus;</button></span></div></td>' +
      '<td class="act"><button type="button" class="icon-btn del" data-sil title="Satırı sil" aria-label="Satırı sil">' + IKON.carpi + '</button></td></tr>').join('');
    sepetBilgiYaz(s);
    if (parlatId) {
      const tr = body.querySelector('tr[data-id="' + CSS.escape(parlatId) + '"]');
      if (tr) tr.scrollIntoView({ block: 'nearest' });
    }
  }

  function sepetBilgiYaz(s) {
    const toplam = s.sepet.reduce((t, x) => t + x.adet, 0);
    $('#sepetBilgi').textContent = s.sepet.length ? s.sepet.length + ' kalem · ' + toplam + ' adet' : '';
  }

  function siparisCiz() {
    const s = aktif();
    $('#bosEkran').hidden = !!s;
    $('#siparis').hidden = !s;
    if (!s) return;
    soforPlakaCiz(s);
    markaCiz(s);
    urunCiz(s);
    sepetCiz(s);
  }

  // ---------- Şoför / Plaka seçim kutuları (Teslim Formu ile aynı) ----------
  // Seçili değer listede yoksa (ör. pasif yapılmış) kayıtlı adıyla listeye eklenir.
  function secenekler(sel, liste, deger, ekAd, bosNot) {
    let h = '<option value="">' + esc(liste.length ? 'Seçiniz' : bosNot) + '</option>';
    let var_ = false;
    liste.forEach(x => {
      if (x.id === deger) var_ = true;
      h += '<option value="' + esc(x.id) + '">' + esc(x.ad) + '</option>';
    });
    if (deger && !var_ && ekAd) h += '<option value="' + esc(deger) + '">' + esc(ekAd) + '</option>';
    sel.innerHTML = h;
    sel.value = deger && (var_ || ekAd) ? deger : '';
  }
  function soforPlakaCiz(s) {
    // Eski sürümde elle yazılmış şoför adı listedeki biriyle aynıysa ona bağlanır
    if (!s.soforId && s.sofor) {
      const f = fold(s.sofor);
      const p = kaynak.soforler.find(x => fold(x.ad) === f);
      s.soforId = p ? p.id : 'eski:' + s.sofor;
    }
    secenekler($('#sofor'), kaynak.soforler, s.soforId || '', s.sofor,
      kaynak.disari.personel ? 'Personel\'de aktif şoför yok' : 'Personel programı okunamadı');
    secenekler($('#plaka'), kaynak.plakalar, s.plaka || '', s.plaka,
      kaynak.disari.arac ? 'Araçlar\'da sevkiyat aracı yok' : 'Araçlar programı okunamadı');
  }
  const secAd = sel => { const o = sel.options[sel.selectedIndex]; return o && o.value ? o.textContent : ''; };

  function hepsiniCiz() { sekmeleriCiz(); siparisCiz(); }

  // ---------- Sepet ----------
  function sepeteAt(s, kat, urun) {
    const marka = s.markaId && s.markaId !== KARISIK ? kaynak.markalar.find(m => m.id === s.markaId) : null;
    const markaId = marka ? marka.id : null;
    // Aynı ürün aynı markayla sepette varsa tekrar eklenmez (farklı markayla eklenebilir)
    const var_ = s.sepet.find(x => x.urunId === urun.id && (x.markaId || null) === markaId);
    if (var_) {
      s.sepetSecili = var_.id;
      sepetCiz(s, var_.id);
      kaydet();
      bilgi('Uyarı', '<p><b>' + esc(sepetAd(var_)) + '</b> sepette zaten var.</p><p>Adedi değiştirmek için sepetteki adede çift dokunun.</p>');
      return;
    }
    const yeniAd = marka ? urun.ad + ' - ' + marka.ad : urun.ad;
    adetSor(yeniAd, kat.ad, '', adet => {
      const ilk = urunluKategoriler()[0];
      const x = { id: uid(), urunId: urun.id, katId: kat.id, ad: urun.ad, katAd: ilk && ilk.id === kat.id ? '' : kat.ad, adet };
      if (marka) { x.markaId = marka.id; x.markaAd = marka.ad; }
      s.sepet.push(x);
      s.sepetSecili = x.id;
      kaydet();
      sepetCiz(s, x.id);
    });
  }

  // ---------- Adet penceresi ----------
  let adetSonuc = null;
  // İptal / Esc / geri tuşu: onay sorulmadan kapanır
  function adetIptalEt() {
    adetSonuc = null;
    pencereKapat($('#dlgAdet'));
  }
  // + / - : saha boş ya da 0 iken 1 yazar; 1'in altına inmez, en fazla 9999
  function adetAdim(n) {
    const inp = $('#adetInput');
    const v = Number(inp.value) || 0;
    inp.value = v < 1 ? 1 : Math.min(9999, Math.max(1, v + n));
    $('#adetHata').textContent = '';
  }
  function adetSor(urunAd, katAd, deger, tamam) {
    adetSonuc = tamam;
    $('#adetBaslik').textContent = deger ? 'Adet Değiştir' : 'Adet';
    $('#adetUrun').innerHTML = esc(urunAd) + (katAd ? '<small>' + esc(katAd) + '</small>' : '');
    $('#adetHata').textContent = '';
    const inp = $('#adetInput');
    inp.value = deger;
    pencereAc($('#dlgAdet'));
    inp.focus();
    inp.select();
    setTimeout(() => { if (document.activeElement !== inp) { inp.focus(); inp.select(); } }, 30);
  }
  function adetOnayla() {
    const v = $('#adetInput').value;
    if (!/^\d{1,4}$/.test(v) || Number(v) < 1) {
      $('#adetHata').textContent = '1 ile 9999 arasında bir sayı girin.';
      $('#adetInput').focus();
      return;
    }
    const f = adetSonuc;
    adetSonuc = null;
    pencereKapat($('#dlgAdet'));
    if (f) f(Number(v));
  }

  // ===================================================================
  // Cari seçimi: Cari Arama programının kendisi açılır (Android: kurulu uygulama,
  // web: Cari Arama sayfası). Arama ekranı burada yazılmaz; Cari Arama'daki her
  // değişiklik buraya kendiliğinden yansır. Bkz. js/cari-sec.js (cariarama/entegrasyon).
  // ===================================================================
  let cariSecimSuruyor = false;

  // ===================================================================
  // Pencereler, bildirim
  // ===================================================================
  const acikPencereler = [];
  function pencereAc(d) {
    if (!d.open) d.showModal();
    if (!acikPencereler.includes(d)) acikPencereler.push(d);
  }
  function pencereKapat(d) {
    if (d.open) d.close();
    const i = acikPencereler.indexOf(d);
    if (i >= 0) acikPencereler.splice(i, 1);
  }

  let onaySonuc = null;
  function onayla(baslik, mesajHtml, evetYazi, hayirYazi) {
    $('#onayBaslik').textContent = baslik;
    $('#onayMesaj').innerHTML = mesajHtml;
    $('#onayEvet').textContent = evetYazi || 'Tamam';
    $('#onayHayir').hidden = !hayirYazi;
    $('#onayHayir').textContent = hayirYazi || '';
    pencereAc($('#dlgOnay'));
    $('#onayEvet').focus();
    return new Promise(res => { onaySonuc = res; });
  }
  function onayKapat(sonuc) {
    pencereKapat($('#dlgOnay'));
    const f = onaySonuc;
    onaySonuc = null;
    if (f) f(sonuc);
  }
  const bilgi = (baslik, html) => onayla(baslik, html, 'Tamam');

  let toastZaman = null;
  function toast(mesaj) {
    const t = $('#toast');
    t.textContent = mesaj;
    t.classList.add('show');
    try { if (t.showPopover && !t.matches(':popover-open')) t.showPopover(); } catch (e) { /* yok say */ }
    clearTimeout(toastZaman);
    toastZaman = setTimeout(() => {
      t.classList.remove('show');
      try { if (t.hidePopover) t.hidePopover(); } catch (e) { /* yok say */ }
    }, 2600);
  }

  // ===================================================================
  // Olaylar
  // ===================================================================
  // Satır üzerine basılı tutunca (yarım saniye) o satıra konumlanılır (seçilir)
  let basiliTutmaZamani = 0, uzunBasilan = null;
  function basiliTutmaBagla(govde, sec) {
    let zamanlayici = null, bas = null, tr = null;
    const iptal = () => { clearTimeout(zamanlayici); zamanlayici = null; };
    govde.addEventListener('pointerdown', e => {
      iptal();
      if (e.button > 0 || e.target.closest('button')) return;
      tr = e.target.closest('tr[data-id]');
      if (!tr) return;
      bas = { x: e.clientX, y: e.clientY };
      zamanlayici = setTimeout(() => {
        zamanlayici = null;
        sec(tr);
        sonDokunma = { anahtar: null, zaman: 0 };
        uzunBasilan = tr;
        basiliTutmaZamani = 0;
        if (navigator.vibrate) try { navigator.vibrate(15); } catch (er) { /* yok say */ }
      }, 500);
    });
    govde.addEventListener('pointermove', e => {
      if (zamanlayici && bas && Math.hypot(e.clientX - bas.x, e.clientY - bas.y) > 10) iptal();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => govde.addEventListener(t, iptal));
    govde.addEventListener('pointerup', () => { if (uzunBasilan) basiliTutmaZamani = Date.now(); });
    const wrap = govde.closest('.table-wrap');
    if (wrap) wrap.addEventListener('scroll', iptal, { passive: true });
    govde.addEventListener('contextmenu', e => { if (e.target.closest('tr[data-id]')) e.preventDefault(); });
  }
  function satirSecGoster(body, tr) {
    body.querySelectorAll('tr.sel').forEach(x => x.classList.remove('sel'));
    tr.classList.add('sel');
  }

  function olaylariBagla() {
    // Basılı tutma: cari, marka, ürün ve sepet listeleri
    basiliTutmaBagla($('#urunBody'), tr => {
      const s = aktif(), kat = s && aktifKategori(s);
      if (!kat) return;
      s.urunSecili[kat.id] = tr.dataset.id;
      satirSecGoster($('#urunBody'), tr);
      kaydet();
    });
    basiliTutmaBagla($('#sepetBody'), tr => {
      const s = aktif();
      if (!s) return;
      s.sepetSecili = tr.dataset.id;
      satirSecGoster($('#sepetBody'), tr);
      kaydet();
    });
    basiliTutmaBagla($('#markaBody'), tr => tr.click());
    // Basılı tutup bırakınca aynı satıra gelen tıklama yutulur (çift dokunma sayılmasın);
    // ondan sonraki her dokunuş normal çalışır
    document.addEventListener('click', e => {
      const tr = uzunBasilan;
      uzunBasilan = null;
      if (tr && e.target.closest('tr') === tr && !e.target.closest('button') && Date.now() - basiliTutmaZamani < 350) e.stopPropagation();
    }, true);
    // Web: sayfa kapatılırken / siteden çıkılırken tarayıcının çıkış onayı sorulur
    if (!NATIVE) window.addEventListener('beforeunload', e => { e.preventDefault(); e.returnValue = ''; });

    // Sipariş sekmeleri
    $('#sekmeler').addEventListener('click', e => {
      const sil = e.target.closest('[data-sekme-sil]');
      if (sil) { sekmeSil(sil.closest('.sekme[data-id]').dataset.id); return; }
      const t = e.target.closest('[data-tasi]');
      if (t) { sekmeTasi(Number(t.dataset.tasi)); return; }
      const sek = e.target.closest('.sekme[data-id]');
      if (!sek) return;
      if (sek.dataset.id !== durum.aktifId) sekmeyeGec(sek.dataset.id);
      else if (sekmelerGenis) { sekmelerGenis = false; sekmeleriCiz(); }
    });

    // Tarih: < > bir gün geri / ileri, tarihe dokununca takvim
    $('#gunGeri').addEventListener('click', () => gunKaydir(-1));
    $('#gunIleri').addEventListener('click', () => gunKaydir(1));
    $('#tarihBtn').addEventListener('click', takvimAc);
    $('#tarihSec').addEventListener('change', e => tarihSec(e.target.value));
    $('#siparisEkle').addEventListener('click', siparisEkle);
    $('#sekmeGenislet').addEventListener('click', () => {
      sekmelerGenis = !sekmelerGenis;
      sekmeleriCiz();
    });

    // Şoför, plaka
    $('#sofor').addEventListener('change', e => {
      const s = aktif();
      if (!s) return;
      s.soforId = e.target.value; s.sofor = secAd(e.target);
      kaydet();
    });
    $('#plaka').addEventListener('change', e => {
      const s = aktif();
      if (!s) return;
      s.plaka = e.target.value;
      kaydet();
    });

    // Markalar: tek satır seçilir
    $('#markaBody').addEventListener('click', e => {
      const tr = e.target.closest('tr[data-id]');
      const s = aktif();
      if (!tr || !s) return;
      s.markaId = tr.dataset.id;
      kaydet();
      $('#markaBody').querySelectorAll('tr').forEach(x => {
        const on = x === tr;
        x.classList.toggle('sel', on);
        x.querySelector('input').checked = on;
      });
    });

    // Ürün sekmeleri ve ürünler
    $('#katSekmeler').addEventListener('click', e => {
      const b = e.target.closest('[data-kat]');
      const s = aktif();
      if (!b || !s || b.dataset.kat === s.katId) return;
      s.katId = b.dataset.kat;
      delete s.urunSecili[s.katId]; // geçilen sekmede en üstteki ürün seçili gelir
      kaydet();
      urunCiz(s);
      $('#urunWrap').scrollTop = 0;
      const sel = $('#urunBody tr.sel');
      if (sel) sel.scrollIntoView({ block: 'nearest' });
    });
    $('#urunBody').addEventListener('click', e => {
      const tr = e.target.closest('tr[data-id]');
      const s = aktif();
      if (!tr || !s) return;
      const kat = aktifKategori(s);
      if (!kat) return;
      s.urunSecili[kat.id] = tr.dataset.id;
      $('#urunBody').querySelectorAll('tr.sel').forEach(x => x.classList.remove('sel'));
      tr.classList.add('sel');
      kaydet();
      if (ciftDokunma('u:' + tr.dataset.id)) {
        const urun = kat.urunler.find(u => u.id === tr.dataset.id);
        if (urun) sepeteAt(s, kat, urun);
      }
    });

    // Sepet: satır seçimi, adede çift dokunma, silme
    $('#sepetBody').addEventListener('click', e => {
      const tr = e.target.closest('tr[data-id]');
      const s = aktif();
      if (!tr || !s) return;
      const x = s.sepet.find(y => y.id === tr.dataset.id);
      if (!x) return;
      if (e.target.closest('[data-sil]')) {
        onayla('Satır Sil', '<p><b>' + esc(sepetAd(x)) + '</b>' + (x.katAd ? ' (' + esc(x.katAd) + ')' : '') + ' · ' + x.adet +
          ' adet sepetten silinecek.</p><p>Emin misiniz?</p>', 'Sil', 'Vazgeç').then(ok => {
          if (!ok) return;
          // Silinen satır seçiliyse bir alttakine (yoksa bir üsttekine) konumlan
          const i = s.sepet.indexOf(x);
          if (i < 0) return;
          if (s.sepetSecili === x.id) {
            const komsu = s.sepet[i + 1] || s.sepet[i - 1];
            s.sepetSecili = komsu ? komsu.id : null;
          }
          s.sepet.splice(i, 1);
          kaydet();
          sepetCiz(s, s.sepetSecili);
          toast(sepetAd(x) + ' sepetten silindi.');
        });
        return;
      }
      // Adet +/- : 1'in altına inmez, en fazla 9999
      const adim = e.target.closest('[data-adim]');
      if (adim) {
        sonDokunma = { anahtar: null, zaman: 0 };
        const yeni = Math.min(9999, Math.max(1, x.adet + Number(adim.dataset.adim)));
        if (yeni !== x.adet) {
          x.adet = yeni;
          tr.querySelector('.adet-sayi').textContent = yeni;
          tr.querySelector('[data-adim="-1"]').disabled = yeni <= 1;
          sepetBilgiYaz(s);
        }
      }
      if (s.sepetSecili !== x.id) {
        s.sepetSecili = x.id;
        $('#sepetBody').querySelectorAll('tr.sel').forEach(y => y.classList.remove('sel'));
        tr.classList.add('sel');
      }
      kaydet();
      if (adim) return;
      if (e.target.closest('[data-adet]') && ciftDokunma('s:' + x.id)) {
        adetSor(sepetAd(x), x.katAd, String(x.adet), adet => {
          x.adet = adet;
          kaydet();
          sepetCiz(s, x.id);
        });
      } else if (!e.target.closest('[data-adet]')) {
        sonDokunma = { anahtar: null, zaman: 0 };
      }
    });

    // Adet penceresi: en fazla 4 hane rakam
    $('#adetInput').addEventListener('input', e => {
      const v = e.target.value.replace(/\D/g, '').slice(0, 4);
      if (v !== e.target.value) e.target.value = v;
      $('#adetHata').textContent = '';
    });
    $('#adetForm').addEventListener('submit', e => { e.preventDefault(); adetOnayla(); });
    $('#adetIptal').addEventListener('click', adetIptalEt);
    $('#dlgAdet .arti-eksi').addEventListener('click', e => {
      const b = e.target.closest('[data-adim]');
      if (b) adetAdim(Number(b.dataset.adim));
    });

    // Onay penceresi
    $('#onayEvet').addEventListener('click', () => onayKapat(true));
    $('#onayHayir').addEventListener('click', () => onayKapat(false));

    // Esc ile kapanan pencereler
    document.querySelectorAll('dialog').forEach(d => d.addEventListener('cancel', e => {
      e.preventDefault();
      geriTusu();
    }));

    // Diğer programlarda yapılan değişiklikler (web): başka sekmede kaydedilince ya da bu sayfaya dönülünce
    window.addEventListener('storage', e => {
      if ([KEY_MARKA, KEY_URUN, KEY_PERSONEL, KEY_GOREV, KEY_ARAC].includes(e.key)) { kaynakYukle(); siparisCiz(); }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') yenile();
    });

    // Android geri tuşu
    const App = NATIVE && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (App) App.addListener('backButton', geriTusu);
  }

  async function geriTusu() {
    const d = acikPencereler[acikPencereler.length - 1];
    if (d) {
      if (d.id === 'dlgOnay') onayKapat(false);
      else if (d.id === 'dlgAdet') adetIptalEt();
      else pencereKapat(d);
      return;
    }
    if (!NATIVE) return;
    const ok = await onayla('Çıkış', '<p>Uygulamadan çıkılsın mı?</p>', 'Çık', 'Vazgeç');
    if (ok) window.Capacitor.Plugins.App.exitApp();
  }

  function baslat() {
    try { localStorage.removeItem(KEY_ESKI_AKTARILAN); } catch (e) { /* yok say */ }
    tarihYaz();
    if (!NATIVE) $('#apkLink').hidden = false;
    kaynakYukle();
    olaylariBagla();
    aktifDuzelt();
    const s = aktif();
    if (s) { s.markaId = KARISIK; kaydet(); } // program açılışı da sekmeye geçiş sayılır
    hepsiniCiz();
    if (NATIVE) yenile();
  }
  baslat();
})();
