package com.viorp.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Movies & Music: keeps playback alive after leaving the app via a media foreground service. */
@CapacitorPlugin(name = "BackgroundMedia")
public class BackgroundMediaPlugin extends Plugin {
    static final String ACTION = "com.viorp.app.MEDIA_ACTION";
    private BroadcastReceiver receiver;

    @Override
    public void load() {
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                JSObject data = new JSObject();
                data.put("action", intent.getStringExtra("action"));
                notifyListeners("action", data);
            }
        };
        IntentFilter filter = new IntentFilter(ACTION);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getContext().registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            getContext().registerReceiver(receiver, filter);
        }
    }

    @Override
    protected void handleOnDestroy() {
        try { getContext().unregisterReceiver(receiver); } catch (Exception ignored) { }
    }

    private void send(String title, String artist, boolean playing) {
        Intent intent = new Intent(getContext(), MediaPlaybackService.class)
            .putExtra("title", title).putExtra("artist", artist).putExtra("playing", playing);
        try {
            ContextCompat.startForegroundService(getContext(), intent);
        } catch (Exception ignored) {
            // Background-start limits: playback continues while the app stays visible.
        }
    }

    @PluginMethod
    public void start(PluginCall call) {
        send(call.getString("title", "Viorp"), call.getString("artist", "Viorp"), true);
        call.resolve();
    }

    @PluginMethod
    public void update(PluginCall call) {
        if (MediaPlaybackService.running) {
            send(MediaPlaybackService.lastTitle, MediaPlaybackService.lastArtist, Boolean.TRUE.equals(call.getBoolean("playing", false)));
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), MediaPlaybackService.class));
        call.resolve();
    }
}
