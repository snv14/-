package dz.mizaniyati.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "NativeDevice")
public class NativeDevicePlugin extends Plugin {

    private byte[] pendingFile;

    @PluginMethod
    public void saveFile(PluginCall call) {
        String fileName = call.getString("fileName");
        String data = call.getString("data");
        if (fileName == null || data == null) {
            call.reject("fileName and data are required");
            return;
        }
        pendingFile = Base64.decode(data, Base64.DEFAULT);
        // Capacitor stores the call options in the activity state while the dialog
        // is open; a large file there would exceed Android's transaction limit.
        call.getData().remove("data");

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mimeType", "application/octet-stream"));
        intent.putExtra(Intent.EXTRA_TITLE, fileName);
        startActivityForResult(call, intent, "onSaveLocationPicked");
    }

    @ActivityCallback
    private void onSaveLocationPicked(PluginCall call, ActivityResult result) {
        byte[] bytes = pendingFile;
        pendingFile = null;
        if (call == null) return;

        Intent intent = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || intent == null || intent.getData() == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        if (bytes == null) {
            call.reject("File content was lost, please try again");
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(intent.getData())) {
            if (out == null) throw new IOException("Cannot open the selected location");
            out.write(bytes);
        } catch (Exception e) {
            call.reject("Failed to save file", e);
            return;
        }
        call.resolve(new JSObject().put("saved", true));
    }

    @PluginMethod
    public void print(PluginCall call) {
        String jobName = call.getString("jobName", "Mizaniyati");
        getActivity().runOnUiThread(() -> {
            try {
                PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                PrintDocumentAdapter page = getBridge().getWebView().createPrintDocumentAdapter(jobName);
                manager.print(jobName, new FinishAwareAdapter(page, call::resolve), new PrintAttributes.Builder().build());
            } catch (Exception e) {
                call.reject("Printing is not available", e);
            }
        });
    }

    /** Delegates to the WebView adapter and reports when the print UI is closed. */
    private static class FinishAwareAdapter extends PrintDocumentAdapter {

        private final PrintDocumentAdapter delegate;
        private final Runnable onFinished;

        FinishAwareAdapter(PrintDocumentAdapter delegate, Runnable onFinished) {
            this.delegate = delegate;
            this.onFinished = onFinished;
        }

        @Override
        public void onStart() {
            delegate.onStart();
        }

        @Override
        public void onLayout(
            PrintAttributes oldAttributes,
            PrintAttributes newAttributes,
            CancellationSignal signal,
            LayoutResultCallback callback,
            Bundle extras
        ) {
            delegate.onLayout(oldAttributes, newAttributes, signal, callback, extras);
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor destination, CancellationSignal signal, WriteResultCallback callback) {
            delegate.onWrite(pages, destination, signal, callback);
        }

        @Override
        public void onFinish() {
            delegate.onFinish();
            onFinished.run();
        }
    }
}
