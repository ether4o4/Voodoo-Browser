package com.ether4o4.voodoo;

import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class BrowsingHistory {
    private static final String KEY="browsing_history_v1";
    private static final int LIMIT=200;

    private BrowsingHistory(){}

    static boolean allows(String url){
        String host=RecentSites.host(url);
        return host!=null&&!host.endsWith(ExtensionHost.SUFFIX);
    }

    static JSONArray read(SharedPreferences prefs){
        JSONArray entries=new JSONArray();
        try{
            JSONArray stored=new JSONArray(prefs.getString(KEY,"[]"));
            for(int i=0;i<stored.length()&&entries.length()<LIMIT;i++){
                JSONObject entry=stored.optJSONObject(i);
                if(entry!=null&&allows(entry.optString("url")))entries.put(entry);
            }
        }catch(JSONException ignored){}
        return entries;
    }

    static void record(SharedPreferences prefs,String url,String title){
        if(!allows(url))return;
        RecentSites.Site site=RecentSites.site(url,title,null);
        JSONArray previous=read(prefs);
        try{
            JSONArray next=new JSONArray().put(new JSONObject().put("url",site.url).put("title",site.title));
            for(int i=0;i<previous.length()&&next.length()<LIMIT;i++){
                JSONObject entry=previous.getJSONObject(i);
                if(!url.equals(entry.optString("url")))next.put(entry);
            }
            prefs.edit().putString(KEY,next.toString()).apply();
        }catch(JSONException ignored){}
    }

    static void clear(SharedPreferences prefs){prefs.edit().remove(KEY).apply();}
}
