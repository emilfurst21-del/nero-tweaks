const {contextBridge,ipcRenderer}=require('electron');
const H=new Map;ipcRenderer.on('proc',(e,id,ev,...a)=>{const h=H.get(id);if(!h)return;if(ev==='stdout'||ev==='stderr')h[ev].forEach(f=>f(a[0]));else (h[ev]||[]).forEach(f=>f(...a));if(ev==='close'||ev==='error')setTimeout(()=>H.delete(id),1000)});
const unwrap=async pr=>{const r=await pr;if(r&&r.e)throw new Error(r.e);return r?r.v:undefined};
const spawn=(cmd,args,opt)=>{const h={stdout:[],stderr:[],exit:[],close:[],error:[]},idp=ipcRenderer.invoke('spawn',cmd,args,opt);idp.then(id=>H.set(id,h));
 return{pid:idp.then(()=>null),stdout:{on:(e,f)=>h.stdout.push(f)},stderr:{on:(e,f)=>h.stderr.push(f)},on:(e,f)=>{(h[e]||(h[e]=[])).push(f)},kill:async()=>ipcRenderer.invoke('kill',await idp),stdin:{write:async()=>{},end:async()=>{}}}};
const desktop={install:{state:async()=>'installed',request:async()=>'installed'},
 permissions:{state:async n=>n?'granted':{"full-access":'granted',overlay:'unavailable',shortcuts:'unavailable',notifications:'unavailable','menu-bar':'unavailable'},request:async()=>({"full-access":'granted'}),manage:async()=>{}},
 childProcess:{spawn,exec:(c,o)=>ipcRenderer.invoke('exec',c,o)},
 os:{platform:async()=>process.platform,arch:async()=>process.arch,info:()=>ipcRenderer.invoke('os')},
 fs:{readFile:(p,enc)=>unwrap(ipcRenderer.invoke('fs','readFile',p,enc)),writeFile:(p,d,enc)=>unwrap(ipcRenderer.invoke('fs','writeFile',p,d,enc)),mkdir:(p,o)=>unwrap(ipcRenderer.invoke('fs','mkdir',p,o)),readdir:p=>unwrap(ipcRenderer.invoke('fs','readdir',p)),exists:p=>unwrap(ipcRenderer.invoke('fs','exists',p))},
 shell:{showItemInFolder:p=>unwrap(ipcRenderer.invoke('shell','show',p)),trashItem:p=>unwrap(ipcRenderer.invoke('shell','trash',p))},
 app:{dock:{setIcon:u=>ipcRenderer.invoke('icon',u),setBadge:async()=>false}},window:{setOptions:async o=>({applied:'now',reloading:false,options:o})}};
let xon=false;ipcRenderer.on('xh',(e,v)=>{xon=v});contextBridge.exposeInMainWorld('NERO_OVERLAY',{show:s=>ipcRenderer.invoke('xh','show',s),hide:()=>ipcRenderer.invoke('xh','hide'),update:s=>ipcRenderer.invoke('xh','update',s),isOn:()=>xon});
contextBridge.exposeInMainWorld('NERO_EDITION',require('./package.json').edition);contextBridge.exposeInMainWorld('claude',{use:async n=>n==='desktop'?desktop:null});
