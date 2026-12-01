package com.ether4o4.voodoo;

import android.os.SystemClock;
import android.util.Base64;
import android.webkit.WebView;

import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.UUID;

/** One page-generated file staged in app-private cache until the save picker returns. */
final class BlobDownload {
    static final int CHUNK_BYTES = 48 * 1024;
    static final long IDLE_TIMEOUT_MS = 60_000;

    final WebView owner;
    final String token = UUID.randomUUID().toString();
    final File file;
    final String name;
    private OutputStream output;
    private long lastProgress = SystemClock.elapsedRealtime();
    private boolean ready;

    BlobDownload(WebView owner, File cache, String name) throws IOException {
        this.owner = owner;
        this.name = name.replace('/', '-').replace('\\', '-');
        file = File.createTempFile("blob-download-", ".part", cache);
        try {
            output = new BufferedOutputStream(new FileOutputStream(file));
        } catch (IOException e) {
            file.delete();
            throw e;
        }
    }

    private static boolean cacheChecked;

    static synchronized void clearStaleFiles(File cache) {
        if (cacheChecked) return;
        cacheChecked = true;
        File[] files = cache.listFiles((dir, name) ->
                name.startsWith("blob-download-") && name.endsWith(".part"));
        if (files != null) {
            for (File file : files) file.delete();
        }
    }

    synchronized void append(String encoded) throws IOException {
        if (output == null || encoded == null || encoded.length() > CHUNK_BYTES / 3 * 4) {
            throw new IOException("Invalid download chunk.");
        }
        output.write(Base64.decode(encoded, Base64.NO_WRAP));
        lastProgress = SystemClock.elapsedRealtime();
    }

    synchronized boolean finish() throws IOException {
        if (output == null) return false;
        output.close();
        output = null;
        ready = true;
        return true;
    }

    synchronized boolean isReady() {
        return ready;
    }

    synchronized long idleTimeRemaining() {
        return IDLE_TIMEOUT_MS - (SystemClock.elapsedRealtime() - lastProgress);
    }

    synchronized void discard() {
        if (output != null) {
            try {
                output.close();
            } catch (IOException ignored) {
                // The staged file is discarded even if closing it fails.
            }
            output = null;
        }
        file.delete();
    }
}
