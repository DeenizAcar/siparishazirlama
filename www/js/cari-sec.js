/* Cari Arama'dan cari seçtirme parçası (diğer programlar için).
 *
 * Kurulum: programın klasöründe  node ../cariarama/entegrasyon/kur.mjs
 * Kullanım:
 *   CariArama.sec({ seciliId }).then(cari => { if (cari) ... });
 *   cari: { id, kod, isim, adres, il, ilce, semt, tel, tarifler: ['tarif ismi', ...] }
 *         seçimden vazgeçilirse null.
 *   Hata (Cari Arama kurulu değil / izin yok) olursa Promise reddedilir; hata.message kullanıcıya gösterilebilir.
 *
 * Arama ekranı her zaman Cari Arama programının kendisidir; burada ekran kodu yoktur.
 *  - Android: telefonda kurulu Cari Arama uygulaması "seçim modunda" açılır (CariSecPlugin.java).
 *  - Web: Cari Arama sayfası tam ekran bir pencerede açılır (aynı sitede /cariarama/,
 *    bu bilgisayarda geliştirirken http://localhost:5173/).
 *
 * Bu dosya Cari Arama deposundan kopyalanır; değiştirmeyin, Cari Arama'da değiştirip kur.mjs'yi yeniden çalıştırın.
 */
(function () {
  'use strict';
  var C = window.Capacitor;
  var NATIVE = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform());
  var yerel = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  function hata(mesaj, kod) { var e = new Error(mesaj); e.kod = kod; return e; }

  function androidSec(seciliId) {
    var P = C.Plugins && C.Plugins.CariSec;
    if (!P) return Promise.reject(hata('Cari seçme eklentisi bu uygulamada kurulu değil.', 'eklenti'));
    return P.sec({ seciliId: seciliId || '' }).then(function (r) {
      if (r.durum === 'yok') throw hata('Cari Arama uygulaması bu telefonda kurulu değil ya da güncel değil. Cari Arama\'nın güncel sürümünü kurun.', 'yok');
      if (r.durum === 'izin') throw hata('Cari Arama bu uygulamanın cari seçmesine izin vermiyor. Cari Arama\'nın güncel sürümünü kurun.', 'izin');
      return r.cari ? JSON.parse(r.cari) : null;
    });
  }

  var acik = null;
  function webSec(seciliId) {
    if (acik) return acik;
    acik = new Promise(function (resolve) {
      var d = document.createElement('dialog');
      d.className = 'cari-sec-pencere';
      d.setAttribute('aria-label', 'Cari Seç');
      d.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#eef2f6;overflow:hidden';
      var fr = document.createElement('iframe');
      fr.title = 'Cari Seç';
      fr.style.cssText = 'border:0;width:100%;height:100%;display:block';
      var u = new URL(CariArama.adres, location.href);
      u.searchParams.set('secim', '1');
      if (seciliId) u.searchParams.set('secili', seciliId);
      fr.src = u.href;
      d.appendChild(fr);

      var bitti = false;
      function bitir(cari) {
        if (bitti) return;
        bitti = true;
        window.removeEventListener('message', al);
        if (d.open) d.close();
        d.remove();
        acik = null;
        resolve(cari || null);
      }
      function al(e) {
        if (e.source !== fr.contentWindow || !e.data || e.data.kaynak !== 'cariarama') return;
        bitir(e.data.tip === 'secildi' ? e.data.cari : null);
      }
      window.addEventListener('message', al);
      d.addEventListener('cancel', function (e) { e.preventDefault(); bitir(null); }); // Esc
      document.body.appendChild(d);
      d.showModal();
      fr.focus();
    });
    return acik;
  }

  var CariArama = {
    // Web'de Cari Arama sayfasının adresi (gerekirse programda değiştirilebilir)
    adres: yerel ? location.protocol + '//' + location.hostname + ':5173/' : '/cariarama/',
    sec: function (secenek) {
      var id = secenek && secenek.seciliId;
      return NATIVE ? androidSec(id) : webSec(id);
    }
  };
  window.CariArama = CariArama;
})();
