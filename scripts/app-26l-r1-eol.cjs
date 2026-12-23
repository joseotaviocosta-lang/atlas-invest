const fs=require('fs');const {execFileSync}=require('child_process');
const out=execFileSync('git',['status','--porcelain'],{encoding:'utf8'});
const paths=out.split(/\r?\n/).filter(Boolean).map(l=>l.slice(3).trim().replace(/^"|"$/g,''));
const include=(p)=>{
  if(p.startsWith('hv-logs/')||p.startsWith('release/app-')||p.startsWith('release/0.4.0/final/Atlas_0.4.0_Consolidated')) return false;
  if(/^(apps|packages)\//.test(p)&&!p.includes('node_modules')&&!p.includes('/target/')) return true;
  if(p.startsWith('tests/')) return true;
  if(/^APP_26.*\.md$/.test(p)) return true;
  if(p.startsWith('scripts/app-26')||p==='scripts/build-api-bundle.ts'||p==='scripts/start-api-pilot.cjs'||p==='scripts/app-26l-r1-inventory.cjs') return true;
  if(p==='vitest.api.config.ts'||p==='vitest.web.config.ts'||p==='package.json'||p==='pnpm-lock.yaml'||p==='APP_26L_RELEASE_MANIFEST.json') return true;
  if(p.startsWith('release/0.4.0/final/')) return true;
  return false;
};
let converted=0; const list=[];
for(const p of paths){
  if(!include(p)) continue;
  if(!/\.(ts|tsx|js|jsx|json|md|sql|prisma|toml|yaml|yml)$/.test(p)) continue;
  try{
    const buf=fs.readFileSync(p);
    const s=buf.toString('utf8');
    if(s.includes('\r\n')){ fs.writeFileSync(p,s.replace(/\r\n/g,'\n')); converted++; list.push(p); }
  }catch{}
}
console.log('converted',converted);
for(const p of list.slice(0,40)) console.log(' ',p);
fs.writeFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26l-r1-eol.json',JSON.stringify(list,null,2));
