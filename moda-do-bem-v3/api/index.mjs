import { createHandler, nodeAdapter } from '../src/http.mjs';
import { createSupabase } from '../src/supabase.mjs';

let handler;
export default function run(request,response) {
  if (!handler) handler=nodeAdapter(createHandler(createSupabase(),{
    siteOrigin:process.env.MB_SITE_ORIGIN,authSecret:process.env.MB_AUTH_FLOW_SECRET,otpDigits:Number(process.env.MB_AUTH_OTP_DIGITS||6),secure:true,allowIndex:process.env.VERCEL_ENV==='production'&&process.env.MB_ALLOW_INDEX==='1'
  }));
  return handler(request,response);
}

