package za.co.goodstuff.work;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;
import com.google.crypto.tink.subtle.Ed25519Verify;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;

final class AndroidUpdates {
    static final int PERMISSION_REQUEST = 55;
    private static final String FEED = "https://work.goodstuffdesigns.co.za/install/android.json";
    private static final String PACKAGE = "za.co.goodstuff.work";
    // Raw Ed25519 public key corresponding to desktop/update-feed.json.
    private static final String PUBLIC_KEY = "m1M7LWx2c2WyuCZ9Mft33B7Gk9Lj2aPpjw4GusmRcBo=";
    private static final long MAX_APK = 512L * 1024 * 1024;
    private final Activity activity;
    private final AtomicBoolean busy = new AtomicBoolean(false);
    private JSONObject ready;

    AndroidUpdates(Activity activity) { this.activity = activity; }

    private HttpsURLConnection connect(String address) throws Exception {
        URI uri = new URI(address);
        if (!"https".equalsIgnoreCase(uri.getScheme()) || !"work.goodstuffdesigns.co.za".equalsIgnoreCase(uri.getHost())
                || (uri.getPort()!=-1 && uri.getPort()!=443) || uri.getUserInfo()!=null || uri.getQuery()!=null
                || uri.getFragment()!=null || uri.getPath()==null || !uri.getPath().startsWith("/install/")
                || uri.getPath().contains("..") || uri.getPath().contains("\\")) throw new SecurityException("Invalid update address");
        HttpsURLConnection connection=(HttpsURLConnection)new URL(address).openConnection();
        connection.setInstanceFollowRedirects(false); connection.setConnectTimeout(20000); connection.setReadTimeout(60000);
        connection.setUseCaches(false);
        if (connection.getResponseCode()!=200) { connection.disconnect(); throw new java.io.IOException("Update server unavailable"); }
        return connection;
    }
    private long version(PackageInfo info) { return Build.VERSION.SDK_INT>=28?info.getLongVersionCode():info.versionCode; }
    private int flags() { return Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES; }
    private PackageInfo installed() throws Exception { return activity.getPackageManager().getPackageInfo(PACKAGE,flags()); }
    private Set<String> signers(PackageInfo info) {
        Signature[] signatures=Build.VERSION.SDK_INT>=28 && info.signingInfo!=null
                ?info.signingInfo.getApkContentsSigners():info.signatures;
        if (signatures==null || signatures.length==0) throw new SecurityException("Missing APK signature");
        Set<String> result=new HashSet<>();
        for (Signature signature:signatures) result.add(Base64.encodeToString(signature.toByteArray(),Base64.NO_WRAP));
        return result;
    }
    private JSONObject manifest() throws Exception {
        HttpsURLConnection connection=connect(FEED);
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        try (InputStream input=connection.getInputStream()) {
            byte[] buffer=new byte[4096]; int n;
            while((n=input.read(buffer))!=-1) { if(bytes.size()+n>16384)throw new SecurityException("Manifest too large");bytes.write(buffer,0,n); }
        } finally { connection.disconnect(); }
        JSONObject envelope=new JSONObject(bytes.toString("UTF-8"));
        byte[] payload=Base64.decode(envelope.getString("payload"),Base64.DEFAULT);
        byte[] signature=Base64.decode(envelope.getString("signature"),Base64.DEFAULT);
        new Ed25519Verify(Base64.decode(PUBLIC_KEY,Base64.DEFAULT)).verify(signature,payload);
        JSONObject data=new JSONObject(new String(payload,StandardCharsets.UTF_8));
        if (!"android".equals(data.getString("platform")) || !PACKAGE.equals(data.getString("packageName"))
                || !data.getString("version").matches("[0-9]+\\.[0-9]+\\.[0-9]+") || data.getLong("versionCode")<1
                || data.getLong("size")<1 || data.getLong("size")>MAX_APK || !data.getString("sha256").matches("[a-f0-9]{64}")
                || !new URI(data.getString("url")).getPath().toLowerCase(java.util.Locale.ROOT).endsWith(".apk"))
            throw new SecurityException("Invalid Android update manifest");
        return data;
    }
    void check(boolean manual) {
        if (!manual && System.currentTimeMillis()-activity.getPreferences(0).getLong("last-update-check",0)<24*60*60*1000L) return;
        if (!busy.compareAndSet(false,true)) return;
        new Thread(() -> {
            try {
                JSONObject data=manifest(); long code=data.getLong("versionCode"), current=version(installed());
                activity.getPreferences(0).edit().putLong("last-update-check",System.currentTimeMillis()).apply();
                if (code<=current) { if(manual) message("No update available."); return; }
                activity.runOnUiThread(() -> {
                    if (activity.isFinishing()) return;
                    new AlertDialog.Builder(activity).setTitle("Goodstuff-Work update")
                        .setMessage("Version "+data.optString("version")+" is available. Download and verify the APK?")
                        .setNegativeButton("Later",null).setPositiveButton("Download",(d,w)->download(data)).show();
                });
            } catch(Exception failure) { if(manual) message("Could not verify the Android update feed."); }
            finally { busy.set(false); }
        }).start();
    }
    private void message(String text) { activity.runOnUiThread(() -> { if(!activity.isFinishing())
        new AlertDialog.Builder(activity).setTitle("Goodstuff-Work updates").setMessage(text).setPositiveButton("OK",null).show(); }); }
    private String hex(byte[] bytes) { StringBuilder s=new StringBuilder();for(byte b:bytes)s.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return s.toString(); }
    private void verifyArchive(File file, JSONObject data) throws Exception {
        PackageInfo archive=activity.getPackageManager().getPackageArchiveInfo(file.getAbsolutePath(),flags());
        PackageInfo current=installed();
        if (archive==null || !PACKAGE.equals(archive.packageName) || version(archive)!=data.getLong("versionCode")
                || version(archive)<=version(current) || !signers(archive).equals(signers(current)))
            throw new SecurityException("APK identity or version does not match");
    }
    private void download(JSONObject data) {
        if (!busy.compareAndSet(false,true)) return;
        new Thread(() -> {
            File dir=new File(activity.getFilesDir(),"updates"), part=new File(dir,"update.part.apk"), file=new File(dir,"update.apk");
            try {
                if (!dir.exists() && !dir.mkdirs()) throw new java.io.IOException("Cannot create update cache");
                HttpsURLConnection connection=connect(data.getString("url"));
                MessageDigest hash=MessageDigest.getInstance("SHA-256"); long size=0;
                try (InputStream input=connection.getInputStream(); FileOutputStream output=new FileOutputStream(part)) {
                    byte[] buffer=new byte[65536];int n;
                    while((n=input.read(buffer))!=-1){size+=n;if(size>data.getLong("size"))throw new SecurityException("APK too large");hash.update(buffer,0,n);output.write(buffer,0,n);}
                } finally { connection.disconnect(); }
                if(size!=data.getLong("size") || !hex(hash.digest()).equals(data.getString("sha256")))throw new SecurityException("APK hash mismatch");
                verifyArchive(part,data);
                if(file.exists()&&!file.delete())throw new java.io.IOException("Cannot replace cached update");
                if(!part.renameTo(file))throw new java.io.IOException("Cannot save update");
                activity.runOnUiThread(() -> {
                    if(activity.isFinishing())return;
                    ready=data;
                    new AlertDialog.Builder(activity).setTitle("Update ready")
                        .setMessage("The APK was verified. Install it now?")
                        .setNegativeButton("Later",null).setPositiveButton("Install",(d,w)->install()).show();
                });
            } catch(Exception failure) { part.delete(); message("The update could not be downloaded or verified. Your installed app was not changed."); }
            finally { busy.set(false); }
        }).start();
    }
    private void install() {
        try {
            if(ready==null)throw new SecurityException("No verified update");
            File file=new File(activity.getFilesDir(),"updates/update.apk");verifyArchive(file,ready);
            if(!activity.getPackageManager().canRequestPackageInstalls()){
                new AlertDialog.Builder(activity).setTitle("Allow app updates")
                    .setMessage("Android requires permission for Goodstuff-Work to request installation of this APK.")
                    .setNegativeButton("Cancel",null).setPositiveButton("Open settings",(d,w)->{
                        try { activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+PACKAGE)),PERMISSION_REQUEST); }
                        catch(Exception failure){message("Could not open installation settings.");}
                    }).show();return;
            }
            Intent intent=new Intent(Intent.ACTION_VIEW).setDataAndType(UpdateProvider.uri(),"application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(intent);
        } catch(Exception failure) { message("The verified update could not be installed."); }
    }
    void permissionReturned() { if(activity.getPackageManager().canRequestPackageInstalls()) install(); }
}
