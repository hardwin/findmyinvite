// Return the persisted job immediately; cloud cold-start continues within the
// function lifetime. A failed launch must settle that same job and owner lease.
export function queueVideoRender(job,secret,{launch,finish,waitUntil}){
 waitUntil(Promise.resolve().then(()=>launch(job,secret)).catch(async error=>{
  const diagnostic=String(error?.message||error?.name||'startup failed').replace(/https?:\/\/\S+/g,'[service URL]').replace(/[A-Za-z0-9_=-]{40,}/g,'[redacted]').slice(0,400);
  console.error('Video worker startup failed:',error?.name||'Error',diagnostic);
  await finish(job.id,secret,{status:'failed',diagnostic});
 }));
}
