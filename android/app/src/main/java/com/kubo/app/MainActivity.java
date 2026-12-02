package com.kubo.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AgentNotificationsPlugin.class);
        registerPlugin(SpeechInputPlugin.class);
        registerPlugin(KuboHttpPlugin.class);
        registerPlugin(KuboHandwritingPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
