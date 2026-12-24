package dz.mizaniyati.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
import android.net.Uri;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;

import androidx.appcompat.app.AlertDialog;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import okhttp3.Call;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * Checks GitHub Releases without blocking the UI and installs an APK downloaded
 * by DownloadManager through FileProvider.
 *
 * Release tags may use either of these forms:
 *   v42 / 42          -> compared with BuildConfig.VERSION_CODE
 *   v3.1.1 / 3.1.1    -> compared with BuildConfig.VERSION_NAME
 *   v42-3.1.1         -> compared with both values
 *
 * A non-version tag such as "android-latest" is deliberately ignored. This
 * prevents a rolling release from producing an update dialog on every launch.
 */
public final class UpdateChecker {

    private static final String APK_MIME_TYPE = "application/vnd.android.package-archive";
    private static final String RELEASES_URL = "https://api.github.com/repos/"
            + BuildConfig.GITHUB_REPO_OWNER + "/"
            + BuildConfig.GITHUB_REPO_NAME + "/releases/latest";

    private static final Pattern NUMERIC_TAG = Pattern.compile("^[vV]?(\\d+)$");
    private static final Pattern SEMANTIC_TAG = Pattern.compile(
            "^[vV]?(\\d+(?:\\.\\d+){1,3})(?:[-+].*)?$");
    private static final Pattern COMBINED_TAG = Pattern.compile(
            "^[vV]?(\\d+)-(\\d+(?:\\.\\d+){1,3})$");
    private static final Pattern BUILD_CODE_TAG = Pattern.compile(
            "^[vV]?\\d+(?:\\.\\d+){1,3}\\+(\\d+)$");

    private final Activity activity;
    private final OkHttpClient client;
    private final ExecutorService networkExecutor;
    private final Handler mainHandler;

    private volatile boolean destroyed;
    private volatile Call currentCall;
    private AlertDialog updateDialog;
    private BroadcastReceiver downloadReceiver;
    private boolean receiverRegistered;
    private long downloadId = -1;
    private String pendingApkUrl;

    public UpdateChecker(Activity activity) {
        this.activity = activity;
        this.client = new OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(20, TimeUnit.SECONDS)
                .writeTimeout(20, TimeUnit.SECONDS)
                .build();
        this.networkExecutor = Executors.newSingleThreadExecutor();
        this.mainHandler = new Handler(Looper.getMainLooper());
    }

    /** Starts an asynchronous check. All failures are intentionally silent. */
    public void checkForUpdates() {
        if (destroyed) return;

        Request request = new Request.Builder()
                .url(RELEASES_URL)
                .header("Accept", "application/vnd.github+json")
                .header("User-Agent", "Mizaniyati-Android/" + BuildConfig.VERSION_NAME)
                .header("X-GitHub-Api-Version", "2022-11-28")
                .get()
                .build();

        try {
            // OkHttp's synchronous execute() runs on this worker, never on the UI thread.
            networkExecutor.execute(() -> fetchLatestRelease(request));
        } catch (RuntimeException ignored) {
            // The activity may already have been destroyed.
        }
    }

    private void fetchLatestRelease(Request request) {
        Call call = null;
        try {
            call = client.newCall(request);
            currentCall = call;
            if (destroyed) {
                call.cancel();
                return;
            }
            try (Response response = call.execute()) {
                // This also silently ignores 403 rate-limit responses and 404s.
                if (!response.isSuccessful()) return;
                ResponseBody body = response.body();
                if (body == null) return;

                ReleaseInfo release = parseRelease(body.string());
                if (release == null) return;
                if (!isNewerRelease(
                        release.tagName,
                        BuildConfig.VERSION_CODE,
                        BuildConfig.VERSION_NAME)) {
                    return;
                }

                mainHandler.post(() -> {
                    if (!destroyed && !activity.isFinishing() && !activity.isDestroyed()) {
                        showUpdateDialog(release);
                    }
                });
            }
        } catch (Exception ignored) {
            // No connectivity, invalid JSON, rate limiting, etc. must not disturb the user.
        } finally {
            if (currentCall == call) currentCall = null;
        }
    }

    private ReleaseInfo parseRelease(String json) {
        try {
            JSONObject object = new JSONObject(json);
            String tagName = object.optString("tag_name", "").trim();
            if (tagName.isEmpty()) return null;

            JSONArray assets = object.optJSONArray("assets");
            if (assets == null) return null;

            String apkUrl = null;
            for (int i = 0; i < assets.length(); i++) {
                JSONObject asset = assets.optJSONObject(i);
                if (asset == null) continue;

                String name = asset.optString("name", "");
                String url = asset.optString("browser_download_url", "");
                if (url.isEmpty()) continue;

                String searchableName = (name + " " + url).toLowerCase(Locale.ROOT);
                if (searchableName.contains(".apk")) {
                    apkUrl = url;
                    break;
                }
            }

            // An update button without an APK would be a dead end.
            if (apkUrl == null) return null;
            return new ReleaseInfo(
                    tagName,
                    object.optString("body", ""),
                    apkUrl);
        } catch (Exception ignored) {
            return null;
        }
    }

    private void showUpdateDialog(ReleaseInfo release) {
        if (updateDialog != null && updateDialog.isShowing()) return;

        String notes = release.notes == null || release.notes.trim().isEmpty()
                ? "لا توجد ملاحظات لهذا الإصدار."
                : release.notes;
        String message = "الإصدار الجديد: " + release.tagName + "\n\n" + notes;

        updateDialog = new AlertDialog.Builder(activity)
                .setTitle("تحديث جديد متاح")
                .setMessage(message)
                .setPositiveButton("تحديث الآن", (dialog, which) -> startApkDownload(release))
                .setNegativeButton("لاحقاً", (dialog, which) -> dialog.dismiss())
                .create();
        updateDialog.setOnDismissListener(dialog -> updateDialog = null);
        updateDialog.show();
    }

    private void startApkDownload(ReleaseInfo release) {
        if (destroyed || downloadId != -1) return;

        DownloadManager manager = (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) {
            openInBrowser(release.apkUrl);
            return;
        }

        String safeTag = release.tagName.replaceAll("[^A-Za-z0-9._-]", "_");
        String fileName = "mizaniyati-" + safeTag + "-" + System.currentTimeMillis() + ".apk";
        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(release.apkUrl));
        request.setTitle("تحديث ميزانيتي");
        request.setDescription(release.tagName);
        request.setMimeType(APK_MIME_TYPE);
        request.setNotificationVisibility(
                DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setAllowedOverMetered(true);
        request.setAllowedOverRoaming(true);

        try {
            // App-specific external storage needs no storage permission on minSdk 24+.
            request.setDestinationInExternalFilesDir(
                    activity, Environment.DIRECTORY_DOWNLOADS, fileName);
        } catch (Exception ignored) {
            openInBrowser(release.apkUrl);
            return;
        }

        pendingApkUrl = release.apkUrl;
        if (!registerDownloadReceiver()) {
            pendingApkUrl = null;
            openInBrowser(release.apkUrl);
            return;
        }
        try {
            downloadId = manager.enqueue(request);
        } catch (Exception ignored) {
            unregisterDownloadReceiver();
            pendingApkUrl = null;
            openInBrowser(release.apkUrl);
        }
    }

    private boolean registerDownloadReceiver() {
        if (receiverRegistered) return true;

        downloadReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) return;
                long completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                if (downloadId != -1 && completedId == downloadId) {
                    onApkDownloaded(completedId);
                }
            }
        };
        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        try {
            // DownloadManager's completion broadcast comes from the system, so
            // ContextCompat uses the exported-receiver behavior on newer Android.
            ContextCompat.registerReceiver(
                    activity, downloadReceiver, filter, ContextCompat.RECEIVER_EXPORTED);
            receiverRegistered = true;
            return true;
        } catch (Exception ignored) {
            downloadReceiver = null;
            return false;
        }
    }

    private void unregisterDownloadReceiver() {
        if (!receiverRegistered) return;
        try {
            activity.unregisterReceiver(downloadReceiver);
        } catch (Exception ignored) {
            // Already unregistered or the activity is being destroyed.
        }
        receiverRegistered = false;
        downloadReceiver = null;
    }

    private void onApkDownloaded(long completedId) {
        downloadId = -1;
        unregisterDownloadReceiver();
        String apkUrl = pendingApkUrl;
        pendingApkUrl = null;

        DownloadManager manager = (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) {
            openInBrowser(apkUrl);
            return;
        }

        try (Cursor cursor = manager.query(
                new DownloadManager.Query().setFilterById(completedId))) {
            if (cursor == null || !cursor.moveToFirst()) {
                openInBrowser(apkUrl);
                return;
            }

            int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            if (status != DownloadManager.STATUS_SUCCESSFUL) {
                openInBrowser(apkUrl);
                return;
            }

            int localUriColumn = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI);
            if (localUriColumn < 0) {
                openInBrowser(apkUrl);
                return;
            }
            String localUri = cursor.getString(localUriColumn);
            if (localUri == null) {
                openInBrowser(apkUrl);
                return;
            }

            Uri downloadedUri = Uri.parse(localUri);
            if (!"file".equals(downloadedUri.getScheme()) || downloadedUri.getPath() == null) {
                openInBrowser(apkUrl);
                return;
            }

            File apkFile = new File(downloadedUri.getPath());
            if (!apkFile.exists()) {
                openInBrowser(apkUrl);
                return;
            }

            Uri apkUri = FileProvider.getUriForFile(
                    activity,
                    activity.getPackageName() + ".fileprovider",
                    apkFile);
            installApk(apkUri);
        } catch (Exception ignored) {
            // If the system installer cannot be opened, leave a browser fallback.
            openInBrowser(apkUrl);
        }
    }

    private void installApk(Uri apkUri) {
        Intent installIntent = new Intent(Intent.ACTION_INSTALL_PACKAGE);
        installIntent.setDataAndType(apkUri, APK_MIME_TYPE);
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        activity.startActivity(installIntent);
    }

    private void openInBrowser(String url) {
        if (url == null || url.isEmpty()) return;
        try {
            Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            activity.startActivity(browserIntent);
        } catch (Exception ignored) {
            // There may be no browser installed; do not crash the app.
        }
    }

    /** Releases the worker and any receiver owned by this activity. */
    public void destroy() {
        destroyed = true;
        Call call = currentCall;
        if (call != null) call.cancel();
        networkExecutor.shutdownNow();
        mainHandler.removeCallbacksAndMessages(null);
        if (updateDialog != null) {
            updateDialog.dismiss();
            updateDialog = null;
        }
        unregisterDownloadReceiver();
        downloadId = -1;
        pendingApkUrl = null;
    }

    /**
     * Compares supported release tags with the installed BuildConfig version.
     * Package-private to allow local unit tests without a device.
     */
    static boolean isNewerRelease(
            String tagName, int installedVersionCode, String installedVersionName) {
        if (tagName == null || installedVersionName == null) return false;
        String tag = tagName.trim();
        if (tag.isEmpty()) return false;

        Matcher numeric = NUMERIC_TAG.matcher(tag);
        if (numeric.matches()) {
            Long releaseCode = parseLong(numeric.group(1));
            return releaseCode != null && releaseCode > installedVersionCode;
        }

        Matcher combined = COMBINED_TAG.matcher(tag);
        if (combined.matches()) {
            Long releaseCode = parseLong(combined.group(1));
            boolean newerCode = releaseCode != null && releaseCode > installedVersionCode;
            boolean newerName = compareSemanticVersions(combined.group(2), installedVersionName) > 0;
            return newerCode || newerName;
        }

        Matcher semantic = SEMANTIC_TAG.matcher(tag);
        if (semantic.matches()) {
            int comparison = compareSemanticVersions(semantic.group(1), installedVersionName);
            if (comparison != 0) return comparison > 0;

            // A tag such as v3.1.0+42 can carry a versionCode build number.
            Matcher buildCode = BUILD_CODE_TAG.matcher(tag);
            if (buildCode.matches()) {
                Long releaseCode = parseLong(buildCode.group(1));
                return releaseCode != null && releaseCode > installedVersionCode;
            }
        }
        return false;
    }

    private static Long parseLong(String value) {
        try {
            return Long.valueOf(value);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private static int compareSemanticVersions(String left, String right) {
        int[] leftParts = parseSemanticVersion(left);
        int[] rightParts = parseSemanticVersion(right);
        if (leftParts == null || rightParts == null) return 0;

        int length = Math.max(leftParts.length, rightParts.length);
        for (int i = 0; i < length; i++) {
            int leftPart = i < leftParts.length ? leftParts[i] : 0;
            int rightPart = i < rightParts.length ? rightParts[i] : 0;
            if (leftPart != rightPart) return leftPart < rightPart ? -1 : 1;
        }
        return 0;
    }

    private static int[] parseSemanticVersion(String value) {
        if (value == null) return null;
        String version = value.trim();
        if (version.startsWith("v") || version.startsWith("V")) {
            version = version.substring(1);
        }
        int suffix = version.indexOf('-');
        if (suffix >= 0) version = version.substring(0, suffix);
        int build = version.indexOf('+');
        if (build >= 0) version = version.substring(0, build);
        if (version.isEmpty()) return null;

        String[] parts = version.split("\\.");
        int[] result = new int[parts.length];
        try {
            for (int i = 0; i < parts.length; i++) {
                result[i] = Integer.parseInt(parts[i]);
            }
        } catch (NumberFormatException ignored) {
            return null;
        }
        return result;
    }

    private static final class ReleaseInfo {
        final String tagName;
        final String notes;
        final String apkUrl;

        ReleaseInfo(String tagName, String notes, String apkUrl) {
            this.tagName = tagName;
            this.notes = notes;
            this.apkUrl = apkUrl;
        }
    }
}
