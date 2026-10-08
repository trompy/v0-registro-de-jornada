package com.example.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import com.huawei.hms.push.HmsMessageService;
import com.huawei.hms.push.RemoteMessage;

/**
 * Receptor de mensajes de Huawei Push Kit.
 * - App en segundo plano/planchada: HMS Core muestra la notificación en la bandeja (no hacemos nada).
 * - App en primer plano: HMS entrega el mensaje aquí y NO muestra nada,
 *   por lo que mostramos la notificación localmente.
 */
public class HuaweiPushService extends HmsMessageService {
    private static final String TAG = "HuaweiPushSvc";
    private static final String CHANNEL_ID = "HuaweiPushChannel";
    private static final int NOTIFY_ID = 778899;

    @Override
    public void onNewToken(String token, Bundle bundle) {
        // HMS rotó el token; la app lo recoge llamando a getToken() al iniciar
        Log.i(TAG, "Token HMS rotado: "
                + (token != null ? token.substring(0, Math.min(12, token.length())) + "..." : "null"));
    }

    @Override
    public void onTokenError(Exception exception, Bundle bundle) {
        Log.e(TAG, "Error de token HMS", exception);
        super.onTokenError(exception, bundle);
    }

    @Override
    public void onMessageReceived(RemoteMessage remoteMessage) {
        try {
            RemoteMessage.Notification notification = remoteMessage.getNotification();
            if (notification == null) {
                Log.d(TAG, "Mensaje de datos recibido (sin notificación)");
                return;
            }
            String title = notification.getTitle() != null ? notification.getTitle() : "Registro de Jornada";
            String body = notification.getBody() != null ? notification.getBody() : "";
            Log.i(TAG, "Push en primer plano, mostrando local: " + title);

            NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (manager == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID, "Notificaciones push", NotificationManager.IMPORTANCE_HIGH);
                channel.setDescription("Notificaciones push de Huawei Push Kit");
                manager.createNotificationChannel(channel);
            }

            NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                    .setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                    .setAutoCancel(true)
                    .setDefaults(NotificationCompat.DEFAULT_SOUND | NotificationCompat.DEFAULT_VIBRATE);

            manager.notify(NOTIFY_ID, builder.build());
        } catch (Exception e) {
            Log.e(TAG, "Error mostrando notificación push", e);
        }
    }
}
