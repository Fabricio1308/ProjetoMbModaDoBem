import { PGlite } from '@electric-sql/pglite';
import { readFile, readdir } from 'node:fs/promises';
const db=new PGlite();
await db.exec(`
create role anon;
create role authenticated;
create schema auth;
create schema storage;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,email_confirmed_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,updated_at timestamptz,not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
`);
try {
  const directory=new URL('../supabase/migrations/',import.meta.url);
  for(const file of (await readdir(directory)).sort()) {
    if(!file.endsWith('.sql'))continue;
    try {await db.exec(await readFile(new URL(file,directory),'utf8'));}
    catch(error){throw new Error(file+': '+error.message,{cause:{code:error.code,position:error.position}});}
  }
  for(const file of ['postgres.sql','postgres-v4.sql','postgres-v4-logistics.sql']) {
    try {
      const results=await db.exec(await readFile(new URL('../tests/'+file,import.meta.url),'utf8'));
      console.log(file,JSON.stringify(results.at(-1).rows[0]));
    } catch(error) {
      console.error(file,JSON.stringify({message:error.message,where:error.where,code:error.code,detail:error.detail}));
      process.exitCode=1;
    }
  }
} finally {
  await db.close();
}
