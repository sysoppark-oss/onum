package org.onum.player;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.Size;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** 휴대폰 안의 음악을 MediaStore에서 찾아 온다. 파일은 기기 밖으로 보내지 않는다. */
@CapacitorPlugin(
    name = "MusicScan",
    permissions = {
        @Permission(alias = "audio", strings = { Manifest.permission.READ_MEDIA_AUDIO }),
        @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE }),
        @Permission(alias = "notify", strings = { Manifest.permission.POST_NOTIFICATIONS }),
        @Permission(alias = "nearby", strings = { Manifest.permission.BLUETOOTH_CONNECT })
    }
)
public class MusicScanPlugin extends Plugin {

    static MusicScanPlugin inst; // 앱이 열려 있는 동안만(위젯·알림 버튼을 화면에 넘길 곳)

    /** 알림·잠금 화면·차 버튼 → 화면(JS) */
    static void emit(String action) {
        MusicScanPlugin p = inst;
        if (p == null) return;
        JSObject o = new JSObject();
        o.put("action", action);
        p.notifyListeners("mediaAction", o, true);
    }

    static void emitSeek(long ms) {
        MusicScanPlugin p = inst;
        if (p == null) return;
        JSObject o = new JSObject();
        o.put("action", "seek");
        o.put("pos", ms / 1000.0);
        p.notifyListeners("mediaAction", o, true);
    }

    private AudioDeviceCallback deviceCallback;
    // 휴대폰 음악 목록이 바뀌면(새 곡을 받음·지움) 화면에 알려 준다
    private android.database.ContentObserver libObserver;
    private final Handler libHandler = new Handler(Looper.getMainLooper());
    private final Runnable libNotify = () -> notifyListeners("libraryChanged", new JSObject());
    // 휴대폰이 길이를 아직 모르는 곡의 길이(경로|크기 → ms). 한 번 잰 것은 다시 재지 않는다.
    private static final java.util.Map<String, Long> durCache = new java.util.concurrent.ConcurrentHashMap<>();
    private BroadcastReceiver volumeReceiver;

    @Override
    public void load() {
        inst = this;
        NowWidget.update(getContext()); // 위젯 버튼을 「화면에 넘기기」로
        // 예전 판에서 받아 둔 가사 맞추기 AI 모델(약 160MB)은 이제 쓰지 않으니 지운다.
        // 노래연습 모델(htdemucs.onnx)과 내려받는 중인 파일은 남긴다.
        new Thread(() -> {
            java.io.File d = new java.io.File(getContext().getFilesDir(), "ai");
            java.io.File[] fs = d.listFiles();
            if (fs != null) for (java.io.File f : fs) {
                String n = f.getName();
                if (n.equals("htdemucs.onnx") || n.equals("htdemucs.onnx.part")) continue;
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }).start();
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        deviceCallback = new AudioDeviceCallback() {
            @Override
            public void onAudioDevicesAdded(AudioDeviceInfo[] added) {
                notifyListeners("outputChanged", currentOutput());
            }

            @Override
            public void onAudioDevicesRemoved(AudioDeviceInfo[] removed) {
                notifyListeners("outputChanged", currentOutput());
            }
        };
        am.registerAudioDeviceCallback(deviceCallback, new Handler(Looper.getMainLooper()));

        // 휴대폰 옆 음량 버튼을 누르면 화면에도 알려 준다
        volumeReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                notifyListeners("volumeChanged", currentVolume());
            }
        };
        ContextCompat.registerReceiver(
            getContext(),
            volumeReceiver,
            new IntentFilter("android.media.VOLUME_CHANGED_ACTION"),
            ContextCompat.RECEIVER_EXPORTED
        );
        // 받는 중에는 여러 번 바뀌므로 2초 조용해진 뒤 한 번만 알린다
        libObserver = new android.database.ContentObserver(libHandler) {
            @Override
            public void onChange(boolean self) {
                libHandler.removeCallbacks(libNotify);
                libHandler.postDelayed(libNotify, 2000);
            }
        };
        try {
            getContext().getContentResolver().registerContentObserver(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, true, libObserver);
        } catch (Exception ignored) {
            libObserver = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (inst == this) inst = null;
        NowWidget.update(getContext()); // 앱이 닫히면 위젯 버튼은 「앱 열기」로
        if (volumeReceiver != null) {
            try { getContext().unregisterReceiver(volumeReceiver); } catch (Exception ignored) {}
        }
        if (deviceCallback != null) {
            AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            am.unregisterAudioDeviceCallback(deviceCallback);
        }
        libHandler.removeCallbacks(libNotify);
        if (libObserver != null) {
            try { getContext().getContentResolver().unregisterContentObserver(libObserver); } catch (Exception ignored) {}
        }
    }

    /** 블루투스 기기가 차 오디오인지(차·핸즈프리 분류). 알 수 없으면 null */
    @android.annotation.SuppressLint("MissingPermission")
    private Boolean isCar(AudioDeviceInfo d) {
        if (Build.VERSION.SDK_INT < 28) return null;
        if (Build.VERSION.SDK_INT >= 31 && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_CONNECT)
            != android.content.pm.PackageManager.PERMISSION_GRANTED) return null;
        try {
            String addr = d.getAddress();
            if (addr == null || addr.isEmpty()) return null;
            android.bluetooth.BluetoothManager bm = (android.bluetooth.BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
            android.bluetooth.BluetoothAdapter ad = bm != null ? bm.getAdapter() : null;
            if (ad == null) return null;
            android.bluetooth.BluetoothClass c = ad.getRemoteDevice(addr).getBluetoothClass();
            if (c == null) return null;
            int k = c.getDeviceClass();
            return k == android.bluetooth.BluetoothClass.Device.AUDIO_VIDEO_CAR_AUDIO
                || k == android.bluetooth.BluetoothClass.Device.AUDIO_VIDEO_HANDSFREE;
        } catch (Exception e) {
            return null;
        }
    }

    /** "근처 기기" 권한을 묻는다(차 오디오인지 알아보려고). 답한 뒤 소리 나가는 곳을 다시 알려 준다 */
    @PluginMethod
    public void askNearby(PluginCall call) {
        if (Build.VERSION.SDK_INT < 31 || getPermissionState("nearby") == PermissionState.GRANTED) {
            call.resolve(currentOutput());
            return;
        }
        requestPermissionForAlias("nearby", call, "nearbyCallback");
    }

    @PermissionCallback
    private void nearbyCallback(PluginCall call) {
        JSObject o = currentOutput();
        notifyListeners("outputChanged", o);
        call.resolve(o);
    }

    /** 소리가 나가는 곳: 블루투스 > 유선 이어폰 > 휴대폰 스피커 */
    private JSObject currentOutput() {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        String kind = "speaker";
        String name = null;
        Boolean car = null;
        for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            int t = d.getType();
            if (t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                || t == AudioDeviceInfo.TYPE_BLE_HEADSET
                || t == AudioDeviceInfo.TYPE_BLE_SPEAKER
                || t == AudioDeviceInfo.TYPE_HEARING_AID) {
                kind = "bluetooth";
                CharSequence n = d.getProductName();
                if (n != null) name = n.toString();
                car = isCar(d);
                break;
            }
            if (t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                || t == AudioDeviceInfo.TYPE_WIRED_HEADSET
                || t == AudioDeviceInfo.TYPE_USB_HEADSET) {
                kind = "wired";
            }
        }
        JSObject o = new JSObject();
        o.put("kind", kind);
        if (name != null) o.put("name", name);
        if (car != null) o.put("car", car.booleanValue());
        return o;
    }

    private JSObject currentVolume() {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        JSObject o = new JSObject();
        o.put("value", am.getStreamVolume(AudioManager.STREAM_MUSIC));
        o.put("max", am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        return o;
    }

    @PluginMethod
    public void volume(PluginCall call) {
        call.resolve(currentVolume());
    }

    /** 미디어 음량을 바꾼다. 화면에 우리 표시가 있으니 시스템 음량 창은 띄우지 않는다. */
    @PluginMethod
    public void setVolume(PluginCall call) {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        int v = Math.max(0, Math.min(max, call.getInt("value", 0)));
        try {
            am.setStreamVolume(AudioManager.STREAM_MUSIC, v, 0);
            call.resolve(currentVolume());
        } catch (SecurityException e) {
            call.reject("volume_blocked", e);
        }
    }

    /** 배터리 최적화에서 빠져 있는지(빠져 있어야 화면이 꺼져도 오래 재생된다) */
    @PluginMethod
    public void battery(PluginCall call) {
        android.os.PowerManager pm = (android.os.PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        JSObject o = new JSObject();
        o.put("free", pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        o.put("maker", Build.MANUFACTURER == null ? "" : Build.MANUFACTURER.toLowerCase());
        call.resolve(o);
    }

    /** "배터리 사용량 최적화 중지" 묻는 창을 띄운다. 막히면 앱 정보 화면을 연다. */
    @PluginMethod
    public void askBattery(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent i = new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            i.setData(Uri.parse("package:" + ctx.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
        } catch (Exception e) {
            try {
                Intent i = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                i.setData(Uri.parse("package:" + ctx.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(i);
            } catch (Exception ignored) {}
        }
        call.resolve();
    }

    /** 앱 정보 화면(삼성: 배터리 › 제한 없음을 여기서 고른다) */
    @PluginMethod
    public void appSettings(PluginCall call) {
        try {
            Intent i = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            i.setData(Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception ignored) {}
        call.resolve();
    }

    /**
     * 가사를 .lrc 파일로 곡 옆에 저장: 휴대폰의 「저장 위치 고르기」 창을 곡이 있는 폴더에서 연다.
     * 사용자가 「저장」을 누른 자리에만 쓴다(앱이 저장소 전체를 쓸 권한은 없다).
     */
    @PluginMethod
    public void saveLrc(PluginCall call) {
        String name = call.getString("name", "lyrics.lrc");
        String path = call.getString("path");
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("application/octet-stream"); // text/plain이면 .txt가 붙는 폰이 있다
        i.putExtra(Intent.EXTRA_TITLE, name);
        if (Build.VERSION.SDK_INT >= 26 && path != null) {
            String root = Environment.getExternalStorageDirectory().getAbsolutePath() + "/";
            int cut = path.lastIndexOf('/');
            if (path.startsWith(root) && cut > root.length()) {
                String rel = path.substring(root.length(), cut);
                i.putExtra(android.provider.DocumentsContract.EXTRA_INITIAL_URI,
                    android.provider.DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:" + rel));
            }
        }
        try { startActivityForResult(call, i, "lrcSaved"); } catch (Exception e) { call.reject("no_picker"); }
    }

    @ActivityCallback
    private void lrcSaved(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri u = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != android.app.Activity.RESULT_OK || u == null) { JSObject o = new JSObject(); o.put("saved", false); call.resolve(o); return; }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(u, "wt")) {
            out.write(call.getString("text", "").getBytes(java.nio.charset.StandardCharsets.UTF_8));
            JSObject o = new JSObject(); o.put("saved", true); call.resolve(o);
        } catch (Exception e) { call.reject("write_failed"); }
    }

    /* ───────── 폴더·파일 골라서 추가(SAF) ─────────
       앱이 저장소 전체를 읽는 대신, 사용자가 고른 폴더·파일만 읽을 권한을 받아 가져온다.
       가져온 곡의 정보는 화면(JS)이 onum.picked에 저장하고, 재생은 content:// 주소로 한다. */

    private static final int MAX_PICK = 2000;
    /** 파일 고르기로 한 번에 가져올 수 있는 수. 파일마다 영구 권한을 받아 안드로이드 권한 한도(128/512개)를 넘기 쉬워 막는다 */
    private static final int MAX_PICK_FILES = 50;

    /** 「폴더 고르기」 창을 연다. start(전에 고른 폴더의 트리 주소)가 있으면 그곳에서 연다(처음에는 Music) */
    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        if (Build.VERSION.SDK_INT >= 26) {
            Uri init = null;
            String start = call.getString("start");
            if (start != null && !start.isEmpty()) {
                try {
                    Uri tree = Uri.parse(start);
                    init = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
                } catch (Exception ignored) { }
            }
            if (init == null) {
                try {
                    init = DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Music");
                } catch (Exception ignored) { }
            }
            try {
                if (init != null) i.putExtra(DocumentsContract.EXTRA_INITIAL_URI, init);
            } catch (Exception ignored) { }
        }
        try { startActivityForResult(call, i, "folderPicked"); } catch (Exception e) { call.reject("no_picker"); }
    }

    /** 「파일 고르기」 창을 연다(여러 개 고를 수 있다) */
    @PluginMethod
    public void pickFiles(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
            "audio/mpeg", "audio/mp4", "audio/flac", "audio/x-flac", "audio/wav", "audio/x-wav",
            "audio/ogg", "application/ogg", "audio/aac", "audio/x-aac", "audio/opus", "audio/webm"
        });
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try { startActivityForResult(call, i, "filesPicked"); } catch (Exception e) { call.reject("no_picker"); }
    }

    @ActivityCallback
    private void folderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        Uri tree = data == null ? null : data.getData();
        JSObject ret = new JSObject();
        ret.put("tracks", new JSArray());
        if (result.getResultCode() != android.app.Activity.RESULT_OK || tree == null) {
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }
        try {
            getContext().getContentResolver().takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception e) {
            android.util.Log.w("OnumScan", "폴더 권한 유지 실패", e);
        }
        final int minMs = call.getInt("minMs", 30000);
        new Thread(() -> {
            try {
                JSObject r = listTree(tree, minMs);
                r.put("tree", tree.toString());
                r.put("cancelled", false);
                call.resolve(r);
            } catch (Exception e) {
                call.reject("saf_failed", e);
            }
        }).start();
    }

    @ActivityCallback
    private void filesPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        java.util.ArrayList<Uri> uris = new java.util.ArrayList<>();
        if (result.getResultCode() == android.app.Activity.RESULT_OK && data != null) {
            ClipData cd = data.getClipData();
            if (cd != null) {
                for (int i = 0; i < cd.getItemCount(); i++) {
                    Uri u = cd.getItemAt(i).getUri();
                    if (u != null) uris.add(u);
                }
            } else if (data.getData() != null) {
                uris.add(data.getData());
            }
        }
        JSObject ret = new JSObject();
        JSArray out = new JSArray();
        ret.put("tracks", out);
        if (uris.isEmpty()) { ret.put("cancelled", true); call.resolve(ret); return; }
        if (uris.size() > MAX_PICK_FILES) {
            // 권한을 하나도 받지 않고 돌려보낸다(많이 고르면 폴더로 가져오라고 안내)
            ret.put("tooMany", true);
            ret.put("cancelled", false);
            call.resolve(ret);
            return;
        }
        final int minMs = call.getInt("minMs", 30000);
        new Thread(() -> {
            ContentResolver cr = getContext().getContentResolver();
            try {
                for (Uri u : uris) {
                    try {
                        cr.takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    } catch (Exception ignored) { }
                    String name = null;
                    long size = 0;
                    try (Cursor c = cr.query(u, new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
                        if (c != null && c.moveToFirst()) {
                            name = c.getString(0);
                            if (!c.isNull(1)) size = c.getLong(1);
                        }
                    } catch (Exception ignored) { }
                    if (name == null || name.isEmpty()) {
                        String seg = u.getLastPathSegment();
                        name = seg == null ? "music" : seg.substring(seg.lastIndexOf('/') + 1);
                    }
                    String fp = folderFromDocUri(u);
                    String folder = fp.isEmpty() ? "" : fp.substring(fp.lastIndexOf('/') + 1);
                    JSObject o = pickedTrack(cr, u, name, size, fp, folder, minMs);
                    if (o != null) out.put(o);
                }
                ret.put("cancelled", false);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("saf_failed", e);
            }
        }).start();
    }

    /** 고른 폴더를 훑어 오디오 파일만 모은다 */
    private JSObject listTree(Uri tree, int minMs) throws Exception {
        ContentResolver cr = getContext().getContentResolver();
        String rootId = DocumentsContract.getTreeDocumentId(tree);
        String rootName = docName(cr, DocumentsContract.buildDocumentUriUsingTree(tree, rootId));
        if (rootName == null || rootName.isEmpty()) rootName = "폴더";
        JSArray out = new JSArray();
        int[] count = { 0 };
        long[] lastNotify = { 0 };
        notifyPickProgress(0, lastNotify, true);
        walkTree(cr, tree, rootId, rootName, "", 0, minMs, out, count, lastNotify);
        notifyPickProgress(count[0], lastNotify, true);
        JSObject r = new JSObject();
        r.put("name", rootName);
        r.put("tracks", out);
        r.put("truncated", count[0] >= MAX_PICK);
        return r;
    }

    /** 「○곡 찾는 중」 표시용: 큰 폴더를 훑는 동안 지금까지 찾은 곡 수를 화면에 보낸다 */
    private void notifyPickProgress(int found, long[] last, boolean force) {
        long now = System.currentTimeMillis();
        if (!force && now - last[0] < 250) return;
        last[0] = now;
        JSObject o = new JSObject();
        o.put("found", found);
        notifyListeners("pickProgress", o);
    }

    private void walkTree(ContentResolver cr, Uri tree, String parentId, String rootName, String rel, int depth, int minMs, JSArray out, int[] count, long[] lastNotify) {
        if (count[0] >= MAX_PICK || depth > 8) return;
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parentId);
        String[] cols = {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE
        };
        java.util.ArrayList<String[]> dirs = new java.util.ArrayList<>();
        try (Cursor c = cr.query(children, cols, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext() && count[0] < MAX_PICK) {
                notifyPickProgress(count[0], lastNotify, false);
                String docId = c.getString(0);
                String name = c.getString(1);
                String mime = c.getString(2);
                long size = c.isNull(3) ? 0 : c.getLong(3);
                if (docId == null) continue;
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    dirs.add(new String[]{ docId, name == null ? "" : name });
                } else if (isAudio(name, mime)) {
                    String folderPath = rel.isEmpty() ? rootName : rootName + "/" + rel;
                    String[] seg = folderPath.split("/");
                    String folder = seg.length > 0 ? seg[seg.length - 1] : "";
                    String display = name == null || name.isEmpty() ? "music" : name;
                    // 파일마다 태그를 읽느라 오래 걸릴 수 있다: 새 곡을 찾을 때마다 수를 알린다
                    JSObject o = pickedTrack(cr, DocumentsContract.buildDocumentUriUsingTree(tree, docId), display, size, folderPath, folder, minMs);
                    if (o != null) { out.put(o); count[0]++; notifyPickProgress(count[0], lastNotify, false); }
                }
            }
        } catch (Exception e) {
            android.util.Log.w("OnumScan", "walkTree 폴더 읽기 실패: " + rel, e);
        }
        for (String[] d : dirs) {
            if (count[0] >= MAX_PICK) return;
            String sub = rel.isEmpty() ? d[1] : rel + "/" + d[1];
            walkTree(cr, tree, d[0], rootName, sub, depth + 1, minMs, out, count, lastNotify);
        }
    }

    private static final java.util.regex.Pattern PICK_AUDIO =
        java.util.regex.Pattern.compile("(?i).+\\.(mp3|m4a|aac|flac|wav|ogg|opus|wma|amr)$");

    private static boolean isAudio(String name, String mime) {
        if (mime != null && mime.startsWith("audio/")) return true;
        if ("application/ogg".equals(mime) || "application/x-flac".equals(mime)) return true;
        return name != null && PICK_AUDIO.matcher(name).matches();
    }

    private String docName(ContentResolver cr, Uri docUri) {
        try (Cursor c = cr.query(docUri, new String[]{ DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception e) {
            android.util.Log.w("OnumScan", "docName 읽기 실패", e);
        }
        return null;
    }

    /** 파일 고르기에서 얻은 content:// 주소의 문서 번호(예: primary:Music/찬양/곡.mp3)에서 폴더 경로를 뽑는다 */
    private static String folderFromDocUri(Uri u) {
        String s = u.getLastPathSegment();
        if (s == null) return "";
        int colon = s.indexOf(':');
        if (colon < 0) return "";
        String path = s.substring(colon + 1);
        int cut = path.lastIndexOf('/');
        if (cut <= 0) return "";
        return path.substring(0, cut);
    }

    /** content:// 문서 하나의 정보(길이·제목·가수). 소리 파일로 읽을 수 없으면 null */
    private JSObject pickedTrack(ContentResolver cr, Uri docUri, String name, long size, String folderPath, String folder, int minMs) {
        long ms = 0;
        String title = null, artist = null;
        android.media.MediaMetadataRetriever m = new android.media.MediaMetadataRetriever();
        try {
            m.setDataSource(getContext(), docUri);
            String d = m.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (d != null) ms = Long.parseLong(d);
            title = m.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_TITLE);
            artist = m.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_ARTIST);
        } catch (Exception e) {
            // 소리가 아니거나 읽을 수 없는 파일
            return null;
        } finally {
            try { m.release(); } catch (Exception ignored) { }
        }
        if (ms > 0 && minMs > 0 && ms < minMs) return null;
        if (size <= 0) {
            try (android.content.res.AssetFileDescriptor afd = cr.openAssetFileDescriptor(docUri, "r")) {
                size = afd == null ? 0 : Math.max(0, afd.getLength());
            } catch (Exception ignored) { }
        }
        JSObject o = new JSObject();
        o.put("uri", docUri.toString());
        o.put("name", name);
        o.put("size", size);
        o.put("folder", folder);
        o.put("folderPath", folderPath);
        o.put("duration", ms / 1000.0);
        o.put("title", title == null ? "" : title);
        o.put("artist", artist == null ? "" : artist);
        o.put("added", System.currentTimeMillis() / 1000);
        return o;
    }

    /** 가져온 곡을 뺐을 때 그 파일의 읽기 권한을 내려놓는다 */
    @PluginMethod
    public void releaseUri(PluginCall call) {
        String s = call.getString("uri");
        if (s != null) {
            try {
                getContext().getContentResolver().releasePersistableUriPermission(Uri.parse(s), Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (Exception ignored) { }
        }
        call.resolve();
    }

    /** 새 시험판 내려받기 주소를 브라우저로 연다(앱이 직접 설치하지 않는다: Play 프로텍트가 설치 권한 앱을 막기 때문) */
    @PluginMethod
    public void openUrl(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) { call.reject("bad_url"); return; }
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /** 편집곡을 진짜 음악 파일로: parts [{path, s, e}], name. 진행은 exportProgress 알림으로 */
    @PluginMethod
    public void exportClips(PluginCall call) {
        JSArray arr = call.getArray("parts");
        String name = call.getString("name", "온음 편집곡");
        if (arr == null || arr.length() == 0) { call.reject("no_parts"); return; }
        Exporter.Clip[] clips = new Exporter.Clip[arr.length()];
        try {
            for (int i = 0; i < arr.length(); i++) {
                org.json.JSONObject o = arr.getJSONObject(i);
                clips[i] = new Exporter.Clip(o.getString("path"), o.getDouble("s"), o.getDouble("e"));
            }
        } catch (Exception e) { call.reject("bad_parts", e); return; }
        new Thread(() -> {
            try {
                long[] last = {0};
                String where = Exporter.run(getContext(), clips, name, (f) -> {
                    long now = System.currentTimeMillis();
                    if (now - last[0] < 250) return;
                    last[0] = now;
                    JSObject o = new JSObject();
                    o.put("f", f);
                    notifyListeners("exportProgress", o);
                });
                JSObject r = new JSObject();
                r.put("where", where);
                call.resolve(r);
            } catch (Exception e) { call.reject("export_failed", e); }
        }).start();
    }

    /** 노래방 녹음: 앱이 섞은 소리(PCM)를 조각조각 받아 임시 파일에 이어 쓴다 */
    @PluginMethod
    public void pcmWrite(PluginCall call) {
        String b64 = call.getString("b64", "");
        boolean first = Boolean.TRUE.equals(call.getBoolean("first", false));
        try {
            java.io.File f = new java.io.File(getContext().getCacheDir(), "onum-karaoke.pcm");
            if (first && f.exists()) f.delete();
            try (java.io.FileOutputStream os = new java.io.FileOutputStream(f, true)) {
                os.write(android.util.Base64.decode(b64, android.util.Base64.DEFAULT));
            }
            call.resolve();
        } catch (Exception e) { call.reject("pcm_write_failed", e); }
    }

    /** 이어 쓴 PCM을 .m4a로 만들어 「음악/온음/노래방」에 넣는다 */
    @PluginMethod
    public void pcmSave(PluginCall call) {
        String name = call.getString("name", "온음 노래방");
        String sub = call.getString("sub", "노래방");
        new Thread(() -> {
            java.io.File f = new java.io.File(getContext().getCacheDir(), "onum-karaoke.pcm");
            try {
                String where = Exporter.fromPcm(getContext(), f, name, sub);
                JSObject r = new JSObject();
                r.put("where", where);
                call.resolve(r);
            } catch (Exception e) { call.reject("pcm_save_failed", e); }
            finally { f.delete(); }
        }).start();
    }

    /** 노래방 AI 반주: 앱 안에 모델이 있는지, 이 곡의 반주를 이미 만들었는지 */
    @PluginMethod
    public void aiInfo(PluginCall call) {
        String id = call.getString("id", "");
        JSObject r = new JSObject();
        r.put("model", Splitter.hasModel(getContext()));
        com.getcapacitor.JSArray fs = new com.getcapacitor.JSArray();
        for (int k = 0; k < Splitter.KEEP.length; k++) {
            java.io.File f = Splitter.outFile(getContext(), id, k);
            fs.put(!id.isEmpty() && f.exists() && f.length() > 0 ? f.getAbsolutePath() : "");
        }
        r.put("files", fs);
        call.resolve(r);
    }

    private static final java.util.concurrent.atomic.AtomicBoolean aiRunning = new java.util.concurrent.atomic.AtomicBoolean(false);
    private static final java.util.concurrent.atomic.AtomicBoolean aiModelDownloading = new java.util.concurrent.atomic.AtomicBoolean(false);
    private static volatile boolean aiModelCancel = false;

    /**
     * 가수 목소리 지우기 AI 모델(HTDemucs, 약 98MB)을 처음 쓸 때 내려받는다.
     * 사용자가 확인 창에서 「받고 시작하기」를 눌러야만 부른다(앱이 알아서 받지 않는다).
     * 내려받은 파일은 SHA-256 지문이 맞을 때만 저장한다. 진행률은 aiModelProgress 알림·알림줄로 보낸다.
     */
    @PluginMethod
    public void aiDownloadModel(PluginCall call) {
        if (Splitter.hasModel(getContext())) {
            JSObject r = new JSObject();
            r.put("ok", true); r.put("bytes", Splitter.MODEL_BYTES); r.put("sha256", Splitter.MODEL_SHA); r.put("already", true);
            call.resolve(r);
            return;
        }
        // 내려받을 만큼 저장 공간이 남았는지(모델 98.55MB + 임시 파일 여유 8MB)
        java.io.File filesDir = getContext().getFilesDir();
        long freeBytes = filesDir == null ? 0 : filesDir.getUsableSpace();
        if (freeBytes > 0 && freeBytes < Splitter.MODEL_BYTES + 8L * 1024 * 1024) {
            call.reject("no_space");
            return;
        }
        if (!aiModelDownloading.compareAndSet(false, true)) { call.reject("download_busy"); return; }
        aiModelCancel = false;
        try { AiService.start(getContext(), "가수 목소리 지우기 AI 모델 내려받는 중"); } catch (Exception ignored) { }
        new Thread(() -> {
            java.io.File out = Splitter.modelFile(getContext());
            java.io.File dir = out.getParentFile();
            java.io.File part = new java.io.File(dir, "htdemucs.onnx.part");
            java.net.HttpURLConnection conn = null;
            String err = null;
            try {
                dir.mkdirs();
                //noinspection ResultOfMethodCallIgnored
                part.delete();
                conn = openModelUrl(Splitter.MODEL_URL);
                long total = conn.getContentLengthLong();
                java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
                long got = 0, last = 0;
                try (InputStream is = conn.getInputStream(); OutputStream os = new java.io.FileOutputStream(part)) {
                    byte[] b = new byte[1 << 16];
                    int n;
                    while ((n = is.read(b)) > 0) {
                        if (aiModelCancel) throw new Exception("cancelled");
                        os.write(b, 0, n);
                        md.update(b, 0, n);
                        got += n;
                        long now = System.currentTimeMillis();
                        if (now - last > 300 || (total > 0 && got >= total)) {
                            last = now;
                            double f = total > 0 ? Math.min(1, got / (double) total) : 0;
                            JSObject p = new JSObject();
                            p.put("f", f); p.put("got", got); p.put("total", total);
                            notifyListeners("aiModelProgress", p);
                            try { AiService.progress(getContext(), (int) Math.floor(f * 100)); } catch (Exception ignored) { }
                        }
                    }
                }
                String sha = hex(md.digest());
                if (!Splitter.MODEL_SHA.equalsIgnoreCase(sha)) {
                    //noinspection ResultOfMethodCallIgnored
                    part.delete();
                    err = "sha_mismatch";
                } else if (got != Splitter.MODEL_BYTES) {
                    //noinspection ResultOfMethodCallIgnored
                    part.delete();
                    err = "size_mismatch";
                } else {
                    //noinspection ResultOfMethodCallIgnored
                    if (out.exists()) out.delete();
                    if (!part.renameTo(out)) throw new Exception("save_failed");
                    JSObject r = new JSObject();
                    r.put("ok", true); r.put("bytes", got); r.put("sha256", sha);
                    call.resolve(r);
                }
            } catch (Exception e) {
                //noinspection ResultOfMethodCallIgnored
                part.delete();
                err = "cancelled".equals(e.getMessage()) ? "cancelled" : "download_failed";
            } finally {
                if (conn != null) conn.disconnect();
                aiModelDownloading.set(false);
                try { AiService.finish(getContext(), null); } catch (Exception ignored) { }
            }
            if (err != null) call.reject(err);
        }).start();
    }

    /** 모델 내려받기 그만두기 */
    @PluginMethod
    public void aiModelCancel(PluginCall call) { aiModelCancel = true; call.resolve(); }

    /** GitHub 릴리스 주소를 따라가며 여는 연결(중간에 다른 주소로 넘겨도 따라간다) */
    private static java.net.HttpURLConnection openModelUrl(String url) throws Exception {
        String cur = url;
        for (int i = 0; i < 6; i++) {
            java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(cur).openConnection();
            c.setConnectTimeout(20000);
            c.setReadTimeout(60000);
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("User-Agent", "onum");
            c.setRequestProperty("Accept", "application/octet-stream");
            int code = c.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new Exception("download_failed");
                cur = new java.net.URL(new java.net.URL(cur), loc).toString();
                continue;
            }
            if (code != 200) { c.disconnect(); throw new Exception("http_" + code); }
            return c;
        }
        throw new Exception("too_many_redirects");
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder(b.length * 2);
        for (byte x : b) sb.append(String.format("%02x", x & 0xff));
        return sb.toString();
    }

    /** 노래연습 AI 반주 만들기. 진행은 aiProgress 알림과 알림줄(AiService)로 보낸다 */
    @PluginMethod
    public void aiSplit(PluginCall call) {
        String path = call.getString("path");
        String id = call.getString("id");
        double dur = call.getDouble("dur", 0.0);
        if (path == null || id == null) { call.reject("no_path"); return; }
        // 한 번에 하나만: 두 개가 같이 돌면 메모리가 모자라 앱이 꺼진다
        if (!aiRunning.compareAndSet(false, true)) { call.reject("ai_busy"); return; }
        String title = call.getString("title", "");
        String done = call.getString("done", "");
        try { AiService.start(getContext(), title); } catch (Exception ignored) { }
        Thread th = new Thread(() -> {
            long t0 = System.currentTimeMillis();
            final long[] last = {0};
            String doneMsg = null;
            try {
                java.io.File[] f = Splitter.run(getContext(), path, dur, id, x -> {
                    long now = System.currentTimeMillis();
                    if (now - last[0] < 400 && x < 1) return;
                    last[0] = now;
                    JSObject p = new JSObject();
                    p.put("id", id);
                    p.put("f", x);
                    notifyListeners("aiProgress", p);
                    AiService.progress(getContext(), (int) Math.floor(x * 100));
                });
                JSObject r = new JSObject();
                com.getcapacitor.JSArray fs = new com.getcapacitor.JSArray();
                for (java.io.File x : f) fs.put(x.getAbsolutePath());
                r.put("files", fs);
                r.put("ms", System.currentTimeMillis() - t0);
                doneMsg = done;
                call.resolve(r);
            } catch (OutOfMemoryError e) {
                call.reject("ai_memory");
            } catch (Exception e) {
                call.reject("cancelled".equals(e.getMessage()) ? "ai_cancelled" : "ai_failed", e);
            } finally {
                aiRunning.set(false);
                try { AiService.finish(getContext(), doneMsg); } catch (Exception ignored) { }
            }
        });
        th.setPriority(Thread.NORM_PRIORITY - 1);
        th.start();
    }

    @PluginMethod
    public void aiCancel(PluginCall call) { Splitter.cancel = true; call.resolve(); }

    /** 만든 AI 반주 지우기 */
    @PluginMethod
    public void aiDelete(PluginCall call) {
        String id = call.getString("id", "");
        if (!id.isEmpty()) {
            for (int k = 0; k < Splitter.KEEP.length; k++) Splitter.outFile(getContext(), id, k).delete();
            java.io.File[] old = Splitter.outFile(getContext(), id, 0).getParentFile().listFiles();
            String b = id.replaceAll("[^A-Za-z0-9_-]", "_") + ".";
            if (old != null) for (java.io.File o : old) if (o.getName().startsWith(b)) o.delete();
        }
        call.resolve();
    }

    /** 강의의 조용한 구간: 처음부터 끝까지 50ms 창으로 재어, 0.7초 넘게 조용한 곳을 [시작, 끝](1/100초)으로 돌려준다 */
    @PluginMethod
    public void quiet(PluginCall call) {
        String path = call.getString("path");
        if (path == null) { call.reject("no_path"); return; }
        new Thread(() -> {
            try (Analyzer an = new Analyzer(path)) {
                float[] lv = an.levels(50);
                JSArray arr = new JSArray();
                for (int v : Quiet.find(lv, 50)) arr.put(v);
                JSObject o = new JSObject();
                o.put("q", arr);
                o.put("n", lv.length);
                call.resolve(o);
            } catch (Exception e) { call.reject("quiet_failed", e); }
        }).start();
    }

    /** 소리 모양·소리 크기: 곡을 bars 구간으로 나눠 구간마다 1초씩만 풀어 잰다(긴 강의도 빠르고 메모리를 적게 쓴다) */
    @PluginMethod
    public void analyze(PluginCall call) {
        String path = call.getString("path");
        int bars = call.getInt("bars", 76);
        if (path == null) { call.reject("no_path"); return; }
        new Thread(() -> {
            try { call.resolve(runAnalyze(path, bars)); }
            catch (Exception e) { call.reject("analyze_failed", e); }
        }).start();
    }

    private JSObject runAnalyze(String path, int bars) throws Exception {
        try (Analyzer an = new Analyzer(path)) {
            long durUs = an.durUs;
            long win = Math.max(200_000L, Math.min(1_000_000L, durUs / bars));
            double[] rms = new double[bars];
            Loudness loud = null;
            int loudFs = 0;
            double eL = 0, eR = 0; // 한쪽만 나오는 곡 찾기
            for (int b = 0; b < bars; b++) {
                long at = (long) ((b + 0.5) * durUs / bars) - win / 2;
                float[] buf = an.decode(Math.max(0, at), win);
                int ch = Math.max(1, an.ch), fs = an.fs;
                int frames = buf.length / ch;
                if (frames == 0) continue;
                double[][] chs = new double[ch][frames];
                double sum = 0;
                for (int f = 0; f < frames; f++) {
                    double mono = 0;
                    for (int c = 0; c < ch; c++) { double v = buf[f * ch + c]; chs[c][f] = v; mono += v; }
                    if (ch >= 2) { eL += chs[0][f] * chs[0][f]; eR += chs[1][f] * chs[1][f]; }
                    mono /= ch;
                    sum += mono * mono;
                }
                rms[b] = Math.sqrt(sum / frames);
                if (loud == null) { loud = new Loudness(fs); loudFs = fs; }
                if (fs == loudFs) loud.add(chs, fs / 20);
            }
            // 앞뒤 무음: 처음 15초, 마지막 20초
            double head = 0, tail = 0;
            float[] h = an.decode(0, 15_000_000L);
            int hw = an.loudWindow(h, true);
            if (hw > 0) head = hw * 0.05;
            long tailFrom = Math.max(0, durUs - 20_000_000L);
            float[] t = an.decode(tailFrom, durUs - tailFrom + 1_000_000L);
            int tw = an.loudWindow(t, false);
            if (tw >= 0) {
                int wins = t.length / (Math.max(1, an.fs / 20) * Math.max(1, an.ch));
                tail = Math.max(0, (wins - 1 - tw) * 0.05);
            }
            JSArray arr = new JSArray();
            for (double v : rms) arr.put(v);
            JSObject o = new JSObject();
            o.put("rms", arr);
            double l = loud == null ? Double.NaN : loud.integrated();
            if (!Double.isNaN(l)) o.put("lufs", l);
            o.put("head", head);
            o.put("tail", tail);
            double hi = Math.max(eL, eR), lo = Math.min(eL, eR);
            o.put("side", hi <= 1e-9 || lo > hi * 1e-4 ? 0 : (eL > eR ? 1 : 2));
            return o;
        }
    }

    /** 휴대폰 설정의 글자 크기 배율 */
    @PluginMethod
    public void fontScale(PluginCall call) {
        JSObject o = new JSObject();
        o.put("scale", (double) getContext().getResources().getConfiguration().fontScale);
        call.resolve(o);
    }

    @PluginMethod
    public void output(PluginCall call) {
        call.resolve(currentOutput());
    }

    private String alias() {
        return Build.VERSION.SDK_INT >= 33 ? "audio" : "storage";
    }

    @PluginMethod
    public void scan(PluginCall call) {
        if (getPermissionState(alias()) != PermissionState.GRANTED) {
            requestPermissionForAlias(alias(), call, "permCallback");
            return;
        }
        doScan(call);
    }

    @PermissionCallback
    private void permCallback(PluginCall call) {
        if (getPermissionState(alias()) == PermissionState.GRANTED) {
            doScan(call);
        } else {
            call.reject("permission_denied");
        }
    }

    private void doScan(PluginCall call) {
        int minMs = call.getInt("minMs", 30000);
        ContentResolver cr = getContext().getContentResolver();
        Uri uri = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        java.util.ArrayList<String> colList = new java.util.ArrayList<>(java.util.Arrays.asList(
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.ALBUM,
            MediaStore.Audio.Media.ALBUM_ID,
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.DATA,
            MediaStore.Audio.Media.DATE_ADDED,
            MediaStore.Audio.Media.SIZE,
            MediaStore.Audio.Media.IS_PODCAST
        ));
        // 강의 구분에 쓰는 휴대폰 표시: 오디오북(안드로이드 10+), 장르·음질(안드로이드 11+)
        boolean q = android.os.Build.VERSION.SDK_INT >= 29;
        boolean r = android.os.Build.VERSION.SDK_INT >= 30;
        if (q) colList.add(MediaStore.Audio.Media.IS_AUDIOBOOK);
        if (r) { colList.add(MediaStore.Audio.Media.GENRE); colList.add(MediaStore.Audio.Media.BITRATE); }
        // 곡이 든 폴더의 상대 경로(안드로이드 10+): 같은 이름의 다른 폴더를 가릅니다
        int relCol = -1;
        if (q) { relCol = colList.size(); colList.add(MediaStore.Audio.Media.RELATIVE_PATH); }
        String[] cols = colList.toArray(new String[0]);
        // 벨소리·알림음·알람은 빼고 음악·팟캐스트·오디오북만
        String kinds = MediaStore.Audio.Media.IS_MUSIC + " != 0 OR " + MediaStore.Audio.Media.IS_PODCAST + " != 0"
            + (q ? " OR " + MediaStore.Audio.Media.IS_AUDIOBOOK + " != 0" : "");
        // 방금 받은 곡은 휴대폰이 길이를 아직 적지 않았을 수 있다(빈 값·0). 그런 곡은 아래에서 직접 잰다.
        String D = MediaStore.Audio.Media.DURATION;
        String sel = "(" + kinds + ") AND (" + D + " >= ? OR " + D + " IS NULL OR " + D + " <= 0)";
        String[] args = { String.valueOf(minMs) };

        JSArray out = new JSArray();
        int skipped = 0;
        try (Cursor c = cr.query(uri, cols, sel, args, null)) {
            if (c != null) {
                while (c.moveToNext()) {
                    String path = c.getString(6);
                    if (path == null) continue;
                    String lower = path.toLowerCase();
                    // 통화·음성 녹음 폴더는 음악 목록에서 뺀다
                    if (lower.contains("/call/") || lower.contains("/recordings/")
                        || lower.contains("/voice recorder/") || lower.contains("/recorder/")
                        || lower.contains("/sounds/")) {
                        skipped++;
                        continue;
                    }
                    long durMs = c.getLong(5);
                    if (durMs <= 0) {
                        durMs = measure(path, c.getLong(8));
                        if (durMs < minMs) continue;
                    }
                    String rel = relCol >= 0 ? c.getString(relCol) : null;
                    String folderPath = relFolder(rel, path);
                    String[] fps = folderPath.split("/");
                    String folder = fps.length > 0 ? fps[fps.length - 1] : "";
                    JSObject t = new JSObject();
                    t.put("id", c.getLong(0));
                    t.put("title", c.getString(1));
                    t.put("artist", c.getString(2));
                    t.put("album", c.getString(3));
                    t.put("albumId", c.getLong(4));
                    t.put("duration", durMs / 1000.0);
                    t.put("path", path);
                    t.put("folder", folder);
                    t.put("folderPath", folderPath);
                    t.put("added", c.getLong(7));
                    t.put("size", c.getLong(8));
                    boolean talk = c.getInt(9) != 0;
                    if (q) talk = talk || c.getInt(c.getColumnIndexOrThrow(MediaStore.Audio.Media.IS_AUDIOBOOK)) != 0;
                    t.put("talkFlag", talk);
                    if (r) {
                        String g = c.getString(c.getColumnIndexOrThrow(MediaStore.Audio.Media.GENRE));
                        if (g != null) t.put("genre", g);
                        t.put("bitrate", c.getLong(c.getColumnIndexOrThrow(MediaStore.Audio.Media.BITRATE)));
                    }
                    out.put(t);
                }
            }
        } catch (Exception e) {
            call.reject("scan_failed", e);
            return;
        }
        JSObject ret = new JSObject();
        ret.put("tracks", out);
        ret.put("skippedFolder", skipped);
        call.resolve(ret);
    }

    /**
     * 곡이 든 폴더의 상대 경로(예: Music/찬양). 안드로이드 10+의 RELATIVE_PATH가 있으면 그것을 쓰고,
     * 없으면 파일 자리에서 저장소 뿌리(/storage/emulated/0, /storage/XXXX-XXXX)를 떼어 만든다.
     */
    private static String relFolder(String rel, String path) {
        String f = "";
        if (rel != null) {
            f = rel.replace('\\', '/');
            while (f.startsWith("/")) f = f.substring(1);
            while (f.endsWith("/")) f = f.substring(0, f.length() - 1);
        }
        if (f.isEmpty() && path != null) {
            int cut = path.lastIndexOf('/');
            String dir = cut > 0 ? path.substring(0, cut) : "";
            String root = Environment.getExternalStorageDirectory().getAbsolutePath();
            if (dir.startsWith(root + "/")) {
                f = dir.substring(root.length() + 1);
            } else if (dir.startsWith("/storage/")) {
                String[] seg = dir.split("/"); // "", "storage", "XXXX-XXXX", "Music", …
                if (seg.length > 4) {
                    StringBuilder sb = new StringBuilder();
                    for (int i = 4; i < seg.length; i++) { if (sb.length() > 0) sb.append('/'); sb.append(seg[i]); }
                    f = sb.toString();
                } else if (seg.length == 4) {
                    f = seg[3];
                }
            } else {
                f = dir;
            }
        }
        return f;
    }

    /**
     * 다른 앱(파일 관리자·메신저)이 건넨 음악 파일을 열 준비를 한다.
     * 휴대폰 음악 폴더에 있는 파일이면 그 자리를 그대로 쓰고, 아니면 앱 임시 공간에 옮겨 담아 그 자리를 돌려준다.
     * launch: 앱이 켜질 때 받은 것. 「최근 앱」에서 다시 켠 것이면 같은 파일을 또 틀지 않게 skip을 돌려준다.
     */
    @PluginMethod
    public void openAudio(PluginCall call) {
        String s = call.getString("uri");
        JSObject out = new JSObject();
        if (s == null) { call.resolve(out); return; }
        if (Boolean.TRUE.equals(call.getBoolean("launch", false))) {
            Intent in = getActivity() != null ? getActivity().getIntent() : null;
            if (in != null && (in.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) { out.put("skip", true); call.resolve(out); return; }
        }
        try {
            Uri u = Uri.parse(s);
            ContentResolver cr = getContext().getContentResolver();
            String name = null, path = null;
            long size = 0;
            if ("file".equals(u.getScheme())) {
                path = u.getPath();
            } else {
                try (Cursor c = cr.query(u, null, null, null, null)) {
                    if (c != null && c.moveToFirst()) {
                        int i = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
                        if (i >= 0) name = c.getString(i);
                        i = c.getColumnIndex(android.provider.OpenableColumns.SIZE);
                        if (i >= 0) size = c.getLong(i);
                        i = c.getColumnIndex("_data");
                        if (i >= 0) path = c.getString(i);
                    }
                } catch (Exception ignored) {
                    // 이름·크기를 알려 주지 않는 앱도 있다
                }
            }
            java.io.File f = path != null ? new java.io.File(path) : null;
            boolean direct = f != null && f.isFile() && f.canRead();
            if (direct) {
                name = f.getName();
                size = f.length();
            } else {
                // 임시 공간에 옮겨 담는다(전에 담아 둔 것은 지운다)
                java.io.File dir = new java.io.File(getContext().getCacheDir(), "open");
                java.io.File[] old = dir.listFiles();
                if (old != null) for (java.io.File o : old) o.delete();
                dir.mkdirs();
                if (name == null || name.trim().isEmpty()) name = "music";
                String safe = name.replaceAll("[\\\\/:*?\"<>|\\u0000-\\u001f]", "_");
                f = new java.io.File(dir, safe);
                try (InputStream is = cr.openInputStream(u); OutputStream os = new java.io.FileOutputStream(f)) {
                    if (is == null) { call.resolve(out); return; }
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = is.read(buf)) > 0) os.write(buf, 0, n);
                }
                if (size <= 0) size = f.length();
            }
            String title = null, artist = null;
            long ms = 0;
            android.media.MediaMetadataRetriever m = new android.media.MediaMetadataRetriever();
            try {
                m.setDataSource(f.getAbsolutePath());
                String d = m.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION);
                if (d != null) ms = Long.parseLong(d);
                title = m.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_TITLE);
                artist = m.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_ARTIST);
            } catch (Exception ignored) {
                // 음악 파일이 아니거나 읽을 수 없다
            } finally {
                try { m.release(); } catch (Exception ignored) {}
            }
            out.put("name", name);
            out.put("size", size);
            out.put("path", f.getAbsolutePath());
            out.put("duration", ms / 1000.0);
            out.put("title", title == null ? "" : title);
            out.put("artist", artist == null ? "" : artist);
            out.put("temp", !direct);
        } catch (Exception e) {
            // 열 수 없는 파일: 빈 값
        }
        call.resolve(out);
    }

    /** 휴대폰이 길이를 모르는 곡의 길이(ms)를 파일에서 직접 잰다. 못 재면 0. */
    private long measure(String path, long size) {
        String key = path + "|" + size;
        Long had = durCache.get(key);
        if (had != null) return had;
        long ms = 0;
        android.media.MediaMetadataRetriever m = new android.media.MediaMetadataRetriever();
        try {
            m.setDataSource(path);
            String d = m.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (d != null) ms = Long.parseLong(d);
        } catch (Exception ignored) {
            // 아직 받는 중이거나 읽을 수 없는 파일
        } finally {
            try { m.release(); } catch (Exception ignored) {}
        }
        // 받는 중이면 다음에 다시 재야 하므로, 잰 것만 기억한다
        if (ms > 0) durCache.put(key, ms);
        return ms;
    }

    /**
     * 휴대폰의 모든 저장 공간(내장 메모리·SD 카드·USB)에 있는 Music·Download·Documents 폴더를 다시 살펴보라고 시킨다.
     * 목록에 아직 안 올라온 곡(방금 받은 곡)이 잡히게 한다. 끝나거나 8초가 지나면 돌아온다.
     */
    @PluginMethod
    public void refresh(PluginCall call) {
        if (getPermissionState(alias()) != PermissionState.GRANTED) { call.resolve(); return; }
        final java.util.concurrent.atomic.AtomicBoolean done = new java.util.concurrent.atomic.AtomicBoolean(false);
        final Runnable finish = () -> { if (done.compareAndSet(false, true)) call.resolve(); };
        libHandler.postDelayed(finish, 8000);
        new Thread(() -> {
            try {
                java.util.ArrayList<java.io.File> dirs = scanDirs();
                if (dirs.isEmpty()) { libHandler.post(finish); return; }
                if (Build.VERSION.SDK_INT >= 29) {
                    java.util.ArrayList<String> ps = new java.util.ArrayList<>();
                    for (java.io.File d : dirs) ps.add(d.getAbsolutePath());
                    final java.util.concurrent.atomic.AtomicInteger left = new java.util.concurrent.atomic.AtomicInteger(ps.size());
                    android.media.MediaScannerConnection.scanFile(getContext(), ps.toArray(new String[0]), null,
                        (p, u) -> { if (left.decrementAndGet() <= 0) libHandler.post(finish); });
                } else {
                    // 안드로이드 9 이하: 폴더째 살피기가 없어 폴더 안의 음악 파일을 찾아 하나씩 알린다
                    java.util.ArrayList<String> files = new java.util.ArrayList<>();
                    for (java.io.File d : dirs) collectAudio(d, 0, files, 4000);
                    if (files.isEmpty()) { libHandler.post(finish); return; }
                    final java.util.concurrent.atomic.AtomicInteger left = new java.util.concurrent.atomic.AtomicInteger(files.size());
                    android.media.MediaScannerConnection.scanFile(getContext(), files.toArray(new String[0]), null,
                        (p, u) -> { if (left.decrementAndGet() <= 0) libHandler.post(finish); });
                }
            } catch (Exception e) {
                libHandler.post(finish);
            }
        }).start();
    }

    /** 모든 저장 공간의 Music·Download·Documents 폴더(있는 것만) */
    private java.util.ArrayList<java.io.File> scanDirs() {
        java.util.ArrayList<java.io.File> out = new java.util.ArrayList<>();
        java.util.LinkedHashSet<String> seen = new java.util.LinkedHashSet<>();
        String[] names = { Environment.DIRECTORY_MUSIC, Environment.DIRECTORY_DOWNLOADS, Environment.DIRECTORY_DOCUMENTS };
        java.util.ArrayList<java.io.File> roots = new java.util.ArrayList<>();
        try {
            // 앱의 바깥 저장소 자리(/storage/XXXX-XXXX/Android/data/<앱>/files)에서 저장 공간 뿌리를 찾는다
            java.io.File[] ex = getContext().getExternalFilesDirs(null);
            if (ex != null) for (java.io.File f : ex) {
                if (f == null) continue;
                String p = f.getAbsolutePath();
                int cut = p.indexOf("/Android/");
                if (cut > 0) roots.add(new java.io.File(p.substring(0, cut)));
            }
        } catch (Exception ignored) { }
        java.io.File pri = Environment.getExternalStorageDirectory();
        if (pri != null) roots.add(pri);
        for (java.io.File root : roots) {
            for (String n : names) {
                java.io.File d = new java.io.File(root, n);
                if (d.isDirectory() && seen.add(d.getAbsolutePath())) out.add(d);
            }
        }
        return out;
    }

    private static final java.util.regex.Pattern AUDIO_FILE =
        java.util.regex.Pattern.compile("(?i).+\\.(mp3|m4a|aac|flac|wav|ogg|opus|wma|amr)$");

    /** 안드로이드 9 이하: 폴더를 조금 내려가며 음악 파일을 모은다 */
    private static void collectAudio(java.io.File dir, int depth, java.util.ArrayList<String> out, int limit) {
        if (depth > 4 || out.size() >= limit) return;
        java.io.File[] fs = dir.listFiles();
        if (fs == null) return;
        for (java.io.File f : fs) {
            if (out.size() >= limit) return;
            if (f.isDirectory()) {
                if (f.getName().startsWith(".")) continue;
                collectAudio(f, depth + 1, out, limit);
            } else if (AUDIO_FILE.matcher(f.getName()).matches()) {
                String lower = f.getAbsolutePath().toLowerCase();
                if (lower.contains("/call/") || lower.contains("/recordings/") || lower.contains("/voice recorder/")
                    || lower.contains("/recorder/") || lower.contains("/sounds/")) continue;
                out.add(f.getAbsolutePath());
            }
        }
    }

    /** 앨범 그림을 작은 JPEG로 돌려준다. 없으면 빈 값. */
    @PluginMethod
    public void art(PluginCall call) {
        long id = call.getLong("id", -1L);
        long albumId = call.getLong("albumId", -1L);
        int px = call.getInt("size", 320);
        Bitmap bmp = null;
        ContentResolver cr = getContext().getContentResolver();
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                Uri u = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id);
                bmp = cr.loadThumbnail(u, new Size(px, px), null);
            } else {
                Uri u = ContentUris.withAppendedId(Uri.parse("content://media/external/audio/albumart"), albumId);
                try (InputStream in = cr.openInputStream(u)) {
                    if (in != null) bmp = BitmapFactory.decodeStream(in);
                }
            }
        } catch (Exception ignored) {
            // 그림이 없는 곡
        }
        JSObject ret = new JSObject();
        if (bmp != null) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, 82, bos);
            ret.put("dataUrl", "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP));
        }
        call.resolve(ret);
    }

    /** 재생 알림·잠금 화면을 지금 상태로. 재생 중이면 포그라운드로 붙잡고, 멈추면 알림만 남긴다. stop이면 알림을 없앤다. */
    @PluginMethod
    public void nowPlaying(PluginCall call) {
        Intent i = new Intent(getContext(), PlaybackService.class);
        if (call.getBoolean("stop", false)) {
            getContext().stopService(i);
            call.resolve();
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notify") != PermissionState.GRANTED && call.getBoolean("playing", false)) {
            requestPermissionForAlias("notify", call, "notifyCallback");
            return;
        }
        startService(call, i);
    }

    @PermissionCallback
    private void notifyCallback(PluginCall call) {
        // 알림을 거절해도 재생은 계속한다
        startService(call, new Intent(getContext(), PlaybackService.class));
    }

    private void startService(PluginCall call, Intent i) {
        i.putExtra("title", call.getString("title", "온음"));
        i.putExtra("artist", call.getString("artist", ""));
        i.putExtra("brand", call.getString("brand", ""));
        i.putExtra("playing", call.getBoolean("playing", false));
        i.putExtra("pos", (long) (call.getDouble("pos", 0.0) * 1000));
        i.putExtra("dur", (long) (call.getDouble("dur", 0.0) * 1000));
        i.putExtra("rate", call.getFloat("rate", 1f));
        try {
            // 재생은 포그라운드로, 멈춤은 알림만 고친다(백그라운드에서 포그라운드 시작은 막혀 있다)
            if (Build.VERSION.SDK_INT >= 26 && call.getBoolean("playing", false)) getContext().startForegroundService(i);
            else getContext().startService(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("service_failed", e);
        }
    }
}
