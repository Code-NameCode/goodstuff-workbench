const idPattern=/^[a-zA-Z0-9_-]{1,200}$/;
const safeId=id=>{if(!idPattern.test(String(id)))throw Error('Invalid item ID.');return encodeURIComponent(id);};
const clean=(value,max=500)=>String(value||'').slice(0,max);
const item=(id,title,subtitle='',url='')=>({id,title:clean(title)||'Untitled',subtitle:clean(subtitle),url:clean(url,2048)});
const youtube='https://youtube.googleapis.com/youtube/v3/';
const musicPlaylist=id=>'https://music.youtube.com/playlist?list='+safeId(id);

// Each connector has a fixed upstream origin. Queries and IDs never become URLs.
export function createConnectorReads({request,gmailBrowse,gmailThread}){
 async function json(id,url){return (await request(id,url)).json();}
 return {
  async browse(id,query='',cursor=''){
   query=clean(query);cursor=clean(cursor,2048);
   if(id==='gmail')return gmailBrowse(query,cursor);
   if(id==='ytmusic'){
    const url=new URL(youtube+'playlists');
    url.search=new URLSearchParams({part:'snippet,contentDetails',mine:'true',maxResults:'50',
     fields:'nextPageToken,items(id,snippet(title),contentDetails(itemCount))',...(cursor?{pageToken:cursor}:{})});
    const data=await json(id,url);
    const items=(data.items||[]).filter(playlist=>idPattern.test(playlist.id||'')).map(playlist=>
     item(playlist.id,playlist.snippet?.title,(playlist.contentDetails?.itemCount??0)+' items',musicPlaylist(playlist.id)));
    return {items,next:data.nextPageToken||null};
   }
   if(id==='gdrive'){
    const u=new URL('https://www.googleapis.com/drive/v3/files');
    u.search=new URLSearchParams({fields:'nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink)',pageSize:'50',
     q:"trashed = false"+(query?" and name contains '"+query.replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'":''),
     ...(cursor?{pageToken:cursor}:{})});
    const data=await json(id,u);
    return {items:(data.files||[]).map(f=>item(f.id,f.name,f.mimeType+' · '+(f.modifiedTime||''),f.webViewLink)),next:data.nextPageToken||null};
   }
   if(id==='canva'){
    const u=new URL('https://api.canva.com/rest/v1/designs');
    if(query)u.searchParams.set('query',query);
    if(cursor)u.searchParams.set('continuation',cursor);
    const data=await json(id,u);
    return {items:(data.items||[]).map(d=>item(d.id,d.title,d.updated_at?new Date(d.updated_at*1000).toLocaleDateString():'Canva design',d.urls?.view_url)),next:data.continuation||null};
   }
   if(id==='onedrive'){
    const base='https://graph.microsoft.com/v1.0/me/drive';
    const u=new URL(query?base+"/root/search(q='"+encodeURIComponent(query.replace(/'/g,"''"))+"')":base+'/root/children');
    u.searchParams.set('$top','50');
    // Graph next links are never accepted from the client as arbitrary URLs.
    if(cursor)u.searchParams.set('$skiptoken',cursor);
    const data=await json(id,u);
    let next=null;try{next=new URL(data['@odata.nextLink']).searchParams.get('$skiptoken');}catch{}
    return {items:(data.value||[]).map(f=>item(f.id,f.name,f.folder?'Folder':f.file?.mimeType||'File',f.webUrl)),next};
   }
   if(id==='gcalendar'){
    const u=new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
    u.search=new URLSearchParams({singleEvents:'true',orderBy:'startTime',timeMin:new Date().toISOString(),maxResults:'50',
     ...(query?{q:query}:{}),...(cursor?{pageToken:cursor}:{})});
    const data=await json(id,u);
    return {items:(data.items||[]).map(e=>item(e.id,e.summary,e.start?.dateTime||e.start?.date,e.htmlLink)),next:data.nextPageToken||null};
   }
   throw Error('Unknown connector.');
  },
  async read(id,key,cursor=''){
   const k=safeId(key);
   if(id==='ytmusic'){
    const playlistUrl=new URL(youtube+'playlists');
    playlistUrl.search=new URLSearchParams({part:'snippet',id:key,fields:'items(id,snippet(title,description))'});
    const metadata=(await json(id,playlistUrl)).items?.find(playlist=>playlist.id===key);
    if(!metadata)throw Error('This playlist is unavailable.');
    const itemsUrl=new URL(youtube+'playlistItems');
    itemsUrl.search=new URLSearchParams({part:'snippet',playlistId:key,maxResults:'50',fields:'nextPageToken,items(id,snippet(title,videoOwnerChannelTitle))',
     ...(cursor?{pageToken:clean(cursor,2048)}:{})});
    const data=await json(id,itemsUrl);
    return {id:key,title:clean(metadata.snippet?.title)||'Playlist',url:musicPlaylist(key),text:clean(metadata.snippet?.description,4000),
     items:(data.items||[]).map(entry=>item(entry.id,entry.snippet?.title||'Unavailable item',entry.snippet?.videoOwnerChannelTitle)),next:data.nextPageToken||null};
   }
   if(id==='gmail'){
    const t=await gmailThread(key);
    return {title:t.messages.at(-1)?.subject||'Gmail thread',text:t.messages.map(m=>m.from+' · '+m.date+'\n'+m.text).join('\n\n')};
   }
   if(id==='gdrive'){
    const base='https://www.googleapis.com/drive/v3/files/'+k;
    const meta=await json(id,base+'?fields=id,name,mimeType,webViewLink,modifiedTime');
    const formats={'application/vnd.google-apps.document':'text/plain','application/vnd.google-apps.spreadsheet':'text/csv','application/vnd.google-apps.presentation':'application/pdf'};
    const mime=formats[meta.mimeType];
    if(mime&&mime!=='application/pdf'){
     const r=await request(id,base+'/export?mimeType='+encodeURIComponent(mime));
     return {title:meta.name,url:meta.webViewLink,text:(await boundedText(r)).slice(0,60000)};
    }
    if(/^text\/|application\/json/.test(meta.mimeType||'')){
     const r=await request(id,base+'?alt=media');return {title:meta.name,url:meta.webViewLink,text:await boundedText(r)};
    }
    return {title:meta.name,url:meta.webViewLink,text:'File type: '+meta.mimeType+'\nOpen the link to view this file.'};
   }
   if(id==='canva'){
    const data=await json(id,'https://api.canva.com/rest/v1/designs/'+k);
    const d=data.design||data;
    return {title:d.title||'Canva design',url:d.urls?.view_url,text:JSON.stringify(d,null,2)};
   }
   if(id==='onedrive'){
    const base='https://graph.microsoft.com/v1.0/me/drive/items/'+k;
    const meta=await json(id,base);
    if(meta.file?.mimeType?.startsWith('text/')){
     const r=await request(id,base+'/content');return {title:meta.name,url:meta.webUrl,text:await boundedText(r)};
    }
    return {title:meta.name,url:meta.webUrl,text:JSON.stringify({name:meta.name,file:meta.file,folder:meta.folder},null,2)};
   }
   if(id==='gcalendar'){
    const e=await json(id,'https://www.googleapis.com/calendar/v3/calendars/primary/events/'+k);
    return {title:e.summary||'Calendar event',url:e.htmlLink,text:JSON.stringify(e,null,2)};
   }
   throw Error('Unknown connector.');
  }
 };
}

async function boundedText(response){
 const reader=response.body?.getReader();if(!reader)return '';
 const decoder=new TextDecoder();let text='',bytes=0;
 try{while(bytes<240000){const {value,done}=await reader.read();if(done)break;bytes+=value.length;text+=decoder.decode(value,{stream:true});}return text.slice(0,60000);}
 finally{await reader.cancel().catch(()=>{});}
}
