package za.co.goodstuff.work;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

public final class WorkAuthStorage {
    private final SharedPreferences prefs;
    private static final String ALIAS="goodstuff-work-auth-v1";
    WorkAuthStorage(Context context) { prefs=context.getSharedPreferences(ALIAS,Context.MODE_PRIVATE); }
    private synchronized SecretKey key() throws Exception {
        KeyStore store=KeyStore.getInstance("AndroidKeyStore"); store.load(null);
        if(store.containsAlias(ALIAS)) return (SecretKey)store.getKey(ALIAS,null);
        KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }
    @JavascriptInterface public synchronized String read() {
        String encoded=prefs.getString("session",null); if(encoded==null)return null;
        try {
            byte[] bytes=Base64.decode(encoded,Base64.NO_WRAP);
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,bytes,0,12));
            return new String(cipher.doFinal(bytes,12,bytes.length-12),StandardCharsets.UTF_8);
        } catch(Exception error) { throw new IllegalStateException("Secure account storage is unavailable.",error); }
    }
    @JavascriptInterface public synchronized void write(String value) {
        if(value==null||value.length()>20000)throw new IllegalArgumentException("Invalid session.");
        if(value.isEmpty()){prefs.edit().remove("session").commit();return;}
        try {
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE,key());
            byte[] encrypted=cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)),iv=cipher.getIV();
            byte[] combined=new byte[iv.length+encrypted.length];
            System.arraycopy(iv,0,combined,0,iv.length);System.arraycopy(encrypted,0,combined,iv.length,encrypted.length);
            if(!prefs.edit().putString("session",Base64.encodeToString(combined,Base64.NO_WRAP)).commit())
                throw new IllegalStateException("Could not save session.");
        } catch(Exception error) { throw new IllegalStateException("Secure account storage is unavailable.",error); }
    }
}
