package de.szanegym.app;

import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * Empfängt Pläne, die per „Öffnen mit SzaneGym“ / „Teilen → SzaneGym“ (z. B. aus WhatsApp) ankommen.
 * Der Inhalt wird als Text an die Web-App weitergegeben; Prüfung und Import passieren dort (shareFormat.ts).
 *
 * JS: IncomingShare.consume() → { text?: string }, Event "received" bei neuen Intents während die App läuft.
 */
@CapacitorPlugin(name = "IncomingShare")
public class IncomingSharePlugin extends Plugin {

    private static final String TAG = "IncomingShare";
    private static final int MAX_BYTES = 2_000_000;

    private static IncomingSharePlugin instance;
    private static String pending;

    @Override
    public void load() {
        instance = this;
    }

    @PluginMethod
    public void consume(PluginCall call) {
        JSObject result = new JSObject();
        if (pending != null) result.put("text", pending);
        pending = null;
        call.resolve(result);
    }

    /** Von MainActivity aufgerufen (onCreate + onNewIntent). */
    static void handleIntent(ContentResolver resolver, Intent intent) {
        if (intent == null) return;
        String text = extract(resolver, intent);
        if (text == null || text.trim().isEmpty()) return;
        pending = text;
        if (instance != null) instance.notifyListeners("received", new JSObject(), true);
    }

    private static String extract(ContentResolver resolver, Intent intent) {
        String action = intent.getAction();
        try {
            if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
                return read(resolver, intent.getData());
            }
            if (Intent.ACTION_SEND.equals(action)) {
                Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (stream != null) return read(resolver, stream);
                CharSequence extra = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                if (extra != null) return extra.toString();
            }
        } catch (Exception e) {
            Log.w(TAG, "Konnte geteilten Inhalt nicht lesen", e);
        }
        return null;
    }

    private static String read(ContentResolver resolver, Uri uri) throws Exception {
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int total = 0;
            int n;
            while ((n = in.read(buf)) != -1) {
                total += n;
                if (total > MAX_BYTES) throw new IllegalStateException("Datei zu groß");
                out.write(buf, 0, n);
            }
            return out.toString(StandardCharsets.UTF_8.name());
        }
    }
}
