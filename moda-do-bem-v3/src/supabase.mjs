import { AppError, assert } from './domain.mjs';

export function createSupabase(env=process.env, fetcher=fetch) {
  const base=(env.MB_SUPABASE_URL||'').replace(/\/+$/,'');
  const key=env.MB_SUPABASE_PUBLISHABLE_KEY;
  const secret=env.MB_SUPABASE_SECRET_KEY;
  assert(/^https:\/\/[a-z0-9][a-z0-9.-]+(?::\d+)?$/i.test(base) && key,'Configure a URL HTTPS e a chave publicável do Supabase.',503);
  const bucket='moda-private';
  const auth='/auth/v1';
  async function request(path,options={}) {
    const { method='GET', access, body, bytes, mime, headers={}, raw=false, privileged=false }=options;
    const apiKey=privileged?secret:key;
    assert(apiKey,'A integração necessária ainda não está configurada.',503);
    const authHeader=access || (apiKey.startsWith('eyJ') ? apiKey : '');
    const response=await fetcher(base+path,{
      method,
      headers:{ apikey:apiKey,...(authHeader?{ Authorization:'Bearer '+authHeader }:{}), ...headers,
        ...(bytes!==undefined?{ 'Content-Type':mime }:body!==undefined?{ 'Content-Type':'application/json' }:{}) },
      body:bytes ?? (body===undefined?undefined:JSON.stringify(body)),
      signal:AbortSignal.timeout(12000)
    }).catch(()=>{ throw new AppError('O serviço de dados está temporariamente indisponível.',503); });
    if (response.ok && raw) return { bytes:Buffer.from(await response.arrayBuffer()),type:response.headers.get('content-type')?.split(';')[0] };
    const value=await response.json().catch(()=>null);
    if (!response.ok) {
      const code=value?.code ?? value?.error_code ?? value?.error;
      const sqlErrors={ '42501':403, P0002:404, P0001:409, '23505':409, '23514':400, '23503':400, '23502':400, '22P02':400, '22023':400 };
      const status=sqlErrors[code] ?? ([400,401,403,404,409,422,429].includes(response.status)?response.status:503);
      const message=['P0001','P0002','42501','22023'].includes(code) ? value.message :
        status===429?'Muitas tentativas. Aguarde alguns minutos.':status===409?'Este registro já existe ou não está mais disponível.':
        status===403?'Você não tem permissão para esta operação.':status===404?'Registro não encontrado.':
        status===503?'O serviço de dados está temporariamente indisponível.':'Confira os dados e tente novamente.';
      throw Object.assign(new AppError(message,status),{ providerCode:code });
    }
    return value;
  }
  const tokenSession = value => value?.access_token ? {
    access:value.access_token, refresh:value.refresh_token, age:Math.min(3600,Number(value.expires_in)||3600)
  } : null;
  const read = (op,args={},access) => request('/rest/v1/rpc/moda_read',{ method:'POST',access,body:{ op,args } });
  const write = (op,args,user) => request('/rest/v1/rpc/moda_write',{ method:'POST',access:user.access,body:{ op,args } });
  const storagePath = path => '/storage/v1/object/'+bucket+'/'+path.split('/').map(encodeURIComponent).join('/');
  const upload = (user,path,file,upsert) => request(storagePath(path),{ method:'POST',access:user.access,
    bytes:file.bytes,mime:file.type,headers:{ 'x-upsert':String(upsert) } });
  const redirect = value => value?'?redirect_to='+encodeURIComponent(value):'';
  async function passwordGrant(email,password) {
    return tokenSession(await request(auth+'/token?grant_type=password',{ method:'POST',body:{ email,password } }));
  }
  async function reauth(user,password) {
    try {
      const verified=await passwordGrant(user.email,password);
      assert(verified?.access,'Senha atual inválida.',401);
      return verified;
    } catch (error) {
      if (error.status===503 || error.status===429) throw error;
      throw new AppError('Senha atual inválida.',401);
    }
  }
  const logout = (access,scope='local') => request(auth+'/logout?scope='+scope,{ method:'POST',access });
  const rpc=(name,user,op,args={})=>request('/rest/v1/rpc/'+name,{method:'POST',access:user.access,body:{op,args}});
  const commerce=(user,op,args={})=>request('/rest/v1/rpc/moda_v4_commerce',{method:'POST',access:user?.access,body:{op,args}});
  const operations=(user,op,args)=>rpc('moda_v4',user,op,args);
  const logisticsModule=env.MB_FEATURE_V4_LOGISTICS==='1'?{
    logistics:(user,filters)=>rpc('moda_v4_logistics',user,'read',filters),
    saveLogistics:(user,kind,data)=>rpc('moda_v4_logistics',user,'write',{kind,data})
  }:null;
  async function withDonationImage(user,item,file,persist) {
    const image_key=file?user.id+'/donations/'+item.id:null;
    if(image_key)await upload(user,image_key,file,false).catch(error=>{
      if(error.status!==409&&!['Duplicate','ResourceAlreadyExists','KeyAlreadyExists'].includes(error.providerCode))throw error;
    });
    try {
      return await persist({...item,image_key});
    } catch(error) {
      if(image_key&&error.status<500) {
        const saved=await read('donation',{id:item.id},user.access).then(()=>true,err=>err.status!==404);
        if(!saved)await request('/storage/v1/object/'+bucket,{method:'DELETE',access:user.access,body:{prefixes:[image_key]}}).catch(()=>{});
      }
      throw error;
    }
  }
  const v4=env.MB_FEATURE_V4==='1'?{
    logisticsModule,
    commerceModule: env.MB_FEATURE_V4_COMMERCE==='0'?null:{
      commercialRoles: user => commerce(user,'roles'),
      partners: user => commerce(user,'partners'),
      marketplace: (user,filters) => commerce(user,'marketplace',filters),
      wallet: user => commerce(user,'wallet'),
      walletVoucher: (user,id) => commerce(user,'walletVoucher',{id}),
      redeemOffer: (user,version,request) => commerce(user,'redeem',{version,request}),
      cancelVoucher: (user,id) => commerce(user,'cancel',{id}),
      checkVoucher: (user,code) => commerce(user,'check',{code}),
      useVoucher: (user,code) => commerce(user,'use',{code}),
      saveCommerce: (user,kind,data) => commerce(user,'commerce',{kind,data}),
      financeView: user => commerce(user,'finance'),
      saveFinance: (user,kind,data) => commerce(user,'saveFinance',{kind,data})
    },
    pointRoles:user=>operations(user,'roles'),
    destinationRates:()=>request('/rest/v1/rpc/moda_destination_rates',{method:'POST',body:{}}),
    donationOptions:user=>operations(user,'options'),
    favoritePoint:(user,point,active)=>operations(user,'favorite',{point,active}),
    createDonation:(user,item,file)=>withDonationImage(user,item,file,data=>operations(user,'create',data)),
    donationDetail:(user,row)=>operations(user,'detail',{id:row.id}),
    inspectionQueue:user=>operations(user,'queue'),
    findInspection:(user,code)=>operations(user,'find',{code}),
    finalizeInspection:(user,code,data)=>operations(user,'finalize',{...data,code}),
    openDispute:(user,id,reason)=>operations(user,'dispute',{id,reason}),
    resolveDispute:(user,id,outcome,reason)=>operations(user,'resolve',{id,outcome,reason}),
    operationsAdmin:user=>operations(user,'admin'),
    saveOperations:(user,kind,data)=>operations(user,'save',{kind,data})
  }:null;
  return {
    mode:'supabase', canDelete:Boolean(secret), v4,
    catalog:() => read('catalog'),
    supportsAchievements:env.MB_FEATURE_V31_DB==='1',
    achievementEvents(user) {
      return request('/rest/v1/rpc/moda_achievement_events',{method:'POST',access:user.access,body:{}});
    },
    onboarding(user,finish=false) {
      if (env.MB_FEATURE_V31_DB!=='1') return false;
      return request('/rest/v1/rpc/moda_onboarding',{method:'POST',access:user.access,body:{finish}});
    },
    async signup(data) {
      const result=await request(auth+'/signup'+redirect(data.callback),{ method:'POST',body:{
        email:data.email,password:data.password,data:{ display_name:data.name,terms_version:'2026-12' }
      } });
      return tokenSession(result);
    },
    async sendSignupCode(email, callback) {
      await request(auth+'/resend'+redirect(callback),{ method:'POST',body:{ email,type:'signup' } }).catch(error=>{
        if (error.status===429 || error.status>=500) throw error;
      });
    },
    async verifyCode(email, token, kind) {
      const type=kind==='recovery'?'recovery':'signup';
      try {
        const result=await request(auth+'/verify',{ method:'POST',body:{ email,token,type } });
        const session=tokenSession(result);
        assert(session && result.user?.email_confirmed_at && result.user.email?.toLowerCase()===email,
          'Código inválido ou expirado. Solicite um novo código.',400);
        return session;
      } catch (error) {
        if (error.status===429 || error.status>=500) throw error;
        throw new AppError('Código inválido ou expirado. Solicite um novo código.',400);
      }
    },
    async signin(data) {
      try {
        const session=await passwordGrant(data.email,data.password);
        assert(session,'E-mail ou senha inválidos, ou e-mail ainda não confirmado.',401);
        return session;
      } catch (error) {
        if (error.status===429 || error.status===503) throw error;
        throw new AppError('E-mail ou senha inválidos, ou e-mail ainda não confirmado.',401);
      }
    },
    async signout(session) {
      if (session.access) await logout(session.access).catch(error=>{ if (error.status>499) throw error; });
    },
    async refresh(value) {
      try {
        return tokenSession(await request(auth+'/token?grant_type=refresh_token',{ method:'POST',body:{ refresh_token:value } }));
      } catch (error) {
        if (error.status===503 || error.status===429) throw error;
        return null;
      }
    },
    async session(session) {
      if (!session.access) return null;
      try {
        const [entry,profile]=await Promise.all([request(auth+'/user',{access:session.access}),read('profile',{},session.access)]);
        if (!entry?.id || !entry.email_confirmed_at || profile?.id!==entry.id) return null;
        return { ...profile,email:entry.email,access:session.access };
      } catch (error) {
        if (error.status===401 || error.status===403) return null;
        throw error;
      }
    },
    async recover(email,callback) {
      await request(auth+'/recover'+redirect(callback),{ method:'POST',body:{ email } }).catch(error=>{
        if (error.status===429 || error.status===503) throw error;
      });
    },
    async verify(hash,type) {
      try {
        const result=tokenSession(await request(auth+'/verify',{ method:'POST',body:{ token_hash:hash,type } }));
        assert(result,'Link expirado ou já utilizado.',400);
        return result;
      } catch (error) {
        if (error.status===429 || error.status===503) throw error;
        throw new AppError('Link expirado ou já utilizado. Solicite outro e-mail.',400);
      }
    },
    async rate() {
      // Supabase Auth enforces distributed sign-in, signup, verification and recovery limits.
    },
    async updateProfile(user,data) {
      if (data.email!==user.email) {
        const verified=await reauth(user,data.password);
        try {
          await request(auth+'/user'+redirect(data.callback),{ method:'PUT',access:verified.access,body:{email:data.email} });
        } finally {
          await logout(verified.access).catch(()=>{});
        }
      }
      await write('profile',{ name:data.name,preferences:data.preferences },user);
    },
    async changePassword(user,data) {
      const verified=await reauth(user,data.current);
      await request(auth+'/user',{ method:'PUT',access:verified.access,body:{password:data.password} });
      await logout(verified.access,'others');
      return verified;
    },
    async resetPassword(user,password) {
      await request(auth+'/user',{ method:'PUT',access:user.access,body:{password} });
      await logout(user.access,'global');
    },
    async deleteAccount(user,data) {
      assert(secret && user.role==='donor','Exclusão indisponível para este perfil.',403);
      const verified=await reauth(user,data.password);
      const keys=[];
      const listObjects=prefix=>request('/storage/v1/object/list/'+bucket,{ method:'POST',access:verified.access,body:{prefix,limit:100,offset:0} });
      const remove=prefixes=>request('/storage/v1/object/'+bucket,{ method:'DELETE',access:verified.access,body:{prefixes} });
      try {
        const top=await listObjects(user.id);
        if (top.some(row=>row.name==='avatar')) keys.push(user.id+'/avatar');
        if (keys.length) await remove(keys);
        while (true) {
          const photos=await listObjects(user.id+'/donations');
          if (!photos.length) break;
          const paths=photos.filter(row=>row.id).map(row=>user.id+'/donations/'+row.name);
          assert(paths.length,'Não foi possível excluir as imagens desta conta.',409);
          await remove(paths);
        }
        await request(auth+'/admin/users/'+encodeURIComponent(user.id),{ method:'DELETE',privileged:true });
      } finally {
        await logout(verified.access).catch(()=>{});
      }
    },
    dashboard:(user,filters={}) => read('dashboard',filters,user.access),
    donation:(id,user) => read('donation',{ id },user.access),
    donate:(user,item,file)=>withDonationImage(user,item,file,data=>write('donate',data,user)),
    transition:(user,id,target,reason,fields) => write('transition',{ id,target,reason,...fields },user),
    legacyWallet:user=>request('/rest/v1/rpc/moda_legacy_wallet',{method:'POST',access:user.access,body:{}}),
    legacyWalletVoucher:(user,id)=>request('/rest/v1/rpc/moda_legacy_wallet',{method:'POST',access:user.access,body:{redemption:id}}),
    redeem:(user,reward,requestId) => write('redeem',{ reward,request:requestId },user),
    voucher:(user,id,data) => write('voucher',{ id,...data },user),
    adminView:(user,filter) => read('admin',filter,user.access),
    saveAdmin:(user,collection,value) => request('/rest/v1/rpc/moda_save_catalog',{ method:'POST',access:user.access,body:{ collection,value } }),
    setRole:(user,id,role) => write('role',{ id,role },user),
    notifications:user => read('notifications',{},user.access),
    markRead:(user,id) => write('mark_read',{ id },user),
    async setAvatar(user,file) {
      const image_key=user.id+'/avatar';
      await upload(user,image_key,file,true);
      await write('avatar',{ image_key },user);
    },
    async image(user,path) {
      const result=await request(storagePath(path).replace('/object/','/object/authenticated/'),{ access:user.access,raw:true });
      assert(['image/png','image/jpeg'].includes(result.type),'Imagem não encontrada.',404);
      return result;
    }
  };
}

