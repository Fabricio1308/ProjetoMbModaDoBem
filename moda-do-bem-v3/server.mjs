import { createServer } from 'node:http';
import { createHandler, nodeAdapter } from './src/http.mjs';
import { createSupabase } from './src/supabase.mjs';
const cloud=Boolean(process.env.MB_SUPABASE_URL || process.env.MB_SUPABASE_PUBLISHABLE_KEY);
const repository=cloud?createSupabase():(await import('./src/local.mjs')).createLocal();
const port=Number(process.env.PORT||3000);
const host=process.env.HOST||'127.0.0.1';
const server=createServer(nodeAdapter(createHandler(repository,{
  siteOrigin:process.env.MB_SITE_ORIGIN,authSecret:process.env.MB_AUTH_FLOW_SECRET,otpDigits:Number(process.env.MB_AUTH_OTP_DIGITS||6),secure:process.env.MB_SECURE_COOKIE==='1',allowIndex:process.env.MB_ALLOW_INDEX==='1'
})));
server.listen(port,host,()=>console.log('Moda do Bem em http://'+host+':'+port+' ('+repository.mode+')'));

