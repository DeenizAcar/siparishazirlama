package com.deenizacar.siparishazirlama;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Cari Arama uygulamasını "cari seçme" için açar ve seçilen cariyi döndürür.
 * Cari Arama deposundan (entegrasyon/kur.mjs) kopyalanır; burada değiştirmeyin.
 *  sec({ seciliId }) -> { durum: "tamam" | "yok" | "izin", cari?: "<JSON>" }
 */
@CapacitorPlugin(name = "CariSec")
public class CariSecPlugin extends Plugin {

    @PluginMethod
    public void sec(PluginCall call) {
        Intent i = new Intent("com.cariarama.app.CARI_SEC");
        i.setPackage("com.cariarama.app");
        i.putExtra("seciliId", call.getString("seciliId", ""));
        try {
            startActivityForResult(call, i, "secimBitti");
        } catch (ActivityNotFoundException e) {
            JSObject r = new JSObject();
            r.put("durum", "yok");
            call.resolve(r);
        }
    }

    @ActivityCallback
    private void secimBitti(PluginCall call, ActivityResult sonuc) {
        if (call == null) return;
        JSObject r = new JSObject();
        Intent veri = sonuc.getData();
        if (sonuc.getResultCode() == Activity.RESULT_OK && veri != null && veri.getStringExtra("cari") != null) {
            r.put("durum", "tamam");
            r.put("cari", veri.getStringExtra("cari"));
        } else if (veri != null && "izin".equals(veri.getStringExtra("hata"))) {
            r.put("durum", "izin");
        } else {
            r.put("durum", "tamam"); // vazgeçildi
        }
        call.resolve(r);
    }
}
