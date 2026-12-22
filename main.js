const {app,BrowserWindow,ipcMain,shell,dialog,screen,globalShortcut}=require('electron'),cp=require('child_process'),fs=require('fs/promises'),os=require('os'),path=require('path');
const ex=p=>p.startsWith('~')?path.join(os.homedir(),p.slice(1)):path.isAbsolute(p)?p:path.join(os.homedir(),p);
const procs=new Map;let win,nid=0;
function create(){win=new BrowserWindow({width:1280,height:840,minWidth:380,minHeight:560,backgroundColor:'#000000',icon:path.join(__dirname,'app','logo.png'),title:'Nero tweaks',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:false}});
 win.loadFile(path.join(__dirname,'app','index.html'));win.webContents.setWindowOpenHandler(({url})=>{if(/^https:\/\//.test(url))shell.openExternal(url);return{action:'deny'}});
 win.webContents.on('will-navigate',(e,url)=>{if(!url.startsWith('file:')){e.preventDefault();if(/^https:\/\//.test(url))shell.openExternal(url)}});
 win.on('closed',()=>{for(const p of procs.values())try{p.kill()}catch{}procs.clear()})}
app.whenReady().then(create);app.on('window-all-closed',()=>app.quit());
const send=(...a)=>{if(win&&!win.isDestroyed())win.webContents.send('proc',...a)};
ipcMain.handle('spawn',(e,cmd,args,opt)=>{const id=++nid;let p;try{p=cp.spawn(cmd,args||[],{windowsHide:true,shell:!!opt?.shell,cwd:opt?.cwd?ex(opt.cwd):undefined})}catch(err){setTimeout(()=>send(id,'error',String(err.message)),0);return id}
 procs.set(id,p);p.stdout?.setEncoding('utf8');p.stderr?.setEncoding('utf8');p.stdout?.on('data',d=>send(id,'stdout',d));p.stderr?.on('data',d=>send(id,'stderr',d));
 p.on('exit',(c,s)=>send(id,'exit',c,s));p.on('close',(c,s)=>{send(id,'close',c,s);procs.delete(id)});p.on('error',err=>{send(id,'error',String(err.message));procs.delete(id)});return id});
ipcMain.handle('kill',(e,id)=>{const p=procs.get(id);if(p){if(process.platform==='win32')cp.spawn('taskkill',['/pid',String(p.pid),'/T','/F'],{windowsHide:true});else p.kill()}return true});
ipcMain.handle('exec',(e,cmd,opt)=>new Promise(r=>cp.exec(cmd,{windowsHide:true,timeout:opt?.timeout||0,encoding:'utf8',maxBuffer:8<<20},(err,stdout,stderr)=>r({stdout,stderr,code:err?(typeof err.code==='number'?err.code:1):0,signal:err?.signal||null,truncated:false}))));
ipcMain.handle('fs',async(e,op,p,a,b)=>{const f=ex(p);try{switch(op){
 case'readFile':return{v:await fs.readFile(f,a==='utf8'||a==='base64'?a:'utf8')};
 case'writeFile':await fs.writeFile(f,a,b||'utf8');return{v:null};
 case'mkdir':await fs.mkdir(f,{recursive:!!a?.recursive});return{v:null};
 case'readdir':return{v:(await fs.readdir(f,{withFileTypes:true})).map(d=>({name:d.name,isFile:d.isFile(),isDirectory:d.isDirectory(),isSymbolicLink:d.isSymbolicLink()}))};
 case'exists':try{await fs.access(f);return{v:true}}catch{return{v:false}}}}catch(err){return{e:(err.code?err.code+': ':'')+err.message}}});
ipcMain.handle('shell',async(e,op,p)=>{try{if(op==='show')shell.showItemInFolder(ex(p));else if(op==='trash')await shell.trashItem(ex(p));return{v:null}}catch(err){return{e:err.message}}});
ipcMain.handle('os',()=>({platform:process.platform,arch:process.arch,release:os.release(),hostname:os.hostname(),homedir:os.homedir(),tmpdir:os.tmpdir(),username:os.userInfo().username,cpus:os.cpus().length,totalmem:os.totalmem(),uptime:os.uptime()}));
ipcMain.handle('icon',(e,u)=>{try{const {nativeImage}=require('electron');win.setIcon(nativeImage.createFromDataURL(u))}catch{}return{written:true}});

let xw=null,xsvg='';
const xhtml=s=>'data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden;display:grid;place-items:center;height:100vh"><svg viewBox="-60 -60 120 120" width="120" height="120">'+s+'</svg></body></html>');
const xshow=s=>{xsvg=s;const b=screen.getPrimaryDisplay().bounds;if(!xw||xw.isDestroyed()){xw=new BrowserWindow({...b,frame:false,transparent:true,resizable:false,movable:false,focusable:false,skipTaskbar:true,hasShadow:false,alwaysOnTop:true,webPreferences:{sandbox:true}});xw.setAlwaysOnTop(true,'screen-saver');xw.setIgnoreMouseEvents(true);xw.on('closed',()=>{xw=null;send2()})}xw.loadURL(xhtml(s));xw.showInactive();send2()};
const xhide=()=>{if(xw&&!xw.isDestroyed())xw.close();xw=null;send2()};
const send2=()=>{if(win&&!win.isDestroyed())win.webContents.send('xh',!!xw)};
ipcMain.handle('xh',(e,op,s)=>{if(op==='show')xshow(String(s||''));else if(op==='hide')xhide();else if(op==='update'&&xw)xshow(String(s||''));return !!xw});
app.whenReady().then(()=>{globalShortcut.register('Control+Shift+X',()=>{xw?xhide():xsvg&&xshow(xsvg)})});
app.on('will-quit',()=>globalShortcut.unregisterAll());
