// loads FLOW modules in Node (no DOM)
const fs=require('fs'),vm=require('vm'),path=require('path');
module.exports=function(files){
  const ctx={console,Math,Date,JSON,Object,Array,Set,Map,Number,String,Infinity,isFinite,parseInt,parseFloat,Float32Array};
  ctx.globalThis=ctx; vm.createContext(ctx);
  for(const f of files){ vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js',f),'utf8'),ctx,{filename:f}); }
  return ctx.FLOW;
};
