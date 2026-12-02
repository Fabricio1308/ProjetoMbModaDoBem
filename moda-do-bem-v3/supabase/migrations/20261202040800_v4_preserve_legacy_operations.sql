-- Mantém os privilégios e o contrato da operação legada e qualifica variáveis do bloco local.
do $$
declare original text; revised text;
begin
  select pg_get_functiondef('moda_private.moda_write(text,jsonb)'::regprocedure) into original;
  if position('<<moda_write>>' in original)>0 then return; end if;
  revised:=regexp_replace(original,'(^|\n)declare(\r?\n)','\1<<moda_write>>\2declare\2','i');
  if revised=original then raise exception 'Declaração da operação legada não encontrada.'; end if;
  execute revised;
end;
$$;
