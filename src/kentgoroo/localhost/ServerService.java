package kentgoroo.localhost;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.IBinder;

import org.json.JSONObject;

/** Держит процесс живым, пока локальный сервер запущен, и показывает уведомление. */
public class ServerService extends Service {

    static final String ACTION_START = "kentgoroo.localhost.action.START";
    static final String ACTION_STOP = "kentgoroo.localhost.action.STOP";
    private static final String CHANNEL_ID = "localhost_server";
    private static final int NOTIF_ID = 4101;

    public static void start(Context context) {
        Intent i = new Intent(context.getApplicationContext(), ServerService.class).setAction(ACTION_START);
        try {
            if (Build.VERSION.SDK_INT >= 26) context.getApplicationContext().startForegroundService(i);
            else context.getApplicationContext().startService(i);
        } catch (Exception ignored) {
        }
    }

    public static void stop(Context context) {
        Context c = context.getApplicationContext();
        Intent i = new Intent(c, ServerService.class).setAction(ACTION_STOP);
        try {
            c.startService(i);
        } catch (Exception e) {
            try {
                c.stopService(new Intent(c, ServerService.class));
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannel(ServerManager.get(this));
    }

    private void ensureChannel(ServerManager sm) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID,
                    sm.tr("Локальный сервер", "Local server"), NotificationManager.IMPORTANCE_LOW);
            ch.setDescription(sm.tr("Работающий локальный сервер LocalHost", "LocalHost server is running"));
            ch.setShowBadge(false);
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.enableLights(false);
            nm.createNotificationChannel(ch);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        ServerManager sm = ServerManager.get(this);
        if (ACTION_STOP.equals(action)) {
            sm.stopServer();
            finishForeground();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!sm.isRunning()) {
            finishForeground();
            stopSelf();
            return START_NOT_STICKY;
        }
        ensureChannel(sm);
        Notification n = buildNotification(sm);
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(NOTIF_ID, n);
            }
        } catch (Exception e) {
            // Если система не дала поднять foreground-службу, сервер всё равно
            // продолжит работать, пока жив процесс.
        }
        return START_NOT_STICKY;
    }

    private void finishForeground() {
        try {
            if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
            else stopForeground(true);
        } catch (Exception ignored) {
        }
    }

    private Notification buildNotification(ServerManager sm) {
        JSONObject snap = sm.snapshot();
        int port = snap.optInt("port", 8080);
        String srcName = "";
        String srcMode = "";
        try {
            JSONObject src = snap.optJSONObject("source");
            if (src != null) {
                srcName = src.optString("name", "");
                srcMode = src.optString("mode", "");
            }
        } catch (Exception ignored) {
        }
        if ("demo".equals(srcMode) || "Демо-сайт".equals(srcName) || "Демо-страница".equals(srcName)) {
            srcName = sm.tr("Демо-сайт", "Demo site");
        } else if ("Папка".equals(srcName)) {
            srcName = sm.tr("Папка", "Folder");
        } else if ("HTML-файл".equals(srcName)) {
            srcName = sm.tr("HTML-файл", "HTML file");
        }
        boolean lan = snap.optBoolean("lan", false);

        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) piFlags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent content = PendingIntent.getActivity(this, 1, open, piFlags);

        Intent stop = new Intent(this, ServerService.class).setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 2, stop, piFlags);

        String line = "127.0.0.1:" + port + (srcName.isEmpty() ? "" : " · " + srcName);

        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) b = new Notification.Builder(this, CHANNEL_ID);
        else b = new Notification.Builder(this);

        Notification.Action stopAction = new Notification.Action.Builder(
                Icon.createWithResource(this, R.drawable.ic_stat_stop), sm.tr("Остановить", "Stop"), stopPi).build();

        b.setSmallIcon(R.drawable.ic_stat_server)
                .setContentTitle(sm.tr("LocalHost работает", "LocalHost is running"))
                .setContentText(line)
                .setStyle(new Notification.BigTextStyle().bigText(line + (lan ? sm.tr("\nДоступен по локальной сети", "\nAvailable on the local network") : "")))
                .setContentIntent(content)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setCategory(Notification.CATEGORY_SERVICE)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setColor(0xFF6750A4)
                .addAction(stopAction);
        if (Build.VERSION.SDK_INT >= 31) {
            b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        }
        return b.build();
    }

    @Override
    public void onDestroy() {
        // Если службу остановила система, сервер не должен остаться «висящим».
        try {
            ServerManager.get(this).stopServer();
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
