package com.example.app;

import android.util.Log;
import java.io.File;
import java.io.FileWriter;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Log persistente del fichaje automatico.
 * El buffer de logcat del Huawei gira en pocos minutos por el ruido del sistema,
 * asi que los eventos clave se guardan tambien en fichero (files/logs/autoclock.log).
 */
public final class ALog {
    private static final String TAG = "AutoClockLog";
    private static final long MAX_BYTES = 200 * 1024;

    private ALog() {}

    public static void d(final File filesDir, final String msg) {
        Log.d(TAG, msg);
        new Thread(() -> {
            try {
                File dir = new File(filesDir, "logs");
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, "autoclock.log");
                if (f.exists() && f.length() > MAX_BYTES) {
                    File old = new File(dir, "autoclock.old.log");
                    //noinspection ResultOfMethodCallIgnored
                    old.delete();
                    //noinspection ResultOfMethodCallIgnored
                    f.renameTo(old);
                }
                String line = new SimpleDateFormat("MM-dd HH:mm:ss", Locale.US).format(new Date())
                        + " " + msg + "\n";
                try (FileWriter fw = new FileWriter(f, true)) {
                    fw.write(line);
                }
            } catch (Exception ignored) {
            }
        }).start();
    }
}
