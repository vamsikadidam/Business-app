package com.ownbusiness.ob;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final String HOME = "file:///android_asset/index.html";
    private static final int MAX_PNG_BASE64_LENGTH = 20_000_000;
    private final ExecutorService exports = Executors.newSingleThreadExecutor();
    private WebView page;

    @Override public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        getWindow().setStatusBarColor(Color.rgb(16, 61, 52));
        getWindow().setNavigationBarColor(Color.rgb(16, 61, 52));
        page = new WebView(this);
        page.getSettings().setJavaScriptEnabled(true);
        page.getSettings().setDomStorageEnabled(true);
        page.getSettings().setAllowFileAccess(false);
        page.getSettings().setAllowContentAccess(false);
        page.getSettings().setBlockNetworkLoads(true);
        page.setWebChromeClient(new WebChromeClient());
        page.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOME.equals(request.getUrl().toString());
            }
        });
        page.addJavascriptInterface(new Bridge(), "OBAndroid");
        setContentView(page);
        page.loadUrl(HOME);
    }

    @Override public void onBackPressed() {
        page.evaluateJavascript(
            "(() => { const menu = document.querySelector('dialog[open]'); if (menu) { menu.close(); return true; } const back = document.querySelector('[data-action=back]'); if (!back) return false; back.click(); return true; })()",
            handled -> { if (!"true".equals(handled)) finish(); });
    }

    @Override protected void onDestroy() {
        exports.shutdown();
        page.destroy();
        super.onDestroy();
    }

    public final class Bridge {
        @JavascriptInterface public void exportPng(String payload, boolean share, boolean english) {
            if (payload.length() > MAX_PNG_BASE64_LENGTH || exports.isShutdown()) {
                reportFailure(english);
                return;
            }
            exports.execute(() -> {
                try {
                    byte[] bytes = Base64.decode(payload, Base64.DEFAULT);
                    if (share) {
                        Uri uri = writeShareImage(bytes);
                        runOnUiThread(() -> shareImage(uri, english));
                    } else {
                        saveToGallery(bytes);
                        runOnUiThread(() -> show(english ? "Saved to Gallery" : "గ్యాలరీలో సేవ్ అయింది"));
                    }
                } catch (IOException | IllegalArgumentException | SecurityException error) {
                    reportFailure(english);
                }
            });
        }
    }

    private Uri writeShareImage(byte[] bytes) throws IOException {
        File directory = new File(getCacheDir(), "bills");
        if (!directory.isDirectory() && !directory.mkdir()) throw new IOException("Cannot create bill cache");
        File[] prior = directory.listFiles();
        if (prior != null) {
            long cutoff = System.currentTimeMillis() - 86_400_000;
            for (File file : prior) {
                if (file.lastModified() < cutoff) file.delete();
            }
        }
        String name = UUID.randomUUID() + ".png";
        try (OutputStream stream = new FileOutputStream(new File(directory, name))) {
            stream.write(bytes);
        }
        return Uri.parse("content://com.ownbusiness.ob.bills/" + name);
    }

    private void shareImage(Uri uri, boolean english) {
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("image/png");
        send.putExtra(Intent.EXTRA_STREAM, uri);
        send.setClipData(ClipData.newUri(getContentResolver(), "OwnBusiness bill", uri));
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivity(Intent.createChooser(send, english ? "Share bill" : "బిల్లు పంపండి"));
        } catch (android.content.ActivityNotFoundException error) {
            reportFailure(english);
        }
    }

    private void saveToGallery(byte[] bytes) throws IOException {
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, "OwnBusiness-Bill-" + System.currentTimeMillis() + ".png");
        values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/OwnBusiness");
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
        if (uri == null) throw new IOException("Cannot create gallery image");
        boolean saved = false;
        try {
            try (OutputStream stream = getContentResolver().openOutputStream(uri)) {
                if (stream == null) throw new IOException("Cannot open gallery image");
                stream.write(bytes);
            }
            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            saved = getContentResolver().update(uri, values, null, null) == 1;
            if (!saved) throw new IOException("Cannot finish gallery image");
        } finally {
            if (!saved) getContentResolver().delete(uri, null, null);
        }
    }

    private void reportFailure(boolean english) {
        runOnUiThread(() -> show(english ? "Could not export the bill image" : "బిల్లు చిత్రాన్ని పంపలేకపోయాం"));
    }

    private void show(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }
}
