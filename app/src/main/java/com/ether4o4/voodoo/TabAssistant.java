package com.ether4o4.voodoo;

import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.text.InputFilter;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebView;
import android.widget.*;
import org.json.*;
import java.util.UUID;

/** A native chat surface. Website content never receives provider credentials or chat controls. */
final class TabAssistant {
    private final MainActivity a;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Button bubble, send;
    private final LinearLayout panel;
    private final ScrollView scroll;
    private final TextView status, transcript;
    private final EditText input;
    private WebView tab;
    private String origin="", request="", waiting="", network="", lastAction="", providerId="";
    private String pendingOp="";
    private int generation, actions;
    private boolean busy, awaitingNavigation;
    private JSONObject page, profile;
    private final StringBuilder conversation = new StringBuilder();
    private android.app.AlertDialog approval;

    TabAssistant(MainActivity activity) {
        a=activity;
        bubble=a.button("AI",this::toggle);
        bubble.setTextColor(MainActivity.SEAFOAM);
        bubble.setBackground(a.rounded(0xff162921,MainActivity.SEAFOAM));
        bubble.setContentDescription("Open tab assistant");
        panel=new LinearLayout(a);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(a.dp(10),a.dp(4),a.dp(10),a.dp(4));
        panel.setBackground(a.rounded(0xff19151d,MainActivity.SEAFOAM));
        panel.setElevation(a.dp(8));
        LinearLayout header=new LinearLayout(a);
        status=new TextView(a);status.setTextColor(MainActivity.SEAFOAM);
        header.addView(status,new LinearLayout.LayoutParams(0,-2,1));
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.addView(a.button("Hide",this::toggle));panel.addView(header);
        scroll=new ScrollView(a);transcript=new TextView(a);
        transcript.setTextIsSelectable(true);transcript.setTextColor(MainActivity.INK);
        scroll.addView(transcript);panel.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout skills=new LinearLayout(a);
        skills.addView(a.button("Summarize",()->start("Summarize this page.",true)));
        skills.addView(a.button("Find",()->prefill("Find ")));
        skills.addView(a.button("Interact",()->prefill("Help me ")));
        panel.addView(skills);
        LinearLayout row=new LinearLayout(a);
        input=new EditText(a);input.setSingleLine(true);input.setHint("Ask about this tab");
        input.setFilters(new InputFilter[]{new InputFilter.LengthFilter(4000)});
        input.setTextColor(MainActivity.INK);input.setHintTextColor(MainActivity.MUTED);
        input.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_SEND);
        input.setOnEditorActionListener((v,id,e)->{if(!busy)start(input.getText().toString(),false);return true;});
        row.addView(input,new LinearLayout.LayoutParams(0,-2,1));
        send=a.button("Send",()->{if(busy)stop("Stopped.");else start(input.getText().toString(),false);});
        row.addView(send);panel.addView(row);
        a.content.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{if(b-t!=ob-ot && panel.getParent()!=null)sizePanel();});
    }

    private void prefill(String prefix){if(!busy){input.setText(prefix);input.setSelection(prefix.length());input.requestFocus();}}
    private String website(String url){
        try{
            if(a.privacy.active || a.extensions.extId(Uri.parse(url).getHost())!=null)return "";
            return BridgePolicy.origin(url);
        }catch(Exception e){return "";}
    }
    void attach(WebView view){
        reset();tab=view;origin=website(a.tabUrl(view));
        FrameLayout.LayoutParams pos=new FrameLayout.LayoutParams(a.dp(48),a.dp(48),Gravity.BOTTOM|Gravity.END);
        pos.setMargins(0,0,a.dp(10),a.dp(10));a.content.addView(bubble,pos);
        a.content.addView(panel,new FrameLayout.LayoutParams(-1,a.dp(260),Gravity.BOTTOM));
        panel.setVisibility(View.GONE);bubble.setVisibility(origin.isEmpty()?View.GONE:View.VISIBLE);
    }
    private void sizePanel(){
        int height=a.content.getHeight();if(height==0)return;
        FrameLayout.LayoutParams params=(FrameLayout.LayoutParams)panel.getLayoutParams();
        int desired=Math.min(height,Math.min(a.dp(360),Math.max(a.dp(185),height/2)));
        if(params.height!=desired){params.height=desired;panel.setLayoutParams(params);}
    }
    void open(){if(panel.getVisibility()!=View.VISIBLE&&!origin.isEmpty())toggle();}
    boolean hide(){if(panel.getVisibility()!=View.VISIBLE)return false;toggle();return true;}
    private void toggle(){
        if(panel.getVisibility()==View.VISIBLE){
            if(busy)stop("Stopped.");panel.setVisibility(View.GONE);bubble.setVisibility(View.VISIBLE);
        }else{
            if(tab!=a.current || origin.isEmpty())return;
            panel.setVisibility(View.VISIBLE);bubble.setVisibility(View.GONE);sizePanel();provider();
            if(!busy)status.setText(providerName()+" · "+Uri.parse(origin).getHost());
            if(conversation.length()==0)transcript.setText("Send a question to share this tab’s page text and controls with "+providerName()+".");
        }
    }
    private void provider(){
        JSONObject chat=a.object(a.prefs.getString("studio","{}")).optJSONObject("chat");
        String id=chat==null?"venice":chat.optString("provider","venice");
        if(!id.equals(providerId)){conversation.setLength(0);providerId=id;}
        profile=a.object(a.prefs.getString("profiles","{}")).optJSONObject(id);
    }
    private String providerName(){return profile==null?providerId:profile.optString("name",providerId);}
    private void say(String text){
        if(conversation.length()>0)conversation.append("\n\n");
        conversation.append(text);
        if(conversation.length()>24000)conversation.delete(0,conversation.length()-22000);
        transcript.setText(conversation.toString());scroll.post(()->scroll.fullScroll(View.FOCUS_DOWN));
    }
    private void cancel(){
        generation++;clickSettling=false;busy=false;awaitingNavigation=false;waiting="";pendingOp="";page=null;
        if(!network.isEmpty())a.ai.cancel(network);network="";
        if(approval!=null){approval.dismiss();approval=null;}
        send.setText("Send");handler.removeCallbacksAndMessages(null);
    }
    private void stop(String reason){cancel();status.setText(providerName()+" · "+Uri.parse(origin).getHost());if(!reason.isEmpty())say(reason);}
    void reset(){cancel();conversation.setLength(0);input.setText("");transcript.setText("");tab=null;origin="";}
    void background(){if(busy)stop("Paused. Send another request to continue.");}
    void navigation(WebView view,String url){
        if(view!=tab)return;
        String next=website(url);
        if(!next.equals(origin)){
            reset();tab=view;origin=next;panel.setVisibility(View.GONE);bubble.setVisibility(next.isEmpty()?View.GONE:View.VISIBLE);
        }else if(busy){
            if(awaitingNavigation || pendingOp.equals("click") || clickSettling){
                waiting="";pendingOp="";awaitingNavigation=true;page=null;
                lastAction="A click started navigation. Inspect the destination.";
                status.setText("Waiting for page…");
                int turn=generation;handler.postDelayed(()->{if(turn==generation&&awaitingNavigation)stop("Page load timed out.");},20000);
            }else stop("The page changed. Send again to use the new page.");
        }
    }
    void finished(WebView view,String url){
        if(awaitingNavigation && view==tab && origin.equals(website(url)) && url.equals(view.getUrl())){
            awaitingNavigation=false;scheduleRead(150);
        }
    }
    private int readSequence;
    private void scheduleRead(int delay){
        int turn=generation,sequence=++readSequence;handler.postDelayed(()->{if(busy&&turn==generation&&sequence==readSequence&&!awaitingNavigation)read();},delay);
    }
    private boolean current(){return busy && a.alive && tab!=null && tab==a.current && !origin.isEmpty() && origin.equals(website(tab.getUrl()));}
    private void start(String prompt,boolean summarize){
        if(busy||prompt.trim().isEmpty())return;
        provider();
        if(profile==null){say("Choose a provider and save its model in AI chat → API keys.");return;}
        request=prompt.trim();input.setText("");actions=0;lastAction="";busy=true;generation++;
        readOnly=summarize;
        say("You · "+request);send.setText("Stop");read();
    }
    private boolean readOnly, clickSettling;
    private void read(){
        clickSettling=false;
        try{dispatch(new JSONObject().put("op","read_page"));}
        catch(Exception e){stop(e.getMessage());}
    }
    private void dispatch(JSONObject command)throws Exception{
        if(!current())throw new Exception("This tab is no longer available.");
        String id="bubble-"+UUID.randomUUID();waiting=id;pendingOp=command.getString("op");
        status.setText(pendingOp.equals("read_page")?"Reading page…":"Using "+pendingOp+"…");
        command.put("id",id);
        MainActivity.bridge(a).assistantCommand(tab,origin,command);
        handler.postDelayed(()->{if(id.equals(waiting))stop("Page did not respond. Check the tab before retrying.");},8500);
    }
    boolean receive(WebView view,JSONObject message){
        if(waiting.isEmpty() || !waiting.equals(message.optString("id")) || view!=tab)return false;
        String op=pendingOp;waiting="";pendingOp="";
        if(!current()){stop("Tab changed.");return true;}
        try{
            if(!message.getBoolean("ok"))throw new Exception(message.optString("error","Page tool failed."));
            JSONObject result=message.getJSONObject("data");
            if(op.equals("read_page")){page=result;ask();}
            else{clickSettling=op.equals("click");lastAction=op+" returned "+result;scheduleRead(450);}
        }catch(Exception e){stop(e.getMessage());}
        return true;
    }
    private void ask()throws Exception{
        JSONObject context=AssistantTools.context(page);
        String history=conversation.substring(Math.max(0,conversation.length()-8000));
        JSONObject turn=new JSONObject().put("website",origin).put("chat",history).put("request",request)
            .put("previousToolResult",lastAction).put("page",context);
        String instructions=AssistantTools.SYSTEM+(readOnly?" This is a summary. Return an answer only.":"");
        JSONObject payload=new JSONObject().put("system",instructions).put("messages",new JSONArray().put(new JSONObject()
            .put("role","user").put("content",turn.toString())));
        JSONObject selected=profile;String key=a.keys.get(providerId,selected.getString("base"));
        String id="assistant-"+UUID.randomUUID();network=id;a.ai.reserve(id);
        int version=generation;status.setText(providerName()+" is thinking…");
        a.io.execute(()->{
            try{
                JSONObject response=a.ai.request(id,selected,key,payload,false);
                if(response.optBoolean("truncated"))throw new Exception("The model response was cut short.");
                JSONObject tool=AssistantTools.parse(response.getString("text"));
                a.runOnUiThread(()->{if(generation!=version)return;network="";handle(tool);});
            }catch(Exception e){
                String reason=e.getMessage()==null?"Provider request failed.":e.getMessage();
                String safe=key.isEmpty()?reason:reason.replace(key,"[redacted]");
                a.runOnUiThread(()->{if(generation==version)stop(safe);});
            }
        });
    }
    private void handle(JSONObject tool){
        try{
            if(!current())throw new Exception("The tab changed.");
            String op=tool.getString("op");
            if(op.equals("answer")){stop("");say(providerName()+" · "+tool.getString("text"));return;}
            if(readOnly)throw new Exception("The model returned an action for a summary.");
            if(++actions>6)throw new Exception("Reached six actions. Send another request to continue.");
            JSONObject command=new JSONObject().put("op",op).put("documentId",page.getString("documentId"));
            if(op.equals("scroll")){dispatch(command.put("pixels",tool.getInt("pixels")));return;}
            String ref=tool.getString("ref");JSONObject target=AssistantTools.target(page,ref);
            command.put("ref",ref).put("snapshotId",page.getString("snapshotId"));
            String name=target.optString("name").trim();
            String detail=origin+"\n"+target.optString("role")+" · "+(name.isEmpty()?ref:name);
            if(op.equals("type")){command.put("text",tool.getString("text"));detail+="\n\n"+tool.getString("text");}
            status.setText("Review "+op);
            approval=new android.app.AlertDialog.Builder(a).setTitle(op.equals("type")?"Type this text?":"Tap this control?")
                .setMessage(detail).setPositiveButton(op.equals("type")?"Type":"Tap",(d,w)->{
                    approval=null;try{dispatch(command);}catch(Exception e){stop(e.getMessage());}
                }).setNegativeButton("Cancel",(d,w)->stop("Action cancelled."))
                .setOnCancelListener(d->stop("Action cancelled.")).show();
        }catch(Exception e){stop(e.getMessage());}
    }
}
