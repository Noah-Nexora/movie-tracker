package com.noahnexora.moviewatch;
import android.app.*; import android.os.*; import android.webkit.*; import android.view.*; import android.content.*; import android.net.Uri;
public class MainActivity extends Activity {
 WebView web; ValueCallback<Uri[]> chooser;
 @Override public void onCreate(Bundle b){super.onCreate(b);web=new WebView(this);WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(true);s.setLoadsImagesAutomatically(true);s.setBlockNetworkImage(false);s.setCacheMode(WebSettings.LOAD_NO_CACHE);s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);web.clearCache(true);web.setWebChromeClient(new WebChromeClient(){@Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> c,FileChooserParams p){chooser=c;startActivityForResult(p.createIntent(),7);return true;}});web.loadUrl(sharedUrl(getIntent()));setContentView(web);}
 private String sharedUrl(Intent i){String u="https://noah-nexora.github.io/movie-tracker/?v=meta1";if(i!=null&&Intent.ACTION_SEND.equals(i.getAction())){String t=i.getStringExtra(Intent.EXTRA_TEXT);if(t!=null&&t.startsWith("http"))return u+"&url="+Uri.encode(t);}return u;}
 @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);web.loadUrl(sharedUrl(i));}
 @Override protected void onActivityResult(int r,int c,Intent d){if(r==7&&chooser!=null){chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(c,d));chooser=null;}super.onActivityResult(r,c,d);}
}