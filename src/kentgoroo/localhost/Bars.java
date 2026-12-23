package kentgoroo.localhost;

import android.app.Activity;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;

/** Системные панели под цвет текущей темы Material 3. */
final class Bars {
    private Bars() {
    }

    @SuppressWarnings("deprecation")
    static void apply(Activity a, int statusColor, int navColor, boolean dark) {
        if (a == null) return;
        try {
            Window w = a.getWindow();
            w.setStatusBarColor(statusColor);
            w.setNavigationBarColor(navColor);
            if (Build.VERSION.SDK_INT >= 29) {
                w.setStatusBarContrastEnforced(false);
                w.setNavigationBarContrastEnforced(false);
            }
            boolean light = !dark;
            if (Build.VERSION.SDK_INT >= 30) {
                WindowInsetsController c = w.getInsetsController();
                if (c != null) {
                    int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                            | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    c.setSystemBarsAppearance(light ? mask : 0, mask);
                }
            } else {
                View d = w.getDecorView();
                int flags = d.getSystemUiVisibility();
                if (light) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                else flags &= ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                d.setSystemUiVisibility(flags);
            }
        } catch (Throwable ignored) {
        }
    }
}
