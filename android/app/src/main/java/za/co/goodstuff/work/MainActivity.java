package za.co.goodstuff.work;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.Manifest;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.view.WindowInsets;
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
import java.io.ByteArrayOutputStream;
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
    private String desktopHost;
    private PermissionRequest cameraRequest;
    private ValueCallback<Uri[]> fileCallback;
    private Uri captureUri;
    private static final int FILE_PICK=51, PHOTO_CAPTURE=52;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xff101412);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff101412);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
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
        web.addJavascriptInterface(new ProviderNetwork(), "GoodstuffNetwork");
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
                }else try{startActivityForResult(params.createIntent(),FILE_PICK);}
                catch(ActivityNotFoundException error){finishFile(null);}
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
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!"https".equals(url.getScheme()) || !HOST.equals(url.getHost())) return null;
                String path = url.getPath();
                if (path == null || path.contains("..") || path.contains("\\") || !"GET".equals(request.getMethod())) return missing();
                String asset = path.equals("/") ? "index.html" : path.substring(1);
                try {
                    InputStream stream = getAssets().open(asset);
                    String mime = asset.endsWith(".js") ? "text/javascript" : asset.endsWith(".css") ? "text/css" : asset.endsWith(".html") ? "text/html" : asset.endsWith(".svg") ? "image/svg+xml" : asset.endsWith(".png") ? "image/png" : asset.endsWith(".webmanifest") ? "application/manifest+json" : "application/octet-stream";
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
        if(saved!=null){desktopHost=Uri.parse(saved).getHost();web.loadUrl(saved);}else web.loadUrl(HOME);
    }

    private void finishFile(Uri[] result) {
        if(fileCallback!=null){fileCallback.onReceiveValue(result);fileCallback=null;}
        captureUri=null;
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
            runOnUiThread(() -> web.loadUrl(HOME));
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
                runOnUiThread(() -> web.loadUrl("https://"+host+":8443/"+(fragment==null?"":"#"+fragment)));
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

    private final class ProviderNetwork {
        @JavascriptInterface public void request(String id, String address, String method, String headersJson, String body) {
            new Thread(() -> {
                int status = 0;
                String type = "application/json", result = "", error = null;
                HttpsURLConnection connection = null;
                try {
                    URL url = new URL(address);
                    if (!"https".equals(url.getProtocol()) || !"opencode.ai".equals(url.getHost())
                            || !url.getPath().startsWith("/inference/go/") || url.getUserInfo() != null)
                        throw new IllegalArgumentException("Unsupported provider URL.");
                    if (!"GET".equals(method) && !"POST".equals(method)) throw new IllegalArgumentException("Unsupported request method.");
                    if (body.length() > 1_000_000) throw new IllegalArgumentException("Request is too large.");
                    connection = (HttpsURLConnection) url.openConnection();
                    connection.setInstanceFollowRedirects(false);
                    connection.setConnectTimeout(15000);
                    connection.setReadTimeout(90000);
                    connection.setRequestMethod(method);
                    JSONObject headers = new JSONObject(headersJson);
                    for (java.util.Iterator<String> keys = headers.keys(); keys.hasNext();) {
                        String key = keys.next();
                        if (key.matches("[A-Za-z0-9-]{1,80}") && !key.equalsIgnoreCase("host") && !key.equalsIgnoreCase("content-length"))
                            connection.setRequestProperty(key,headers.getString(key));
                    }
                    if ("POST".equals(method)) {
                        connection.setDoOutput(true);
                        try (OutputStream out = connection.getOutputStream()) { out.write(body.getBytes(StandardCharsets.UTF_8)); }
                    }
                    status = connection.getResponseCode();
                    String responseType = connection.getContentType();
                    if (responseType != null) type = responseType;
                    InputStream input = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
                    if (input != null) try (InputStream stream = input; ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                        byte[] chunk = new byte[8192]; int count;
                        while ((count = stream.read(chunk)) != -1) {
                            if (bytes.size() + count > 8_000_000) throw new IllegalStateException("Provider response is too large.");
                            bytes.write(chunk,0,count);
                        }
                        result = Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP);
                    }
                } catch (Exception failure) { error = failure.getMessage() == null ? "Provider connection failed." : failure.getMessage(); }
                finally { if (connection != null) connection.disconnect(); }
                final String script = "window.goodstuffNativeResponse("+JSONObject.quote(id)+","+status+","
                        +JSONObject.quote(type)+","+JSONObject.quote(result)+","+JSONObject.quote(error)+")";
                runOnUiThread(() -> { if (web != null) web.evaluateJavascript(script,null); });
            },"goodstuff-provider").start();
        }
    }

    @Override public void onBackPressed() {
        if (desktopHost!=null && web.getUrl()!=null && !web.getUrl().startsWith(HOME)) {
            desktopHost=null;web.loadUrl(HOME);return;
        }
        web.evaluateJavascript("window.goodstuffBack ? window.goodstuffBack() : false", result -> {
            if (!"true".equals(result)) super.onBackPressed();
        });
    }

    @Override protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
