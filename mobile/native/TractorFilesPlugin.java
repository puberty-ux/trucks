package af.tractorparts.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.OpenableColumns;
import android.webkit.WebView;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Lets Tractor Parts save backups where the owner chooses (phone storage, SD card,
 * USB drive, Google Drive...) using Android's own file pickers, and print the
 * designed receipt through Android's print screen (any installed print service,
 * e.g. a Bluetooth or Wi-Fi receipt printer's app).
 */
@CapacitorPlugin(name = "TractorFiles")
public class TractorFilesPlugin extends Plugin {

    private static final int RW = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;

    // ---- choose a folder ----
    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(RW | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        startActivityForResult(call, i, "pickFolderResult");
    }

    @ActivityCallback
    private void pickFolderResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            call.reject("cancelled", "cancelled");
            return;
        }
        Uri tree = data.getData();
        try {
            getContext().getContentResolver().takePersistableUriPermission(tree, RW);
        } catch (Exception e) {
            // Some places can't be remembered; the folder still works until the app is closed.
        }
        JSObject r = new JSObject();
        r.put("uri", tree.toString());
        r.put("label", label(tree));
        call.resolve(r);
    }

    private static String label(Uri tree) {
        String id = DocumentsContract.getTreeDocumentId(tree);
        if (id == null) return tree.toString();
        if (id.startsWith("primary:")) return "Phone storage/" + id.substring(8);
        int c = id.indexOf(':');
        return c >= 0 ? "SD card/" + id.substring(c + 1) : id;
    }

    // ---- read and write inside the chosen folder ----
    private Uri folderDoc(Uri tree, String sub, boolean create) throws Exception {
        ContentResolver cr = getContext().getContentResolver();
        String rootId = DocumentsContract.getTreeDocumentId(tree);
        Uri root = DocumentsContract.buildDocumentUriUsingTree(tree, rootId);
        if (sub == null || sub.isEmpty()) return root;
        Uri found = child(tree, rootId, sub);
        if (found != null) return found;
        if (!create) return null;
        Uri made = DocumentsContract.createDocument(cr, root, Document.MIME_TYPE_DIR, sub);
        if (made == null) throw new Exception("Couldn't create the folder " + sub);
        return made;
    }

    private Uri child(Uri tree, String parentId, String name) {
        Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parentId);
        String[] cols = { Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME };
        try (Cursor c = getContext().getContentResolver().query(kids, cols, null, null, null)) {
            if (c == null) return null;
            while (c.moveToNext()) {
                if (name.equals(c.getString(1))) return DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0));
            }
        }
        return null;
    }

    private static void writeText(ContentResolver cr, Uri file, String text) throws Exception {
        OutputStream os;
        try {
            os = cr.openOutputStream(file, "wt");
        } catch (Exception e) {
            os = cr.openOutputStream(file, "w");
        }
        if (os == null) throw new Exception("Couldn't open the file for writing");
        try {
            os.write(text.getBytes(StandardCharsets.UTF_8));
            os.flush();
        } finally {
            os.close();
        }
    }

    private static String readText(ContentResolver cr, Uri file) throws Exception {
        InputStream in = cr.openInputStream(file);
        if (in == null) throw new Exception("Couldn't open the file");
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } finally {
            in.close();
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        try {
            ContentResolver cr = getContext().getContentResolver();
            Uri tree = Uri.parse(call.getString("tree"));
            String name = call.getString("name");
            Uri dir = folderDoc(tree, call.getString("folder", ""), true);
            Uri file = child(tree, DocumentsContract.getDocumentId(dir), name);
            if (file == null) file = DocumentsContract.createDocument(cr, dir, call.getString("mime", "application/octet-stream"), name);
            if (file == null) throw new Exception("Couldn't create " + name);
            writeText(cr, file, call.getString("data", ""));
            JSObject r = new JSObject();
            r.put("uri", file.toString());
            call.resolve(r);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "write_failed", e);
        }
    }

    @PluginMethod
    public void list(PluginCall call) {
        JSArray files = new JSArray();
        try {
            Uri tree = Uri.parse(call.getString("tree"));
            Uri dir = folderDoc(tree, call.getString("folder", ""), false);
            if (dir != null) {
                Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getDocumentId(dir));
                String[] cols = { Document.COLUMN_DISPLAY_NAME, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED, Document.COLUMN_MIME_TYPE };
                try (Cursor c = getContext().getContentResolver().query(kids, cols, null, null, null)) {
                    while (c != null && c.moveToNext()) {
                        if (Document.MIME_TYPE_DIR.equals(c.getString(3))) continue;
                        JSObject f = new JSObject();
                        f.put("name", c.getString(0));
                        f.put("size", c.isNull(1) ? 0 : c.getLong(1));
                        f.put("mtime", c.isNull(2) ? 0 : c.getLong(2));
                        files.put(f);
                    }
                }
            }
            JSObject r = new JSObject();
            r.put("files", files);
            call.resolve(r);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "list_failed", e);
        }
    }

    @PluginMethod
    public void read(PluginCall call) {
        try {
            Uri tree = Uri.parse(call.getString("tree"));
            Uri dir = folderDoc(tree, call.getString("folder", ""), false);
            Uri file = dir == null ? null : child(tree, DocumentsContract.getDocumentId(dir), call.getString("name"));
            if (file == null) throw new Exception("File not found");
            JSObject r = new JSObject();
            r.put("data", readText(getContext().getContentResolver(), file));
            call.resolve(r);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "read_failed", e);
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        try {
            Uri tree = Uri.parse(call.getString("tree"));
            Uri dir = folderDoc(tree, call.getString("folder", ""), false);
            Uri file = dir == null ? null : child(tree, DocumentsContract.getDocumentId(dir), call.getString("name"));
            if (file != null) DocumentsContract.deleteDocument(getContext().getContentResolver(), file);
            call.resolve();
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "remove_failed", e);
        }
    }

    // ---- "Save a copy to…" ----
    @PluginMethod
    public void saveAs(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(call.getString("mime", "application/octet-stream"));
        i.putExtra(Intent.EXTRA_TITLE, call.getString("name", "parts.txt"));
        startActivityForResult(call, i, "saveAsResult");
    }

    @ActivityCallback
    private void saveAsResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            call.reject("cancelled", "cancelled");
            return;
        }
        try {
            writeText(getContext().getContentResolver(), data.getData(), call.getString("data", ""));
            JSObject r = new JSObject();
            r.put("uri", data.getData().toString());
            call.resolve(r);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "write_failed", e);
        }
    }

    // ---- "Restore from a file…": any file, from anywhere ----
    @PluginMethod
    public void openFile(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        startActivityForResult(call, i, "openFileResult");
    }

    @ActivityCallback
    private void openFileResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            call.reject("cancelled", "cancelled");
            return;
        }
        Uri uri = data.getData();
        try {
            ContentResolver cr = getContext().getContentResolver();
            String name = "";
            try (Cursor c = cr.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                if (c != null && c.moveToFirst()) name = c.getString(0);
            }
            JSObject r = new JSObject();
            r.put("name", name);
            r.put("data", readText(cr, uri));
            call.resolve(r);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "read_failed", e);
        }
    }

    // ---- print the receipt shown in #print-area (the page's print styles hide everything else) ----
    @PluginMethod
    public void print(PluginCall call) {
        final String name = call.getString("name", "Tractor Parts");
        final int w = Math.max(40, Math.min(120, call.getInt("widthMm", 80)));
        final int h = Math.max(40, Math.min(2000, call.getInt("heightMm", 200)));
        getActivity().runOnUiThread(() -> {
            try {
                PrintManager pm = (PrintManager) getContext().getSystemService(Context.PRINT_SERVICE);
                WebView wv = getBridge().getWebView();
                PrintDocumentAdapter adapter = wv.createPrintDocumentAdapter(name);
                int mw = Math.round(w * 1000f / 25.4f), mh = Math.round(h * 1000f / 25.4f);
                PrintAttributes attrs = new PrintAttributes.Builder()
                    .setMediaSize(new PrintAttributes.MediaSize("tp_" + w + "_" + h, w + " mm receipt", mw, mh))
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build();
                pm.print(name, adapter, attrs);
                call.resolve();
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()), "print_failed", e);
            }
        });
    }
}
