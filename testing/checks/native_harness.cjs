const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto'),{createRequire}=require('module');
const {DateTime}=require('luxon');
const root=__dirname,repo=path.dirname(root),cp=x=>JSON.parse(JSON.stringify(x)),manifest=JSON.parse(fs.readFileSync(path.join(root,'../evidence/native_manifest.json'))),{createRecoveryContract}=require('../../workflows/lib/Recovery_Contract_v0.2.js');
const R=createRecoveryContract(crypto,Buffer),FOLDER='SYNTHETIC_RECOVERY_FOLDER',OWNER='SYNTHETIC_OWNER',FIXED=Date.now(),checks=[],failures=[],savedOriginals=[];
const test=(id,name,fn)=>{try{fn();checks.push({id,name,level:'Functional / logical',result:'Pass'})}catch(e){failures.push({id,name,error:e.stack});checks.push({id,name,level:'Functional / logical',result:'Fail',error:e.message})}};
const workflows=Object.fromEntries(manifest.map(x=>[x.family,JSON.parse(fs.readFileSync(path.join(root,'../../workflows',x.file)))]));
function invoke(family,node,input,prior,clock=FIXED){let code=workflows[family].nodes.find(n=>n.name===node).parameters.jsCode;code=code.replaceAll('"ready":false','"ready":true').replaceAll('REPLACE_WITH_PRIVATE_RECOVERY_FOLDER_ID',FOLDER).replaceAll('REPLACE_WITH_OWNER_PERMISSION_ID',OWNER);const dollar=()=>({itemMatching:()=>({json:prior}),all:()=>[{json:prior}]});const NativeDate=class extends Date{static now(){return clock}};return new Function('$input','$','$runIndex','require','Buffer','DateTime','$workflow','$execution','Date','$now',code)({all:()=>cp(input)},dollar,0,require,Buffer,DateTime,{id:'syntheticFlow'},{id:'123456',mode:'trigger'},NativeDate,DateTime.fromMillis(clock))[0].json}
function storage(sent){const r=sent.state._rc,phase=r.phase;let b;const meta={id:r.fileId,name:r.identity.operationId+'.json',mimeType:'application/json',trashed:false,parents:[FOLDER],size:String(Buffer.byteLength(r.seal?.bytes??'')),owners:[{permissionId:OWNER}],ownedByMe:true};
 if(phase==='folder_meta')b={id:FOLDER,mimeType:'application/vnd.google-apps.folder',trashed:false,owners:[{permissionId:OWNER}],ownedByMe:true};
 else if(phase==='folder_acl'||phase==='file_acl')b={permissions:[{id:OWNER,type:'user',role:'owner',deleted:false}]};
 else if(phase==='generate')b={ids:['SYNTHETIC_FILE_'+r.identity.operationId.replaceAll('-','')]};
 else if(phase==='store'){assert.ok(sent.call.body.includes(r.seal.bytes));savedOriginals.push(cp(r));b={id:r.fileId}}
 else if(phase==='file_meta')b=meta;else if(phase==='readback')return{statusCode:200,body:r.seal.bytes};else throw Error('Unknown recovery transport '+phase);
 return{statusCode:200,body:JSON.stringify(b)};
}
function api(family,original){let prior,clock=FIXED;return{...original,start(...a){clock=a.at(-1)?.now?.()??FIXED;return original.start(...a)},dispatch(s){prior=invoke(family,'Dispatch',[{json:s}],null,clock);Object.assign(s,cp(prior.state));const {state,...sent}=prior;return sent},advance(s,sent,r,d){clock=d?.now?.()??clock;prior={state:cp(s),...cp(sent)};return invoke(family,'Apply response',[{json:r}],prior,clock)}}}
function prefixHarness(dir,file,family,moduleName){const name=path.join(repo,dir,file),url=new URL('file://'+name).href;let s=fs.readFileSync(name,'utf8');s=s.slice(0,s.indexOf('const checks='));s=s.replace(/^import[^\n]*\n/gm,'').replaceAll('import.meta.url',JSON.stringify(url));const requireOriginal=createRequire(name);let native;const proxyRequire=(spec)=>{if(spec==='luxon')return {DateTime};if(spec==='luxon/package.json')return {version:require('luxon/package.json').version};const original=requireOriginal(spec);if(spec===moduleName){native=api(family,original);return native}return original};
 s=s.replace('const require=createRequire('+JSON.stringify(url)+')','const require=providedRequire');
 s=s.replace("const r=o.response?.(copy(s),copy(response(s)))??response(s);","const r=sent.route===recoveryRoute?storage({state:s,...sent}):(o.response?.(copy(s),copy(response(s)))??response(s));")
 .replace('let r=response(s);','let r=sent.route===recoveryRoute?storage({state:s,...sent}):response(s);')
 .replace('let r=provider(s);','let r=sent.route===recoveryRoute?storage({state:s,...sent}):provider(s);')
 .replace('let r;','let r;')
 .replace(/assert\.ok\(\+\+(n|guard)<(?:40|50|100)(?:,'Loop did not terminate')?\)/g,'assert.ok(++$1<300)');
 if(family==='WF-CS-04')s=s.replace("if(s.stage==='acquire')", "if(sent.route===recoveryRoute)r=storage({state:s,...sent});else if(s.stage==='acquire')");
 const fn=new Function('fs','createRequire','stripTypeScriptTypes','crypto','assert','providedRequire','storage','recoveryRoute',s+';return {drive, cfg, d};');const {stripTypeScriptTypes}=require('module');return fn(fs,createRequire,stripTypeScriptTypes,crypto,assert,proxyRequire,storage,manifest.find(x=>x.family===family).recoveryRoute);
}

module.exports={invoke,storage,api,workflows,prefixHarness};
