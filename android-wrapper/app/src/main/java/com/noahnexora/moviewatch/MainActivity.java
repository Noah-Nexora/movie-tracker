package com.noahnexora.moviewatch;
import android.app.*; import android.os.*; import android.webkit.*; import android.view.*; import android.content.*; import android.net.Uri;
public class MainActivity extends Activity {
 WebView web; ValueCallback<Uri[]> chooser;
 public void onCreate(Bundle b){super.onCreate(b); web=new WebView(this); web.getSettings().setJavaScriptEnabled(true); web.getSettings().setDomStorageEnabled(true); web.getSettings().setAllowFileAccess(true); web.setWebChromeClient(new WebChromeClient(){public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> c,FileChooserParams p){chooser=c;startActivityForResult(p.createIntent(),7);return true;}}); web.loadUrl(sharedUrl(getIntent()));setContentView(web);}
 private String sharedUrl(Intent i){ String u="https://noah-nexora.github.io/movie-tracker/"; if(i!=null && Intent.ACTION_SEND.equals(i.getAction())){String t=i.getStringExtra(Intent.EXTRA_TEXT); if(t!=null && t.startsWith("http")) return u+"?url="+Uri.encode(t);} return u; }
 protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);web.loadUrl(sharedUrl(i));}
 protected void onActivityResult(int r,int c,Intent d){if(r==7&&chooser!=null){chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(c,d));chooser=null;}super.onActivityResult(r,c,d);}
}
