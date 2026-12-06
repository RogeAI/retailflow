const e=require('../evidence/Parent_Transaction_Verification_v0.1.json');
const init=Object.fromEntries(Object.entries(e.fixture.initial).map(([k,p])=>[k,p[0].body.records])),config={baseId:'appaaaaaaaaaaaaaa',tableIds:Object.fromEntries(Object.entries(e.fixture.initial).map(([k,p])=>[k,p[0].request.url.split('/').at(-1)]))},time=e.fixture.effectiveAt,now=Date.parse(time);
module.exports={init,config,time,now};
