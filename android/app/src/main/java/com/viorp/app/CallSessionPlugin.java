package com.viorp.app;

import android.content.Intent;
import android.view.WindowManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** While a call is live: keep the screen on and run the ongoing-call foreground service. */
@CapacitorPlugin(name = "CallSession")
public class CallSessionPlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));
        }
        Intent intent = new Intent(getContext(), OngoingCallService.class).putExtra("title", call.getString("title", "Viorp call"));
        try {
            ContextCompat.startForegroundService(getContext(), intent);
        } catch (Exception ignored) {
            // Background-start limits or missing mic permission: the screen still stays on.
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON));
        }
        getContext().stopService(new Intent(getContext(), OngoingCallService.class));
        call.resolve();
    }
}
