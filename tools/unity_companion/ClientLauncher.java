package studio.northline.wefire;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;

public final class ClientLauncher extends Activity {
    private static final String ORIGINAL_PACKAGE = "com.tencent.WeFire";
    private static final String APK = "WeFire-Original-4.34.0.apk";
    private static final String ORIGINAL_HASH = "5d10f8e52b70932aa155e127cc70c0bf98965e7fb477c8a5a90287b477ddaee2";
    private static final int SAVE_ORIGINAL = 1;
    private Button openGame;
    private Button saveGame;
    private TextView status;
    private boolean saving;
    private String message;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        LinearLayout content = new LinearLayout(this);
        int padding = Math.round(24 * getResources().getDisplayMetrics().density);
        content.setPadding(padding, padding, padding, padding);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = new TextView(this);
        title.setText("全民突击 · WeFire");
        title.setTextSize(28);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        content.addView(title);
        status = new TextView(this);
        status.setPadding(0, padding / 2, 0, padding);
        status.setTextSize(16);
        content.addView(status);
        openGame = button(content, "Open 全民突击", view -> openOriginal());
        button(content, "Play Breakwater offline", view -> startActivity(
                new Intent(this, studio.northline.breakwater.MainActivity.class)));
        saveGame = button(content, "Save original APK", view -> chooseDestination());
        scroll.addView(content);
        setContentView(scroll);
        if (state != null) {
            message = state.getBoolean("copyPending") ? "The export was interrupted. Save a fresh copy before installing." :
                    state.getString("message");
        }
    }

    private Button button(LinearLayout parent, String label, View.OnClickListener listener) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setText(label);
        button.setOnClickListener(listener);
        parent.addView(button);
        return button;
    }

    @Override protected void onResume() {
        super.onResume();
        refresh();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putBoolean("copyPending", saving);
        state.putString("message", message);
    }

    private Intent originalIntent() {
        return getPackageManager().getLaunchIntentForPackage(ORIGINAL_PACKAGE);
    }

    private void refresh() {
        boolean installed = originalIntent() != null;
        openGame.setEnabled(installed && !saving);
        saveGame.setEnabled(!saving);
        status.setText(message != null ? message : installed
                ? "The original client is installed. Open it for Unity gameplay, or play the separate offline campaign."
                : "To play the original game, save its APK to Downloads, install it, then return here. Breakwater is ready to play offline.");
    }

    private void openOriginal() {
        try {
            Intent intent = originalIntent();
            if (intent == null) throw new ActivityNotFoundException();
            startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException e) {
            message = "Android could not open the original game. You can save its signed APK below.";
            refresh();
        }
    }

    private void chooseDestination() {
        Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/vnd.android.package-archive").putExtra(Intent.EXTRA_TITLE, APK);
        try {
            startActivityForResult(save, SAVE_ORIGINAL);
        } catch (ActivityNotFoundException e) {
            message = "Enable Android's Files app to choose where to save the APK.";
            refresh();
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != SAVE_ORIGINAL || result != RESULT_OK || data == null || data.getData() == null || saving) return;
        Uri destination = data.getData();
        saving = true;
        message = "Saving the original APK…";
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        refresh();
        new Thread(() -> {
            String outcome;
            try {
                copyOriginal(destination);
                outcome = "Saved the original APK. Open the saved file to install it, then return here.";
            } catch (IOException | SecurityException e) {
                outcome = "The export did not finish. Choose a destination with at least 700 MiB free and save a fresh copy.";
            }
            final String resultText = outcome;
            runOnUiThread(() -> {
                saving = false;
                message = resultText;
                if (!isDestroyed()) {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    refresh();
                }
            });
        }, "WeFire-APK-export").start();
    }

    private void copyOriginal(Uri destination) throws IOException {
        MessageDigest checksum;
        try {
            checksum = MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
        try (InputStream input = getAssets().open(APK);
             OutputStream output = getContentResolver().openOutputStream(destination, "wt")) {
            if (output == null) throw new IOException("Destination unavailable");
            byte[] buffer = new byte[256 * 1024];
            for (int count; (count = input.read(buffer)) != -1;) {
                output.write(buffer, 0, count);
                checksum.update(buffer, 0, count);
            }
        }
        StringBuilder hash = new StringBuilder();
        for (byte value : checksum.digest()) hash.append(String.format(Locale.ROOT, "%02x", value & 255));
        if (!ORIGINAL_HASH.contentEquals(hash)) throw new IOException("Incomplete APK");
    }
}
