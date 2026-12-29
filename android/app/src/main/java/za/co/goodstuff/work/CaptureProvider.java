package za.co.goodstuff.work;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

public final class CaptureProvider extends ContentProvider {
    static Uri create(android.content.Context context) throws java.io.IOException {
        File dir=new File(context.getCacheDir(),"captures");
        if(!dir.exists()&&!dir.mkdirs())throw new java.io.IOException("Cannot create camera cache");
        File file=File.createTempFile("photo-", ".jpg",dir);
        return new Uri.Builder().scheme("content").authority(context.getPackageName()+".captures").appendPath(file.getName()).build();
    }
    private File file(Uri uri) {
        String name=uri.getLastPathSegment();
        if(name==null||!name.matches("photo-[a-zA-Z0-9]+\\.jpg"))throw new IllegalArgumentException("Invalid capture");
        return new File(new File(getContext().getCacheDir(),"captures"),name);
    }
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri uri){return "image/jpeg";}
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(file(uri),ParcelFileDescriptor.parseMode(mode));
    }
    @Override public Cursor query(Uri uri,String[] projection,String selection,String[] args,String sort) {
        File file=file(uri);
        String[] columns=projection==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection;
        MatrixCursor cursor=new MatrixCursor(columns);Object[] row=new Object[columns.length];
        for(int i=0;i<columns.length;i++){
            if(OpenableColumns.DISPLAY_NAME.equals(columns[i]))row[i]=file.getName();
            else if(OpenableColumns.SIZE.equals(columns[i]))row[i]=file.length();
        }
        cursor.addRow(row);return cursor;
    }
    @Override public Uri insert(Uri uri,ContentValues values){throw new UnsupportedOperationException();}
    @Override public int update(Uri uri,ContentValues values,String selection,String[] args){throw new UnsupportedOperationException();}
    @Override public int delete(Uri uri,String selection,String[] args){throw new UnsupportedOperationException();}
}
