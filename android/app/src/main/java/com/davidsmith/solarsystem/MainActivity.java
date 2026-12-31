package com.davidsmith.solarsystem;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int DARK_BACKGROUND = Color.parseColor("#050508");

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Keep every layer behind the WebView dark, so display-cutout / system-bar insets
        // (e.g. the left edge in landscape) never appear as a blank white strip.
        getWindow().getDecorView().setBackgroundColor(DARK_BACKGROUND);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(DARK_BACKGROUND);
            if (getBridge().getWebView().getParent() instanceof android.view.View) {
                ((android.view.View) getBridge().getWebView().getParent()).setBackgroundColor(DARK_BACKGROUND);
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode =
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
    }
}
