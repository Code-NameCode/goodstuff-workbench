package za.co.goodstuff.work;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.Manifest;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.view.WindowInsets;
import android.view.WindowInsetsAnimation;
import android.widget.FrameLayout;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.provider.MediaStore;
import android.content.ClipData;
import android.webkit.PermissionRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.JavascriptInterface;
import android.util.Base64;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;
import java.util.HashMap;
import java.util.Map;


public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private WebView web;
    private AndroidUpdates updates;
    private String desktopHost;
    private PermissionRequest cameraRequest;
    private AlertDialog exitPairDialog;
    private ValueCallback<Uri[]> fileCallback;
    private Uri captureUri;
    private static final int FILE_PICK=51, PHOTO_CAPTURE=52, INVOICE_SAVE=53, BACKUP_SAVE=54;
    private byte[] pendingInvoice;
    private String pendingBackupUrl;
    private String pendingAuthLink;
    private void localAuthBridge(boolean enabled) {
        if(enabled)web.addJavascriptInterface(new WorkAuthStorage(this),"GoodstuffAuthStorage");
        else web.removeJavascriptInterface("GoodstuffAuthStorage");
    }
    private void receiveAuthLink(Intent intent) {
        Uri uri=intent==null?null:intent.getData();
        if(uri==null||!"goodstuffwork".equals(uri.getScheme())||!"auth".equals(uri.getHost())
                ||!"/callback".equals(uri.getPath())||uri.toString().length()>12000)return;
        pendingAuthLink=uri.toString();
        if(web!=null){
            desktopHost=null;localAuthBridge(true);web.loadUrl(HOME);
        }
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);setIntent(intent);receiveAuthLink(intent);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        updates = new AndroidUpdates(this);
        updates.check(false);
        web = new WebView(this);
        web.setBackgroundColor(0xff101412);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff101412);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            final boolean[] imeAnimating = {false};
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | (imeAnimating[0] ? 0 : WindowInsets.Type.ime()));
                if (!imeAnimating[0]) view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                if (!imeAnimating[0]) sendImeOverlap(insets);
                return insets;
            });
            root.setWindowInsetsAnimationCallback(new WindowInsetsAnimation.Callback(WindowInsetsAnimation.Callback.DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
                @Override public void onPrepare(WindowInsetsAnimation animation) {
                    if ((animation.getTypeMask() & WindowInsets.Type.ime()) != 0) imeAnimating[0] = true;
                }
                @Override public WindowInsets onProgress(WindowInsets insets, java.util.List<WindowInsetsAnimation> running) {
                    sendImeOverlap(insets);
                    android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    if (root.getPaddingLeft()!=bars.left || root.getPaddingTop()!=bars.top || root.getPaddingRight()!=bars.right || root.getPaddingBottom()!=bars.bottom)
                        root.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                    return insets;
                }
                @Override public void onEnd(WindowInsetsAnimation animation) {
                    if ((animation.getTypeMask() & WindowInsets.Type.ime()) != 0) {
                        imeAnimating[0] = false;
                        root.requestApplyInsets();
                    }
                }
            });
        }
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " GoodstuffAndroid");
        web.addJavascriptInterface(new DesktopConnection(), "GoodstuffDevice");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params) {
                Uri current=Uri.parse(view.getUrl()==null?"":view.getUrl());
                if(!"https".equals(current.getScheme())||!(HOST.equals(current.getHost())||(desktopHost!=null&&desktopHost.equals(current.getHost()))))return false;
                if(fileCallback!=null)fileCallback.onReceiveValue(null);
                fileCallback=callback;
                if(params.isCaptureEnabled()){
                    if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED)
                        requestPermissions(new String[]{Manifest.permission.CAMERA},42);
                    else launchCapture();
                }else launchFilePicker(params);
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    if (!HOST.equals(request.getOrigin().getHost()) || !java.util.Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) { request.deny(); return; }
                    cameraRequest=request;
                    if (checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                    else requestPermissions(new String[]{Manifest.permission.CAMERA},41);
                });
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) { if(cameraRequest==request)cameraRequest=null; }
        });
        WebView.setWebContentsDebuggingEnabled(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view,String url) {
                if(pendingAuthLink!=null&&url!=null&&url.startsWith(HOME)){
                    String link=pendingAuthLink;pendingAuthLink=null;
                    view.evaluateJavascript("window.goodstuffAuthLink="+JSONObject.quote(link)
                        +";window.dispatchEvent(new CustomEvent('work-auth-link',{detail:window.goodstuffAuthLink}))",null);
                }
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!"https".equals(url.getScheme()) || !HOST.equals(url.getHost())) return null;
                String path = url.getPath();
                if (path == null || path.contains("..") || path.contains("\\") || !"GET".equals(request.getMethod())) return missing();
                String asset = path.equals("/") ? "index.html" : path.substring(1);
                try {
                    InputStream stream = getAssets().open(asset);
                    String mime = asset.endsWith(".js") || asset.endsWith(".mjs") ? "text/javascript" : asset.endsWith(".css") ? "text/css" : asset.endsWith(".html") ? "text/html" : asset.endsWith(".svg") ? "image/svg+xml" : asset.endsWith(".png") ? "image/png" : asset.endsWith(".webmanifest") ? "application/manifest+json" : "application/octet-stream";
                    Map<String,String> headers = new HashMap<>();
                    headers.put("X-Content-Type-Options", "nosniff");
                    headers.put("Cache-Control", "no-store");
                    return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, stream);
                } catch (Exception ignored) { return missing(); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if ("https".equals(url.getScheme()) && (HOST.equals(url.getHost()) || desktopHost!=null && desktopHost.equals(url.getHost()))) return false;
                if (request.hasGesture() && ("https".equals(url.getScheme()) || "http".equals(url.getScheme()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url)); } catch (ActivityNotFoundException ignored) { }
                }
                return true;
            }
        });
        setContentView(root);
        root.requestApplyInsets();
        String saved=getPreferences(MODE_PRIVATE).getString("desktop-url",null);
        if(getIntent()!=null&&getIntent().getData()!=null){receiveAuthLink(getIntent());}
        if(pendingAuthLink==null&&saved!=null){desktopHost=Uri.parse(saved).getHost();localAuthBridge(false);web.loadUrl(saved);}
        else {localAuthBridge(true);web.loadUrl(HOME);}
    }

    private void sendImeOverlap(WindowInsets insets) {
        if (Build.VERSION.SDK_INT < 30 || web == null) return;
        int ime = insets.getInsets(WindowInsets.Type.ime()).bottom;
        int bars = insets.getInsets(WindowInsets.Type.systemBars()).bottom;
        float overlap = Math.max(0, ime - bars) / getResources().getDisplayMetrics().density;
        web.evaluateJavascript("window.goodstuffImeInsets&&window.goodstuffImeInsets(" + overlap + ")", null);
    }

    private void finishFile(Uri[] result) {
        if(fileCallback!=null){fileCallback.onReceiveValue(result);fileCallback=null;}
        captureUri=null;
    }
    private void launchFilePicker(WebChromeClient.FileChooserParams params) {
        String[] types=params.getAcceptTypes();
        boolean photos=types!=null && types.length>0;
        if (photos) for (String type:types) {
            if (type==null || !type.trim().toLowerCase(java.util.Locale.ROOT).startsWith("image/")) { photos=false; break; }
        }
        boolean multiple=params.getMode()==WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        if (photos) {
            Intent images=new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);
            images.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,multiple);
            try { startActivityForResult(images,FILE_PICK); return; } catch (ActivityNotFoundException ignored) { }
        }
        Intent documents=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType(photos?"image/*":"*")
                .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,multiple);
        try { startActivityForResult(documents,FILE_PICK); }
        catch (ActivityNotFoundException error) { finishFile(null); }
    }
    private void launchCapture() {
        try{
            captureUri=CaptureProvider.create(this);
            Intent intent=new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT,captureUri);
            intent.setClipData(ClipData.newRawUri("Camera",captureUri));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            startActivityForResult(intent,PHOTO_CAPTURE);
        }catch(Exception error){finishFile(null);}
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode==AndroidUpdates.PERMISSION_REQUEST){if(updates!=null)updates.permissionReturned();return;}
        if(requestCode==BACKUP_SAVE){
            String address=pendingBackupUrl;pendingBackupUrl=null;
            if(resultCode==RESULT_OK&&data!=null&&data.getData()!=null&&address!=null){
                Uri destination=data.getData();
                String cookie=android.webkit.CookieManager.getInstance().getCookie(address);
                new Thread(()->{
                    try{
                        HttpsURLConnection connection=(HttpsURLConnection)new URL(address).openConnection();
                        connection.setInstanceFollowRedirects(false);
                        if(cookie!=null)connection.setRequestProperty("Cookie",cookie);
                        connection.setConnectTimeout(20000);connection.setReadTimeout(120000);
                        try(InputStream input=connection.getInputStream();OutputStream output=getContentResolver().openOutputStream(destination)){
                            if(output==null)throw new java.io.IOException("Cannot open destination");
                            byte[] buffer=new byte[65536];int count;
                            while((count=input.read(buffer))!=-1)output.write(buffer,0,count);
                        }finally{connection.disconnect();}
                    }catch(Exception failure){runOnUiThread(()->android.widget.Toast.makeText(this,"Could not save backup",android.widget.Toast.LENGTH_LONG).show());}
                }).start();
            }
            return;
        }
        if(requestCode==INVOICE_SAVE){
            byte[] bytes=pendingInvoice;pendingInvoice=null;
            if(resultCode==RESULT_OK&&data!=null&&data.getData()!=null&&bytes!=null){
                try(OutputStream output=getContentResolver().openOutputStream(data.getData())){
                    if(output!=null)output.write(bytes);
                }catch(Exception failure){android.widget.Toast.makeText(this,"Could not save invoice",android.widget.Toast.LENGTH_LONG).show();}
            }
            return;
        }
        if(requestCode==PHOTO_CAPTURE){finishFile(resultCode==RESULT_OK&&captureUri!=null?new Uri[]{captureUri}:null);return;}
        if(requestCode==FILE_PICK){
            if(resultCode!=RESULT_OK||data==null){finishFile(null);return;}
            ClipData clip=data.getClipData();
            if(clip!=null){Uri[] values=new Uri[clip.getItemCount()];for(int i=0;i<values.length;i++)values[i]=clip.getItemAt(i).getUri();finishFile(values);}
            else finishFile(data.getData()==null?null:new Uri[]{data.getData()});
        }
    }

    private WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", new HashMap<>(), new java.io.ByteArrayInputStream(new byte[0]));
    }

    private final class DesktopConnection {
        @JavascriptInterface public void checkUpdates() {
            runOnUiThread(() -> { if (updates != null) updates.check(true); });
        }
        @JavascriptInterface public void saveProfileBackup(String address){
            try{
                Uri uri=Uri.parse(address);
                if(desktopHost==null||!"https".equals(uri.getScheme())||!desktopHost.equals(uri.getHost())||uri.getPort()!=8443
                    ||uri.getUserInfo()!=null||uri.getQuery()!=null||uri.getFragment()!=null||uri.getPath()==null
                    ||!uri.getPath().matches("/api/profile-backup/download/[a-f0-9]{64}"))return;
                runOnUiThread(()->{
                    if(web.getUrl()==null||!web.getUrl().startsWith("https://"+desktopHost+":8443/"))return;
                    pendingBackupUrl=address;
                    Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,"Workbench-profile.wbp");
                    try{startActivityForResult(intent,BACKUP_SAVE);}catch(ActivityNotFoundException failure){pendingBackupUrl=null;}
                });
            }catch(Exception ignored){}
        }
        @JavascriptInterface public void saveLocalProfileBackup(String encoded){
            if(encoded==null||encoded.length()>27000000)return;
            try{
                byte[] bytes=Base64.decode(encoded,Base64.DEFAULT);
                runOnUiThread(()->{
                    if(web.getUrl()==null||!web.getUrl().startsWith(HOME))return;
                    pendingInvoice=bytes;
                    Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,"Workbench-device-profile.wbp");
                    try{startActivityForResult(intent,INVOICE_SAVE);}catch(ActivityNotFoundException failure){pendingInvoice=null;}
                });
            }catch(IllegalArgumentException ignored){}
        }
        @JavascriptInterface public void saveInvoice(String name,String encoded){
            if(desktopHost==null||name==null||!name.matches("(?:INV-[0-9]+|DRAFT)\\.pdf")||encoded==null||encoded.length()>27000000)return;
            try{
                byte[] bytes=Base64.decode(encoded,Base64.DEFAULT);
                if(bytes.length<5||!new String(bytes,0,5,StandardCharsets.US_ASCII).equals("%PDF-"))return;
                runOnUiThread(()->{
                    if(web.getUrl()==null||!web.getUrl().startsWith("https://"+desktopHost+":8443/"))return;
                    pendingInvoice=bytes;
                    Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/pdf").putExtra(Intent.EXTRA_TITLE,name);
                    try{startActivityForResult(intent,INVOICE_SAVE);}catch(ActivityNotFoundException failure){pendingInvoice=null;}
                });
            }catch(IllegalArgumentException ignored){}
        }
        @JavascriptInterface public void openExternal(String address) {
            try {
                Uri uri=Uri.parse(address);
                if (desktopHost==null || !"https".equals(uri.getScheme()) || !desktopHost.equals(uri.getHost())
                        || uri.getPort()!=8443 || uri.getUserInfo()!=null || uri.getQuery()!=null || uri.getFragment()!=null
                        || uri.getPath()==null || !uri.getPath().matches("/api/artifact-assets/[A-Za-z0-9_-]{43}/.+")
                        || java.util.Arrays.asList(uri.getPath().split("/")).contains("..") || uri.getPath().contains("\\"))
                    throw new IllegalArgumentException("Invalid preview link");
                runOnUiThread(() -> {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (ActivityNotFoundException ignored) { }
                });
            } catch (Exception ignored) { }
        }
        @JavascriptInterface public void openLocal() {
            getPreferences(MODE_PRIVATE).edit().remove("desktop-url").apply();
            desktopHost=null;
            runOnUiThread(() -> {localAuthBridge(true);web.loadUrl(HOME);});
        }
        @JavascriptInterface public void connect(String address) {
            try {
                Uri uri=Uri.parse(address);
                String host=uri.getHost();
                String fragment=uri.getFragment();
                if (!"https".equals(uri.getScheme()) || host==null || !host.endsWith(".ts.net")
                        || uri.getPort()!=8443 || uri.getAuthority().contains("@") || uri.getQuery()!=null
                        || fragment==null || !fragment.matches("pair=[A-Za-z0-9_-]{43}")
                        || (!"/".equals(uri.getPath()) && !"".equals(uri.getPath())))
                    throw new IllegalArgumentException("Enter the private HTTPS Tailscale URL from the desktop tray.");
                desktopHost=host;
                getPreferences(MODE_PRIVATE).edit().putString("desktop-url","https://"+host+":8443/").apply();
                runOnUiThread(() -> {localAuthBridge(false);web.loadUrl("https://"+host+":8443/"+(fragment==null?"":"#"+fragment));});
            }catch(Exception failure){
                String message=failure.getMessage()==null?"Invalid desktop address":failure.getMessage();
                runOnUiThread(() -> web.evaluateJavascript("window.goodstuffDesktopError("+JSONObject.quote(message)+")",null));
            }
        }
    }

    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] grantResults) {
        super.onRequestPermissionsResult(requestCode,permissions,grantResults);
        if(requestCode==42){if(grantResults.length>0&&grantResults[0]==PackageManager.PERMISSION_GRANTED)launchCapture();else finishFile(null);return;}
        if(requestCode==41 && cameraRequest!=null){
            if(grantResults.length>0&&grantResults[0]==PackageManager.PERMISSION_GRANTED)cameraRequest.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else cameraRequest.deny();
            cameraRequest=null;
        }
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("!window.dispatchEvent(new Event('goodstuff-modal-back',{cancelable:true}))", handled -> {
            if ("true".equals(handled)) return;
            continueBackNavigation();
        });
    }

    private void continueBackNavigation() {
        web.evaluateJavascript("window.goodstuffBack ? window.goodstuffBack() : false", result -> {
            if ("true".equals(result)) return;
            if (desktopHost!=null && web.getUrl()!=null && !web.getUrl().startsWith(HOME)) {
                if (exitPairDialog!=null && exitPairDialog.isShowing()) return;
                exitPairDialog=new AlertDialog.Builder(this)
                    .setTitle("Exit paired mode?")
                    .setMessage("Return to the pairing screen? Your saved pairing will remain available.")
                    .setNegativeButton("Stay paired",null)
                    .setPositiveButton("Exit paired mode",(dialog,which)->{
                        desktopHost=null;
                        localAuthBridge(true);
                        web.loadUrl(HOME);
                    }).create();
                exitPairDialog.setOnDismissListener(dialog->exitPairDialog=null);
                exitPairDialog.show();
            } else super.onBackPressed();
        });
    }

    @Override protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}

