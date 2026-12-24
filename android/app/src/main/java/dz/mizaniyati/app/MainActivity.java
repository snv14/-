package dz.mizaniyati.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private UpdateChecker updateChecker;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeDevicePlugin.class);
        super.onCreate(savedInstanceState);

        // Android 15+ draws apps edge-to-edge. Keep the page clear of the system
        // bars, display cutout and keyboard on every version.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        View content = findViewById(android.R.id.content);
        content.setBackgroundColor(Color.parseColor("#063940"));
        ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> {
            Insets bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() |
                WindowInsetsCompat.Type.displayCutout() |
                WindowInsetsCompat.Type.ime()
            );
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        // Check once per activity launch. UpdateChecker performs the request off
        // the main thread and silently ignores network/API failures.
        updateChecker = new UpdateChecker(this);
        updateChecker.checkForUpdates();
    }

    @Override
    protected void onDestroy() {
        if (updateChecker != null) {
            updateChecker.destroy();
            updateChecker = null;
        }
        super.onDestroy();
    }
}
