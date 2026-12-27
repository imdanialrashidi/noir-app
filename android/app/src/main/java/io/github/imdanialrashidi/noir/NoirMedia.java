package io.github.imdanialrashidi.noir;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia;
import androidx.core.content.FileProvider;
import com.getcapacitor.*;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.nio.file.Files;

@CapacitorPlugin(name = "NoirMedia")
public class NoirMedia extends Plugin {
    @PluginMethod public void minimize(PluginCall call) {
        getActivity().runOnUiThread(() -> getActivity().moveTaskToBack(true));
        call.resolve();
    }

    @PluginMethod public void pick(PluginCall call) {
        var request = new PickVisualMediaRequest.Builder().setMediaType(PickVisualMedia.ImageOnly.INSTANCE).build();
        try {
            startActivityForResult(call, new PickVisualMedia().createIntent(getContext(), request), "picked");
        } catch (Exception e) {
            call.reject("Cannot start the photo picker.", e);
        }
    }

    @ActivityCallback private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent intent = result.getData();
        Uri uri = result.getResultCode() == Activity.RESULT_OK && intent != null ? intent.getData() : null;
        if (result.getResultCode() == Activity.RESULT_OK && (uri == null || !"content".equals(uri.getScheme()))) {
            call.reject("Cannot open this photo. Try another local file.");
            return;
        }
        JSObject data = new JSObject();
        data.put("uri", uri != null && "content".equals(uri.getScheme()) ? uri.toString() : "");
        call.resolve(data);
    }

    private File staging() {
        return new File(getContext().getCacheDir(), "noir-export.tmp");
    }

    @Override public void load() {
        // A killed process cannot resume a partial export.
        cleanup(false);
    }

    private boolean cleanup(boolean all) {
        File temp = staging();
        boolean clean = !temp.exists() || temp.delete();
        File dir = new File(getContext().getCacheDir(), "exports");
        if (!dir.exists()) return clean;
        File[] files = dir.listFiles();
        if (files == null) return false;
        long cutoff = System.currentTimeMillis() - 86400000L;
        for (File file : files) {
            if ((all || file.lastModified() < cutoff) && !file.delete()) clean = false;
        }
        return clean;
    }

    @PluginMethod public void discard(PluginCall call) {
        if (cleanup(call.getBoolean("all", false))) call.resolve();
        else call.reject("Cannot remove temporary exports. Try again.");
    }

    @PluginMethod public void append(PluginCall call) {
        try (RandomAccessFile stream = new RandomAccessFile(staging(), "rw")) {
            int offset = call.getInt("offset", -1);
            if (offset == 0) stream.setLength(0);
            if (stream.length() != offset) throw new IOException("Incomplete export");
            stream.seek(offset);
            stream.write(Base64.decode(call.getString("data"), Base64.DEFAULT));
        } catch (Exception e) {
            staging().delete();
            call.reject("Could not prepare image. Check free space.", e);
            return;
        }
        call.resolve();
    }

    @PluginMethod public void finish(PluginCall call) {
        String name = call.getString("name", "").replaceAll("[^a-zA-Z0-9._-]", "_");
        String mime = call.getString("mime", "");
        try {
            int size = call.getInt("size", -1);
            if (size <= 0 || staging().length() != size) throw new IOException("Incomplete export");
            boolean sharing = call.getBoolean("share", false);
            boolean recipe = sharing && mime.equals("application/json");
            if ((!recipe && !mime.matches("image/(jpeg|png|webp)")) || !name.matches("[^.].*")) {
                throw new IOException("Invalid image");
            }
            if (sharing) share(call, name, mime);
            else {
                save(name, mime, size);
                call.resolve();
            }
        } catch (Exception e) {
            call.reject("Cannot export image. Check free space and retry.", e);
        } finally {
            staging().delete();
        }
    }

    private void save(String name, String mime, int size) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
        values.put(MediaStore.Images.Media.MIME_TYPE, mime);
        values.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/NOIR");
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
        if (uri == null) throw new IOException("Gallery unavailable");
        boolean published = false;
        try {
            try (OutputStream output = resolver.openOutputStream(uri)) {
                if (output == null) throw new IOException("Storage unavailable");
                if (Files.copy(staging().toPath(), output) != size) throw new IOException("Incomplete export");
            }
            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            if (resolver.update(uri, values, null, null) != 1) throw new IOException("Gallery unavailable");
            published = true;
        } finally {
            if (!published) resolver.delete(uri, null, null);
        }
    }

    private void share(PluginCall call, String name, String mime) throws IOException {
        File dir = new File(getContext().getCacheDir(), "exports");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cache unavailable");
        File file = new File(dir, System.currentTimeMillis() + "-" + name);
        Files.move(staging().toPath(), file.toPath());
        getActivity().runOnUiThread(() -> {
            try {
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
                Intent send = new Intent(Intent.ACTION_SEND).setType(mime)
                    .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().startActivity(Intent.createChooser(send, null));
                call.resolve();
            } catch (Exception e) {
                file.delete();
                call.reject("Sharing unavailable. Try a different app.", e);
            }
        });
    }
}
