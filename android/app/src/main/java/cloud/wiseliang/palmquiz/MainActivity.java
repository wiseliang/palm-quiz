package cloud.wiseliang.palmquiz;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Intent;
import android.content.BroadcastReceiver;
import android.content.IntentFilter;
import android.content.Context;
import android.database.Cursor;
import android.os.Build;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.view.View;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;

public class MainActivity extends Activity {
 private WebView web;
 private final Set<Long> templateDownloads=new HashSet<>();
 private final BroadcastReceiver downloadComplete=new BroadcastReceiver(){
  @Override public void onReceive(Context context,Intent intent){
   long id=intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID,-1);if(!templateDownloads.contains(id))return;
   DownloadManager dm=(DownloadManager)getSystemService(DOWNLOAD_SERVICE);
   try(Cursor c=dm.query(new DownloadManager.Query().setFilterById(id))){
    if(c==null||!c.moveToFirst())return;int status=c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
    if(status!=DownloadManager.STATUS_SUCCESSFUL&&status!=DownloadManager.STATUS_FAILED)return;templateDownloads.remove(id);
    if(status==DownloadManager.STATUS_FAILED){Toast.makeText(MainActivity.this,"模板下载失败，请检查网络后重试",Toast.LENGTH_LONG).show();return;}
    Uri uri=dm.getUriForDownloadedFile(id);if(uri==null){Toast.makeText(MainActivity.this,"下载完成，请从系统下载通知打开模板",Toast.LENGTH_LONG).show();return;}
    new AlertDialog.Builder(MainActivity.this).setTitle("模板下载完成").setMessage("已保存至掌心刷题的应用下载目录。可打开编辑，或分享保存到其他位置。重复下载会保留为新文件。")
     .setPositiveButton("打开模板",(d,w)->openTemplate(uri,false)).setNegativeButton("分享 / 另存",(d,w)->openTemplate(uri,true)).setNeutralButton("关闭",null).show();
   }catch(Exception e){Toast.makeText(MainActivity.this,"无法读取下载结果，请查看系统下载通知",Toast.LENGTH_LONG).show();}
  }
 };
 private void openTemplate(Uri uri,boolean share){
  try{Intent intent=new Intent(share?Intent.ACTION_SEND:Intent.ACTION_VIEW);if(share){intent.setType("text/csv");intent.putExtra(Intent.EXTRA_STREAM,uri);}else intent.setDataAndType(uri,"text/csv");intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);startActivity(Intent.createChooser(intent,share?"分享或保存模板":"打开模板"));}
  catch(Exception e){if(!share)openTemplate(uri,true);else Toast.makeText(this,"未找到可以接收模板的应用",Toast.LENGTH_LONG).show();}
 }

 private ValueCallback<Uri[]> chooser;
 private static final String HOST="wiseliang.cloud", PREFIX="/palm-quiz/";
 private static final Set<String> ASSETS=new HashSet<>(Arrays.asList("index.html","app.js","diagrams.js","ui.js","study.js","learning.js","review-session.js","learning-view.js","quote.js","math.js","illustrations.js","vendor/katex/katex.mjs","vendor/katex/katex.min.css","brand.svg","fonts/Manrope-VF.ttf","style.css","import-template.csv"));
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  if(Build.VERSION.SDK_INT>=33)registerReceiver(downloadComplete,new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),Context.RECEIVER_EXPORTED);else registerReceiver(downloadComplete,new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE));
  getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
  web=new WebView(this);web.setBackgroundColor(Color.rgb(245,242,235));setContentView(web);
  WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(true);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);settings.setSupportMultipleWindows(false);settings.setMediaPlaybackRequiresUserGesture(true);
  CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
    Uri u=req.getUrl();if(!"https".equals(u.getScheme())||!HOST.equals(u.getHost())||!u.getPath().startsWith(PREFIX))return null;
    String name=u.getPath().substring(PREFIX.length());if(name.isEmpty())name="index.html";
    if(!ASSETS.contains(name)&&!name.matches("vendor/katex/fonts/KaTeX_[A-Za-z0-9-]+\\.(woff2|woff|ttf)"))return null;
    try{String mime=name.endsWith(".html")?"text/html":(name.endsWith(".js")||name.endsWith(".mjs"))?"text/javascript":name.endsWith(".css")?"text/css":name.endsWith(".svg")?"image/svg+xml":name.endsWith(".woff2")?"font/woff2":name.endsWith(".woff")?"font/woff":name.endsWith(".ttf")?"font/ttf":"text/csv";
     Map<String,String> headers=new HashMap<>();headers.put("Cache-Control","no-cache");headers.put("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; frame-src 'none'");headers.put("X-Content-Type-Options","nosniff");
     return new WebResourceResponse(mime,"UTF-8",200,"OK",headers,getAssets().open(name));
    }catch(IOException e){return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
   }
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
    Uri u=req.getUrl();if("https".equals(u.getScheme())&&HOST.equals(u.getHost())&&u.getPath().startsWith(PREFIX))return false;
    if("https".equals(u.getScheme())){try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception e){}}return true;
   }
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams params){
    if(chooser!=null)chooser.onReceiveValue(null);chooser=callback;
    Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType("*/*");intent.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"text/*","application/json","application/pdf","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","application/vnd.openxmlformats-officedocument.wordprocessingml.document","image/png","image/jpeg"});
    try{startActivityForResult(intent,100);}catch(Exception e){chooser.onReceiveValue(null);chooser=null;Toast.makeText(MainActivity.this,"未找到文件选择器",Toast.LENGTH_LONG).show();}return true;
   }
   @Override public boolean onJsConfirm(WebView v,String url,String message,JsResult result){new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("确定",(d,w)->result.confirm()).setNegativeButton("取消",(d,w)->result.cancel()).setOnCancelListener(d->result.cancel()).show();return true;}
   @Override public boolean onJsAlert(WebView v,String url,String message,JsResult result){new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("知道了",(d,w)->result.confirm()).setOnCancelListener(d->result.confirm()).show();return true;}
  });
  web.setDownloadListener((url,agent,disposition,mime,size)->{Uri uri=Uri.parse(url);if(!"https".equals(uri.getScheme())||!HOST.equals(uri.getHost()))return;try{DownloadManager.Request r=new DownloadManager.Request(uri);r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);r.setDestinationInExternalFilesDir(MainActivity.this,Environment.DIRECTORY_DOWNLOADS,"import-template-"+System.currentTimeMillis()+".csv");long id=((DownloadManager)getSystemService(DOWNLOAD_SERVICE)).enqueue(r);templateDownloads.add(id);Toast.makeText(MainActivity.this,"模板下载中，完成后可打开或分享，文件保存在应用下载目录",Toast.LENGTH_LONG).show();}catch(Exception e){Toast.makeText(MainActivity.this,"下载失败，请稍后重试",Toast.LENGTH_LONG).show();}});
  web.loadUrl("https://"+HOST+PREFIX+"index.html");
 }
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request==100&&chooser!=null){chooser.onReceiveValue(result==RESULT_OK&&data!=null?new Uri[]{data.getData()}:null);chooser=null;}}
 @Override public void onBackPressed(){web.evaluateJavascript("(function(){var b=document.querySelector('[data-action=back]');if(b){b.click();return true;}var n=document.querySelector('[data-nav=home]');if(n&&!n.classList.contains('active')){n.click();return true;}return false;})()",value->{if(!"true".equals(value))new AlertDialog.Builder(this).setMessage("退出掌心刷题？").setPositiveButton("退出",(d,w)->finish()).setNegativeButton("继续学习",null).show();});}
 @Override protected void onDestroy(){unregisterReceiver(downloadComplete);if(chooser!=null)chooser.onReceiveValue(null);web.destroy();super.onDestroy();}
}
