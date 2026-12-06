package af.tractorparts.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TractorFilesPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
